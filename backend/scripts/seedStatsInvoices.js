/* eslint-disable no-console */
require('dotenv').config({ quiet: true })

const dns = require('dns')
dns.setServers(['8.8.8.8', '8.8.4.4'])

const mongoose = require('mongoose')
const Invoice = require('../models/invoiceModel')
const User = require('../models/userModel')

const getArgValue = (args, key, fallback) => {
  const idx = args.indexOf(key)
  if (idx === -1) return fallback
  const val = args[idx + 1]
  if (!val || val.startsWith('--')) return fallback
  return val
}

const mulberry32 = (seed) => {
  let t = seed >>> 0
  return () => {
    t += 0x6D2B79F5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const seedFromString = (str) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const randomInt = (rng, min, max) => Math.floor(rng() * (max - min + 1)) + min

const pickAmount = (rng) => {
  const p = rng()
  if (p < 0.6) return Math.round((100 + rng() * 2900) * 100) / 100
  if (p < 0.9) return Math.round((3000 + rng() * 12000) * 100) / 100
  return Math.round((15000 + rng() * 45000) * 100) / 100
}

const main = async () => {
  const args = process.argv.slice(2)
  const count = Math.min(Math.max(parseInt(getArgValue(args, '--count', '1000'), 10) || 1000, 1), 50000)
  const fromStr = getArgValue(args, '--from', '2010-01-01')
  const toStr = getArgValue(args, '--to', new Date().toISOString().slice(0, 10))
  const tagDefault = `DUMMY_SEED_STATS_${new Date().toISOString().slice(0, 10).replace(/-/g, '_')}`
  const tag = getArgValue(args, '--tag', tagDefault)
  const doDelete = args.includes('--delete')

  const from = new Date(fromStr)
  const to = new Date(toStr)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    throw new Error('Invalid --from/--to date range')
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set')
  }

  await mongoose.connect(process.env.MONGODB_URI)

  try {
    const actor = await User.findOne({
      role: { $in: ['admin', 'accountant'] },
      organization: { $exists: true, $ne: null }
    }).select('_id organization role')

    if (!actor) {
      throw new Error('No admin/accountant user with an organization found. Create one first.')
    }

    const organizationId = actor.organization

    if (doDelete) {
      const del = await Invoice.deleteMany({ organization: organizationId, notes: tag })
      console.log(`Deleted ${del.deletedCount} invoices with tag ${tag}`)
      return
    }

    const rng = mulberry32(seedFromString(tag))

    const suppliers = [
      'Atlas Trading',
      'ACME Supplies',
      'Cedar Office',
      'BlueWave Services',
      'NorthStar Distribution',
      'Sahara Logistics',
      'Omega Parts',
      'Medina Stationery',
      'Riverside Wholesale',
      'NovaTech',
      'GreenLeaf Products',
      'Apex Manufacturing',
      'Silverline Consulting',
      'Sunrise Equipment',
      'Orion Industrials',
      'Marina Imports',
      'Casablanca Tools',
      'Tangier Transport',
      'Rabat Retail',
      'Marrakesh Market'
    ]

    const fromMs = from.getTime()
    const toMs = to.getTime()
    const now = new Date()

    const docs = []
    for (let i = 0; i < count; i++) {
      const supplierName = suppliers[randomInt(rng, 0, suppliers.length - 1)]

      // Keep at midday local time to reduce timezone surprises
      const dateIssuedMs = fromMs + Math.floor(rng() * (toMs - fromMs + 1))
      const dateIssued = new Date(dateIssuedMs)
      dateIssued.setHours(12, 0, 0, 0)

      const dueInDays = randomInt(rng, 15, 60)
      const dueDate = new Date(dateIssued)
      dueDate.setDate(dueDate.getDate() + dueInDays)

      const approveLagDays = randomInt(rng, 0, 5)
      const approvedAt = new Date(dateIssued)
      approvedAt.setDate(approvedAt.getDate() + approveLagDays)
      if (approvedAt > now) {
        approvedAt.setTime(now.getTime())
      }

      const amountTotal = pickAmount(rng)

      docs.push({
        supplierName,
        amountTotal,
        dateIssued,
        dueDate,
        currency: 'USD',
        amountTotalUSD: amountTotal,
        exchangeRate: 1,
        exchangeRateSource: 'identity',
        status: 'approved',
        filePath: `uploads/invoices/seed/${tag}-${i + 1}.pdf`,
        originalFilename: `seed-${tag}-${i + 1}.pdf`,
        notes: tag,
        anomalies: [],
        approvals: {
          approvedBy: actor._id,
          approvedAt
        },
        createdBy: actor._id,
        organization: organizationId,
        createdAt: approvedAt,
        updatedAt: approvedAt
      })
    }

    const BATCH = 200
    let inserted = 0
    for (let i = 0; i < docs.length; i += BATCH) {
      const batch = docs.slice(i, i + BATCH)
      // ordered:false lets it continue even if a rare conflict occurs
      const res = await Invoice.insertMany(batch, { ordered: false })
      inserted += res.length
    }

    console.log(`Inserted ${inserted} approved invoices into org ${organizationId.toString()}`)
    console.log(`Tag (for cleanup): ${tag}`)
    console.log('Cleanup command: node scripts/seedStatsInvoices.js --delete --tag ' + tag)
  } finally {
    await mongoose.disconnect()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
