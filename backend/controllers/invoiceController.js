const Invoice = require('../models/invoiceModel')
const AuditLog = require('../models/auditLogModel')
const invoiceService = require('../services/invoiceService')
const currencyService = require('../services/currencyService')
const mongoose = require('mongoose')
const path = require('path')
const fs = require('fs')
const { parse: parseCsv } = require('csv-parse/sync')

const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads'

const parseCsvOrArray = (value) => {
  if (!value) return []
  const raw = Array.isArray(value) ? value : [value]
  return raw
    .flatMap(v => String(v).split(','))
    .map(v => v.trim())
    .filter(Boolean)
}

const isDateOnly = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

const parseDateStart = (value) => {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

const parseDateEndInclusive = (value) => {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  if (isDateOnly(value)) {
    d.setHours(23, 59, 59, 999)
  }
  return d
}

const parseDateMiddayIfDateOnly = (value) => {
  if (!value) return null
  const raw = String(value).trim()
  if (!raw) return null
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  if (isDateOnly(raw)) {
    d.setHours(12, 0, 0, 0)
  }
  return d
}

const parseAmountNumber = (value) => {
  if (value == null) return null
  const raw = String(value).trim()
  if (!raw) return null
  const normalized = raw.replace(/\s/g, '').replace(/,/g, '')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}

const normalizeCsvRecord = (record) => {
  const out = {}
  for (const [k, v] of Object.entries(record || {})) {
    const key = String(k || '').trim().toLowerCase()
    if (!key) continue
    out[key] = v
  }
  return out
}

const pickFirst = (obj, keys) => {
  for (const k of keys) {
    const val = obj?.[k]
    if (val == null) continue
    const s = typeof val === 'string' ? val.trim() : val
    if (typeof s === 'string') {
      if (s) return s
    } else {
      return s
    }
  }
  return null
}

const getMissingHeaderFields = (data) => {
  const missing = []
  const supplierName = typeof data?.supplierName === 'string' ? data.supplierName.trim() : ''
  const invoiceNumber = typeof data?.invoiceNumber === 'string' ? data.invoiceNumber.trim() : ''
  const dateIssued = data?.dateIssued
  const amountTotal = data?.amountTotal

  if (!invoiceNumber) missing.push('Invoice Number')
  if (!supplierName) missing.push('Supplier')
  if (!dateIssued) missing.push('Invoice Date')
  if (amountTotal == null || Number.isNaN(Number(amountTotal))) missing.push('Amount')

  return missing
}

const csvEscape = (value) => {
  if (value == null) return ''
  const s = String(value)
  if (/[\r\n",]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"'
  }
  return s
}

const formatDateForCsv = (value) => {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString()
}

const buildInvoiceFilterFromQuery = (req) => {
  const {
    status,
    supplier,
    dateFrom,
    dateTo,
    organizationId,
  } = req.query || {}

  const filter = {}

  // Organization scoping
  if (req.user.role === 'superadmin') {
    if (organizationId) {
      filter.organization = organizationId
    }
  } else {
    filter.organization = req.user.organization
  }

  if (status) {
    filter.status = status
  }

  if (supplier) {
    filter.supplierName = { $regex: supplier, $options: 'i' }
  }

  const from = parseDateStart(dateFrom)
  const to = parseDateEndInclusive(dateTo)
  if (from || to) {
    filter.dateIssued = {}
    if (from) filter.dateIssued.$gte = from
    if (to) filter.dateIssued.$lte = to
  }

  return filter
}

// Helper to compute field changes
const computeChanges = (oldObj, newObj, fields) => {
  const changes = []
  for (const field of fields) {
    const oldVal = oldObj[field]
    const newVal = newObj[field]
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      changes.push({ field, old: oldVal, new: newVal })
    }
  }
  return changes
}

// Helper to check if user can access invoice
const canAccessInvoice = (user, invoice) => {
  // Superadmin can read all invoices
  if (user.role === 'superadmin') return true

  // Get organization IDs (handle both populated and non-populated cases)
  const userOrgId = user.organization?._id?.toString() || user.organization?.toString()
  const invoiceOrgId = invoice.organization?._id?.toString() || invoice.organization?.toString()
  
  // Others can only access their organization's invoices
  return userOrgId && invoiceOrgId && userOrgId === invoiceOrgId
}

// Upload and process invoice
const uploadInvoice = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' })
    }

    // Viewers cannot upload
    if (req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot upload invoices' })
    }

    // Get organization from user (superadmin must specify)
    let organizationId = req.user.organization
    if (req.user.role === 'superadmin') {
      organizationId = req.body.organizationId || req.query.organizationId
      if (!organizationId) {
        return res.status(400).json({ error: 'Organization ID required for superadmin uploads' })
      }
    }

    // Create invoice record with uploaded status
    // Make stored filePath web-friendly (relative to project root, forward slashes)
    const relPath = path.relative(process.cwd(), req.file.path).split(path.sep).join('/')

    const invoice = new Invoice({
      supplierName: 'Pending Extraction',
      amountTotal: 0,
      dateIssued: new Date(),
      status: 'uploaded',
      filePath: relPath,
      originalFilename: req.file.originalname,
      createdBy: req.user._id,
      organization: organizationId
    })

    await invoice.save()

    // Audit log for creation
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'create',
      actor: req.user._id,
      organization: organizationId,
      note: `File uploaded: ${req.file.originalname}`,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    // Call AI service for extraction
    const extraction = await invoiceService.extractInvoiceData(req.file.path)

    // Check if extraction failed
    // Treat extraction_failed as technical failure (AI service down / OCR / LLM not responding)
    const extractionFailed = extraction?.method === 'error'

    if (extractionFailed) {
      // Mark as extraction_failed instead of extracted
      invoice.status = 'extraction_failed'
      invoice.extractionError = extraction.error || 'No data could be extracted from the invoice'
      invoice.extraction = {
        data: extraction.data || {},
        confidence: extraction.confidence || 0,
        method: extraction.method || 'error',
        raw: extraction.raw
      }

      await invoice.save()

      // Audit log for failed extraction
      await AuditLog.log({
        entityType: 'invoice',
        entityId: invoice._id,
        action: 'status-change',
        actor: req.user._id,
        organization: organizationId,
        changes: [{ field: 'status', old: 'uploaded', new: 'extraction_failed' }],
        note: `Extraction failed: ${invoice.extractionError}`,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })

      return res.status(201).json(invoice)
    }

    // Store extraction metadata even if fields are missing (so UI can review)
    const extractedData = extraction.data || {}
    invoice.extraction = {
      data: extractedData,
      confidence: extraction.confidence || 0,
      method: extraction.method || 'manual',
      raw: extraction.raw
    }

    const missingFields = getMissingHeaderFields(extractedData)
    if (missingFields.length > 0) {
      // Keep invoice in uploaded status until user confirms.
      invoice.extractionError = undefined
      await invoice.save()

      const payload = invoice.toObject()
      payload.needsConfirmation = true
      payload.missingFields = missingFields
      return res.status(201).json(payload)
    }

    // Merge extracted data
    
    invoice.supplierName = extractedData.supplierName || 'Unknown Supplier'
    invoice.amountTotal = extractedData.amountTotal || 0
    invoice.dateIssued = extractedData.dateIssued ? new Date(extractedData.dateIssued) : new Date()
    invoice.invoiceNumber = extractedData.invoiceNumber
    invoice.dueDate = extractedData.dueDate ? new Date(extractedData.dueDate) : undefined
    invoice.currency = extractedData.currency || 'MAD'
    invoice.contactInfo = extractedData.contactInfo

    // Convert amount to USD
    const { amountUSD, exchangeRate, rateSource } = await currencyService.convertToUSD(
      invoice.amountTotal, invoice.currency
    )
    invoice.amountTotalUSD = amountUSD
    invoice.exchangeRate = exchangeRate
    invoice.exchangeRateSource = rateSource

    // invoice.extraction already set above

    // Run anomaly checks
    const anomalies = await invoiceService.runAnomalyChecks({
      supplierName: invoice.supplierName,
      invoiceNumber: invoice.invoiceNumber,
      dateIssued: invoice.dateIssued,
      amountTotal: invoice.amountTotal,
      confidence: extraction.confidence
    }, null, organizationId)
    
    invoice.anomalies = anomalies
    invoice.status = 'extracted'

    await invoice.save()

    // Audit log for extraction
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'status-change',
      actor: req.user._id,
      organization: organizationId,
      changes: [{ field: 'status', old: 'uploaded', new: 'extracted' }],
      note: `Extraction completed with ${(extraction.confidence * 100).toFixed(0)}% confidence`,
      snapshot: { extraction: invoice.extraction, anomalies: invoice.anomalies },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(201).json(invoice)
  } catch (error) {
    console.error('Upload error:', error)
    res.status(500).json({ error: error.message })
  }
}

// Confirm upload when key fields are missing (finalize extraction -> extracted)
const confirmUpload = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Not authorized to access this invoice' })
    }

    if (invoice.status !== 'uploaded') {
      return res.status(400).json({ error: 'Only uploaded invoices can be confirmed' })
    }

    // If extraction not present, run it now (best-effort)
    let extraction = invoice.extraction
    if (!extraction?.data || Object.keys(extraction.data || {}).length === 0) {
      const absPath = invoice.filePath && !path.isAbsolute(invoice.filePath)
        ? path.join(process.cwd(), invoice.filePath)
        : invoice.filePath

      if (!absPath || !fs.existsSync(absPath)) {
        return res.status(400).json({ error: 'Invoice file not found on disk' })
      }

      const fresh = await invoiceService.extractInvoiceData(absPath)
      if (fresh?.method === 'error') {
        invoice.status = 'extraction_failed'
        invoice.extractionError = fresh.error || 'Extraction failed'
        invoice.extraction = {
          data: fresh.data || {},
          confidence: fresh.confidence || 0,
          method: fresh.method || 'error',
          raw: fresh.raw
        }
        await invoice.save()
        return res.status(200).json(invoice)
      }

      invoice.extraction = {
        data: fresh.data || {},
        confidence: fresh.confidence || 0,
        method: fresh.method || 'manual',
        raw: fresh.raw
      }
      extraction = invoice.extraction
    }

    const extractedData = extraction.data || {}

    invoice.supplierName = extractedData.supplierName || 'Unknown Supplier'
    invoice.amountTotal = extractedData.amountTotal || 0
    invoice.dateIssued = extractedData.dateIssued ? new Date(extractedData.dateIssued) : new Date()
    invoice.invoiceNumber = extractedData.invoiceNumber
    invoice.dueDate = extractedData.dueDate ? new Date(extractedData.dueDate) : undefined
    invoice.currency = extractedData.currency || 'MAD'
    invoice.contactInfo = extractedData.contactInfo

    const { amountUSD, exchangeRate, rateSource } = await currencyService.convertToUSD(
      invoice.amountTotal, invoice.currency
    )
    invoice.amountTotalUSD = amountUSD
    invoice.exchangeRate = exchangeRate
    invoice.exchangeRateSource = rateSource

    const anomalies = await invoiceService.runAnomalyChecks({
      supplierName: invoice.supplierName,
      invoiceNumber: invoice.invoiceNumber,
      dateIssued: invoice.dateIssued,
      amountTotal: invoice.amountTotal,
      confidence: extraction.confidence
    }, invoice._id, invoice.organization)

    invoice.anomalies = anomalies
    invoice.status = 'extracted'
    invoice.extractionError = undefined

    await invoice.save()

    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'status-change',
      actor: req.user._id,
      organization: invoice.organization,
      changes: [{ field: 'status', old: 'uploaded', new: 'extracted' }],
      note: 'Upload confirmed with missing fields warning',
      snapshot: { extraction: invoice.extraction, anomalies: invoice.anomalies },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    return res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Cancel upload after missing-fields warning (delete invoice + file)
const cancelUpload = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Not authorized to access this invoice' })
    }

    if (invoice.status !== 'uploaded') {
      return res.status(400).json({ error: 'Only uploaded invoices can be canceled' })
    }

    // Accountants can only cancel their own uploads; admins can cancel any in-org
    const createdById = invoice.createdBy?._id?.toString() || invoice.createdBy?.toString()
    const actorId = req.user._id?.toString()
    if (req.user.role === 'accountant' && createdById && actorId && createdById !== actorId) {
      return res.status(403).json({ error: 'Not authorized to cancel this upload' })
    }

    if (invoice.filePath) {
      const absPath = path.isAbsolute(invoice.filePath) ? invoice.filePath : path.join(process.cwd(), invoice.filePath)
      if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath)
      }
    }

    await Invoice.findByIdAndDelete(id)

    await AuditLog.log({
      entityType: 'invoice',
      entityId: id,
      action: 'update',
      actor: req.user._id,
      organization: invoice.organization,
      note: 'Invoice upload canceled',
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    return res.status(200).json({ message: 'Upload canceled and invoice deleted' })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get all invoices with filtering
const getInvoices = async (req, res) => {
  try {
    const { 
      status, 
      supplier, 
      dateFrom, 
      dateTo, 
      limit = 50, 
      skip = 0,
      sort = '-createdAt',
      organizationId
    } = req.query

    const filter = {}

    // Organization filtering
    if (req.user.role === 'superadmin') {
      // Superadmin can filter by organization or see all
      if (organizationId) {
        filter.organization = organizationId
      }
    } else {
      // Others can only see their organization's invoices
      filter.organization = req.user.organization
    }
    
    if (status) {
      filter.status = status
    }
    
    if (supplier) {
      filter.supplierName = { $regex: supplier, $options: 'i' }
    }
    
    const dateFromParsed = parseDateStart(dateFrom)
    const dateToParsed = parseDateEndInclusive(dateTo)
    if (dateFromParsed || dateToParsed) {
      filter.dateIssued = {}
      if (dateFromParsed) filter.dateIssued.$gte = dateFromParsed
      if (dateToParsed) filter.dateIssued.$lte = dateToParsed
    }

    const sortObj = {}
    const sortField = sort.startsWith('-') ? sort.slice(1) : sort
    sortObj[sortField] = sort.startsWith('-') ? -1 : 1

    // Limit and skip parsing
    const skipInt = Math.max(parseInt(skip) || 0, 0)
    const limitInt = Math.min(Math.max(parseInt(limit) || 50, 1), 200)

    // Project only the fields needed for the list view to avoid transferring
    // large blobs (e.g. extraction.raw) and reduce query/serialization time.
    const projection = {
      supplierName: 1,
      amountTotal: 1,
      amountTotalUSD: 1,
      currency: 1,
      dateIssued: 1,
      status: 1,
      invoiceNumber: 1,
      anomalies: 1,
      organization: 1,
      'extraction.confidence': 1,
      createdAt: 1
    }

    // Run the find and count in parallel for better latency on larger collections.
    const findPromise = Invoice.find(filter, projection)
      .sort(sortObj)
      .skip(skipInt)
      .limit(limitInt)
      .lean()

    const countPromise = Invoice.countDocuments(filter)

    const [invoices, total] = await Promise.all([findPromise.exec(), countPromise])

    res.status(200).json({
      invoices,
      total,
      limit: limitInt,
      skip: skipInt
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// List distinct supplier names for approved invoices (for stats filters)
const getApprovedSuppliersForStats = async (req, res) => {
  try {
    const { q = '' } = req.query

    // Only accountants/admins should call this; enforce org scoping
    const match = {
      organization: req.user.organization,
      status: 'approved'
    }

    if (q && typeof q === 'string') {
      match.supplierName = { $regex: q, $options: 'i' }
    }

    const suppliers = await Invoice.aggregate([
      { $match: match },
      { $group: { _id: '$supplierName' } },
      { $project: { _id: 0, supplierName: '$_id' } },
      { $sort: { supplierName: 1 } },
      { $limit: 1000 }
    ])

    res.status(200).json({ suppliers })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Approved-only statistics for visualisations page
const getApprovedInvoiceStats = async (req, res) => {
  try {
    const { dateFrom, dateTo } = req.query
    const suppliers = parseCsvOrArray(req.query.suppliers)

    const dateFromParsed = parseDateStart(dateFrom)
    const dateToParsed = parseDateEndInclusive(dateTo)

    const baseMatch = {
      organization: req.user.organization,
      status: 'approved'
    }

    if (suppliers.length > 0) {
      baseMatch.supplierName = { $in: suppliers }
    }

    const rangeMatch = { ...baseMatch }
    if (dateFromParsed || dateToParsed) {
      rangeMatch.dateIssued = {}
      if (dateFromParsed) rangeMatch.dateIssued.$gte = dateFromParsed
      if (dateToParsed) rangeMatch.dateIssued.$lte = dateToParsed
    }

    const now = new Date()
    const todayStart = new Date(now)
    todayStart.setHours(0, 0, 0, 0)
    const todayEnd = new Date(now)
    todayEnd.setHours(23, 59, 59, 999)
    const todayMatch = {
      ...baseMatch,
      dateIssued: { $gte: todayStart, $lte: todayEnd }
    }

    const todayApprovalMatch = {
      ...baseMatch,
      'approvals.approvedAt': { $gte: todayStart, $lte: todayEnd }
    }

    const topSuppliersLimit = suppliers.length > 0 ? 1000 : 10

    const amountUsdExpr = { $ifNull: ['$amountTotalUSD', '$amountTotal'] }

    const [result] = await Invoice.aggregate([
      { $match: baseMatch },
      {
        $facet: {
          kpisInRange: [
            { $match: rangeMatch },
            {
              $group: {
                _id: null,
                approvedTotal: { $sum: amountUsdExpr },
                approvedCount: { $sum: 1 }
              }
            },
            { $project: { _id: 0, approvedTotal: 1, approvedCount: 1 } }
          ],
          kpisToday: [
            { $match: todayMatch },
            {
              $group: {
                _id: null,
                approvedTotalToday: { $sum: amountUsdExpr },
                approvedCountToday: { $sum: 1 }
              }
            },
            { $project: { _id: 0, approvedTotalToday: 1, approvedCountToday: 1 } }
          ],
          kpisApprovalToday: [
            { $match: todayApprovalMatch },
            {
              $group: {
                _id: null,
                approvedTotalTodayByApprovalDate: { $sum: amountUsdExpr },
                approvedCountTodayByApprovalDate: { $sum: 1 }
              }
            },
            {
              $project: {
                _id: 0,
                approvedTotalTodayByApprovalDate: 1,
                approvedCountTodayByApprovalDate: 1
              }
            }
          ],
          monthly: [
            { $match: rangeMatch },
            {
              $group: {
                _id: {
                  y: { $year: '$dateIssued' },
                  m: { $month: '$dateIssued' }
                },
                totalAmount: { $sum: amountUsdExpr },
                count: { $sum: 1 }
              }
            },
            { $sort: { '_id.y': 1, '_id.m': 1 } },
            {
              $project: {
                _id: 0,
                month: {
                  $dateToString: {
                    format: '%Y-%m',
                    date: {
                      $dateFromParts: { year: '$_id.y', month: '$_id.m', day: 1 }
                    }
                  }
                },
                totalAmount: 1,
                count: 1
              }
            }
          ],
          topSuppliers: [
            { $match: rangeMatch },
            {
              $group: {
                _id: '$supplierName',
                totalAmount: { $sum: amountUsdExpr },
                count: { $sum: 1 }
              }
            },
            { $sort: { totalAmount: -1 } },
            { $limit: topSuppliersLimit },
            {
              $project: {
                _id: 0,
                supplierName: '$_id',
                totalAmount: 1,
                count: 1
              }
            }
          ],
          currencySummary: [
            { $match: rangeMatch },
            { $group: { _id: '$currency', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $project: { _id: 0, currency: '$_id', count: 1 } }
          ]
        }
      }
    ])

    const kpisInRange = (result?.kpisInRange && result.kpisInRange[0]) || { approvedTotal: 0, approvedCount: 0 }
    const kpisToday = (result?.kpisToday && result.kpisToday[0]) || { approvedTotalToday: 0, approvedCountToday: 0 }
    const kpisApprovalToday = (result?.kpisApprovalToday && result.kpisApprovalToday[0]) || {
      approvedTotalTodayByApprovalDate: 0,
      approvedCountTodayByApprovalDate: 0
    }
    const currencies = result?.currencySummary || []

    res.status(200).json({
      filters: {
        dateFrom: dateFromParsed ? dateFromParsed.toISOString() : null,
        dateTo: dateToParsed ? dateToParsed.toISOString() : null,
        suppliers
      },
      totalsCurrency: 'USD',
      kpis: {
        ...kpisInRange,
        ...kpisToday
        ,
        ...kpisApprovalToday
      },
      monthly: result?.monthly || [],
      topSuppliers: result?.topSuppliers || [],
      currencySummary: {
        currencies,
        multipleCurrencies: currencies.length > 1
      }
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get single invoice
const getInvoice = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
      .populate('createdBy', 'name email')
      .populate('approvals.approvedBy', 'name email')
      .populate('approvals.reviewerOverride.by', 'name email')
      .populate('anomalies.acknowledgedBy', 'name email')
      .populate('rejectedBy', 'name email')
      .populate('organization', 'name iconPath')

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Update invoice
const updateInvoice = async (req, res) => {
  try {
    const { id } = req.params

    // Viewers cannot update
    if (req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot modify invoices' })
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    // Check if editable
    if (!invoice.canEdit()) {
      return res.status(400).json({ 
        error: 'Invoice cannot be edited after posting',
        status: invoice.status
      })
    }

    const editableFields = [
      'supplierName', 'amountTotal', 'dateIssued', 'invoiceNumber',
      'dueDate', 'currency', 'contactInfo', 'notes'
    ]

    // Store old values for audit
    const oldValues = {}
    editableFields.forEach(field => {
      oldValues[field] = invoice[field]
    })
    const wasApproved = invoice.status === 'approved'
    const wasExtractionFailed = invoice.status === 'extraction_failed'

    // Apply updates
    editableFields.forEach(field => {
      if (req.body[field] !== undefined) {
        if (field === 'dateIssued' || field === 'dueDate') {
          invoice[field] = req.body[field] ? new Date(req.body[field]) : undefined
        } else {
          invoice[field] = req.body[field]
        }
      }
    })

    // If was approved, reset to extracted
    if (wasApproved) {
      invoice.status = 'extracted'
      invoice.approvals = {}
    }

    // If extraction had failed, promote to extracted on manual edit
    if (wasExtractionFailed) {
      invoice.status = 'extracted'
      invoice.extractionError = undefined
    }

    // Re-convert to USD if amount or currency changed
    if (req.body.amountTotal !== undefined || req.body.currency !== undefined) {
      const { amountUSD, exchangeRate, rateSource } = await currencyService.convertToUSD(
        invoice.amountTotal, invoice.currency
      )
      invoice.amountTotalUSD = amountUSD
      invoice.exchangeRate = exchangeRate
      invoice.exchangeRateSource = rateSource
    }

    // Re-run anomaly checks
    const anomalies = await invoiceService.runAnomalyChecks({
      supplierName: invoice.supplierName,
      invoiceNumber: invoice.invoiceNumber,
      dateIssued: invoice.dateIssued,
      amountTotal: invoice.amountTotal,
      confidence: invoice.extraction?.confidence
    }, invoice._id, invoice.organization)
    
    invoice.anomalies = anomalies

    await invoice.save()

    // Compute changes for audit
    const changes = computeChanges(oldValues, invoice, editableFields)
    if (wasApproved) {
      changes.push({ field: 'status', old: 'approved', new: 'extracted' })
    }
    if (wasExtractionFailed) {
      changes.push({ field: 'status', old: 'extraction_failed', new: 'extracted' })
    }

    if (changes.length > 0) {
      await AuditLog.log({
        entityType: 'invoice',
        entityId: invoice._id,
        action: 'update',
        actor: req.user._id,
        organization: invoice.organization,
        changes,
        note: wasApproved ? 'Invoice edited - approval reset' : wasExtractionFailed ? 'Invoice manually edited after extraction failure' : undefined,
        snapshot: { anomalies: invoice.anomalies },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })
    }

    // Feedback loop: if user corrected key header fields, teach the AI service this format.
    // This is best-effort and must never block or fail the request.
    try {
      const learnFields = ['supplierName', 'amountTotal', 'dateIssued', 'invoiceNumber', 'dueDate', 'currency', 'contactInfo']
      const shouldLearn = changes.some(c => learnFields.includes(c.field)) || wasExtractionFailed

      if (shouldLearn && invoice.filePath) {
        void invoiceService.learnExample({
          filePath: invoice.filePath,
          data: {
            supplierName: invoice.supplierName,
            invoiceNumber: invoice.invoiceNumber,
            dateIssued: invoice.dateIssued,
            dueDate: invoice.dueDate,
            currency: invoice.currency,
            amountTotal: invoice.amountTotal,
            contactInfo: invoice.contactInfo
          },
          meta: {
            source: 'invoice-update',
            invoiceId: invoice._id?.toString?.() || String(invoice._id),
            actorId: req.user?._id?.toString?.() || String(req.user?._id),
            changedFields: changes.map(c => c.field),
            timestamp: new Date().toISOString()
          }
        }).catch(err => {
          console.warn('AI learn-example failed:', err?.message || err)
        })
      }
    } catch (e) {
      // swallow
    }

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Approve invoice
const approveInvoice = async (req, res) => {
  try {
    const { id } = req.params

    // Viewers cannot approve
    if (req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot approve invoices' })
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    // Check approval eligibility
    const canApprove = invoiceService.canApproveWithRole(invoice, req.user.role)
    if (!canApprove.allowed) {
      return res.status(400).json({ 
        error: canApprove.reason,
        blockingAnomalies: canApprove.blockingAnomalies,
        unackedAnomalies: canApprove.unackedAnomalies
      })
    }

    const oldStatus = invoice.status
    invoice.status = 'approved'
    invoice.approvals = {
      approvedBy: req.user._id,
      approvedAt: new Date()
    }

    await invoice.save()

    // Audit log
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'approve',
      actor: req.user._id,
      organization: invoice.organization,
      changes: [{ field: 'status', old: oldStatus, new: 'approved' }],
      snapshot: { anomalies: invoice.anomalies },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Reject invoice
const rejectInvoice = async (req, res) => {
  try {
    const { id } = req.params
    const { note } = req.body

    // Viewers cannot reject
    if (req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot reject invoices' })
    }

    if (!note) {
      return res.status(400).json({ error: 'Rejection note is required' })
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    if (['posted', 'locked'].includes(invoice.status)) {
      return res.status(400).json({ error: 'Cannot reject posted or locked invoice' })
    }

    const oldStatus = invoice.status
    invoice.status = 'rejected'
    invoice.rejectedBy = req.user._id
    invoice.rejectedAt = new Date()
    invoice.rejectionNote = note
    invoice.approvals = {}

    await invoice.save()

    // Audit log
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'reject',
      actor: req.user._id,
      organization: invoice.organization,
      changes: [{ field: 'status', old: oldStatus, new: 'rejected' }],
      note,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Post invoice (status-only, no ledger)
const postInvoice = async (req, res) => {
  try {
    const { id } = req.params

    // Viewers cannot post
    if (req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot post invoices' })
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    if (!invoice.canPost()) {
      return res.status(400).json({ 
        error: 'Invoice must be approved with all required fields to post',
        status: invoice.status,
        requiredFields: {
          supplierName: !!invoice.supplierName,
          amountTotal: invoice.amountTotal != null,
          dateIssued: !!invoice.dateIssued
        }
      })
    }

    const oldStatus = invoice.status
    invoice.status = 'posted'
    invoice.postedAt = new Date()

    await invoice.save()

    // Audit log
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'post',
      actor: req.user._id,
      organization: invoice.organization,
      changes: [{ field: 'status', old: oldStatus, new: 'posted' }],
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Lock invoice (admin only)
const lockInvoice = async (req, res) => {
  try {
    const { id } = req.params

    // Only admin and superadmin can lock
    if (!['admin', 'superadmin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only admins can lock invoices' })
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    if (invoice.status !== 'posted') {
      return res.status(400).json({ error: 'Only posted invoices can be locked' })
    }

    const oldStatus = invoice.status
    invoice.status = 'locked'
    invoice.lockedAt = new Date()

    await invoice.save()

    // Audit log
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'lock',
      actor: req.user._id,
      organization: invoice.organization,
      changes: [{ field: 'status', old: oldStatus, new: 'locked' }],
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Acknowledge anomaly (accountant or admin)
const acknowledgeAnomaly = async (req, res) => {
  try {
    const { id, anomalyId } = req.params
    const { note } = req.body

    // Viewers cannot acknowledge
    if (req.user.role === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot acknowledge anomalies' })
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    // Check organization access
    if (!canAccessInvoice(req.user, invoice)) {
      return res.status(403).json({ error: 'Access denied to this invoice' })
    }

    if (!invoice.canEdit()) {
      return res.status(400).json({ error: 'Cannot modify posted or locked invoice' })
    }

    const anomaly = invoice.anomalies.id(anomalyId)
    if (!anomaly) {
      return res.status(404).json({ error: 'Anomaly not found' })
    }

    if (anomaly.acknowledgedBy) {
      return res.status(400).json({ error: 'Anomaly already acknowledged' })
    }

    anomaly.acknowledgedBy = req.user._id
    anomaly.acknowledgedAt = new Date()

    // Set reviewer override if provided note
    if (note) {
      if (!invoice.approvals) invoice.approvals = {}
      invoice.approvals.reviewerOverride = {
        by: req.user._id,
        at: new Date(),
        note
      }
    }

    await invoice.save()

    // Audit log
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'ack-anomaly',
      actor: req.user._id,
      organization: invoice.organization,
      note: `Acknowledged ${anomaly.type} anomaly: ${anomaly.message}${note ? ` - Note: ${note}` : ''}`,
      snapshot: { anomalies: invoice.anomalies },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json(invoice)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get invoice audit trail
const getInvoiceAuditTrail = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const logs = await AuditLog.getTrail('invoice', id)
    res.status(200).json(logs)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Delete invoice (admin only, only if not posted/locked)
const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    if (['posted', 'locked'].includes(invoice.status)) {
      return res.status(400).json({ error: 'Cannot delete posted or locked invoices' })
    }

    // Delete the file (resolve relative web path back to absolute storage path)
    if (invoice.filePath) {
      const absPath = path.isAbsolute(invoice.filePath) ? invoice.filePath : path.join(process.cwd(), invoice.filePath)
      if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath)
      }
    }

    await Invoice.findByIdAndDelete(id)

    // Audit log
    await AuditLog.log({
      entityType: 'invoice',
      entityId: id,
      action: 'update',
      actor: req.user._id,
      note: 'Invoice deleted',
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json({ message: 'Invoice deleted successfully' })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Retry extraction for failed invoices
const retryExtraction = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Invalid invoice ID' })
    }

    const invoice = await Invoice.findById(id)
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' })
    }

    const oldStatus = invoice.status

    if (!['extraction_failed', 'uploaded'].includes(invoice.status)) {
      return res.status(400).json({ error: 'Can only retry extraction for failed or uploaded invoices' })
    }

    // Resolve file path
    const absPath = invoice.filePath && !path.isAbsolute(invoice.filePath)
      ? path.join(process.cwd(), invoice.filePath)
      : invoice.filePath

    if (!absPath || !fs.existsSync(absPath)) {
      return res.status(400).json({ error: 'Invoice file not found on disk' })
    }

    // Call AI service for extraction
    const extraction = await invoiceService.extractInvoiceData(absPath)

    // extraction_failed should represent technical failure only
    const extractionFailed = extraction?.method === 'error'

    if (extractionFailed) {
      invoice.extractionError = extraction.error || 'No data could be extracted from the invoice'
      invoice.extraction = {
        data: extraction.data || {},
        confidence: extraction.confidence || 0,
        method: extraction.method || 'error',
        raw: extraction.raw
      }
      await invoice.save()

      return res.status(200).json(invoice)
    }

    // Store extraction metadata for review
    const extractedData = extraction.data || {}
    invoice.extraction = {
      data: extractedData,
      confidence: extraction.confidence || 0,
      method: extraction.method || 'manual',
      raw: extraction.raw
    }

    const missingFields = getMissingHeaderFields(extractedData)
    if (missingFields.length > 0) {
      invoice.status = 'uploaded'
      invoice.extractionError = undefined
      await invoice.save()
      const payload = invoice.toObject()
      payload.needsConfirmation = true
      payload.missingFields = missingFields
      return res.status(200).json(payload)
    }

    // Extraction succeeded — update invoice
    // extractedData already defined above

    invoice.supplierName = extractedData.supplierName || 'Unknown Supplier'
    invoice.amountTotal = extractedData.amountTotal || 0
    invoice.dateIssued = extractedData.dateIssued ? new Date(extractedData.dateIssued) : new Date()
    invoice.invoiceNumber = extractedData.invoiceNumber
    invoice.dueDate = extractedData.dueDate ? new Date(extractedData.dueDate) : undefined
    invoice.currency = extractedData.currency || 'MAD'
    invoice.contactInfo = extractedData.contactInfo

    // Convert amount to USD
    const { amountUSD, exchangeRate, rateSource } = await currencyService.convertToUSD(
      invoice.amountTotal, invoice.currency
    )
    invoice.amountTotalUSD = amountUSD
    invoice.exchangeRate = exchangeRate
    invoice.exchangeRateSource = rateSource

    invoice.extraction = {
      data: extractedData,
      confidence: extraction.confidence || 0,
      method: extraction.method || 'manual',
      raw: extraction.raw
    }

    // Run anomaly checks
    const anomalies = await invoiceService.runAnomalyChecks({
      supplierName: invoice.supplierName,
      invoiceNumber: invoice.invoiceNumber,
      dateIssued: invoice.dateIssued,
      amountTotal: invoice.amountTotal,
      confidence: extraction.confidence
    }, invoice._id, invoice.organization)

    invoice.anomalies = anomalies
    invoice.status = 'extracted'
    invoice.extractionError = undefined

    await invoice.save()

    // Audit log for retry success
    await AuditLog.log({
      entityType: 'invoice',
      entityId: invoice._id,
      action: 'status-change',
      actor: req.user._id,
      changes: [{ field: 'status', old: oldStatus, new: 'extracted' }],
      note: `Retry extraction succeeded with ${(extraction.confidence * 100).toFixed(0)}% confidence`,
      snapshot: { extraction: invoice.extraction, anomalies: invoice.anomalies },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json(invoice)
  } catch (error) {
    console.error('Retry extraction error:', error)
    res.status(500).json({ error: error.message })
  }
}

// Get exchange rates
const getExchangeRates = async (req, res) => {
  try {
    const { rates, source } = await currencyService.getRates()
    res.status(200).json({ rates, source, baseCurrency: 'USD' })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Export invoices as CSV (organization-scoped)
const exportInvoicesCsv = async (req, res) => {
  try {
    const filter = buildInvoiceFilterFromQuery(req)

    // Basic filename
    const isoDate = new Date().toISOString().slice(0, 10)
    const filename = `invoices-export-${isoDate}.csv`

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.setHeader('Cache-Control', 'no-store')
    // Allow frontend JS to read filename
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition')

    const headers = [
      'supplierName',
      'invoiceNumber',
      'dateIssued',
      'dueDate',
      'currency',
      'amountTotal',
      'amountTotalUSD',
      'exchangeRate',
      'exchangeRateSource',
      'status',
      'contactInfo',
      'notes',
      'approvedAt',
      'postedAt',
      'lockedAt',
      'createdAt',
      'updatedAt',
    ]

    res.write(headers.join(',') + '\n')

    const projection = {
      supplierName: 1,
      invoiceNumber: 1,
      dateIssued: 1,
      dueDate: 1,
      currency: 1,
      amountTotal: 1,
      amountTotalUSD: 1,
      exchangeRate: 1,
      exchangeRateSource: 1,
      status: 1,
      contactInfo: 1,
      notes: 1,
      approvals: 1,
      postedAt: 1,
      lockedAt: 1,
      createdAt: 1,
      updatedAt: 1,
    }

    const cursor = Invoice.find(filter, projection)
      .sort({ dateIssued: -1, createdAt: -1 })
      .lean()
      .cursor()

    for await (const inv of cursor) {
      const row = [
        csvEscape(inv.supplierName),
        csvEscape(inv.invoiceNumber),
        csvEscape(formatDateForCsv(inv.dateIssued)),
        csvEscape(formatDateForCsv(inv.dueDate)),
        csvEscape(inv.currency),
        csvEscape(inv.amountTotal),
        csvEscape(inv.amountTotalUSD),
        csvEscape(inv.exchangeRate),
        csvEscape(inv.exchangeRateSource),
        csvEscape(inv.status),
        csvEscape(inv.contactInfo),
        csvEscape(inv.notes),
        csvEscape(formatDateForCsv(inv.approvals?.approvedAt)),
        csvEscape(formatDateForCsv(inv.postedAt)),
        csvEscape(formatDateForCsv(inv.lockedAt)),
        csvEscape(formatDateForCsv(inv.createdAt)),
        csvEscape(formatDateForCsv(inv.updatedAt)),
      ]
      res.write(row.join(',') + '\n')
    }

    res.end()
  } catch (error) {
    console.error('CSV export error:', error)
    res.status(500).json({ error: error.message })
  }
}

// Import invoices from CSV (admin only)
// CSV columns (case-insensitive):
// - supplierName, invoiceNumber, dateIssued, dueDate, currency, amountTotal, contactInfo, notes, status, approvedAt
const importInvoicesFromCsv = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No CSV file uploaded' })
    }

    if (!req.user?.organization) {
      return res.status(400).json({ error: 'User must belong to an organization to import invoices' })
    }

    const organizationId = req.user.organization

    const relPath = path.relative(process.cwd(), req.file.path).split(path.sep).join('/')
    const csvText = fs.readFileSync(req.file.path, 'utf8')

    let records
    try {
      records = parseCsv(csvText, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true
      })
    } catch (e) {
      return res.status(400).json({ error: 'Invalid CSV format: ' + (e.message || 'parse error') })
    }

    const maxRows = Math.max(parseInt(process.env.CSV_IMPORT_MAX_ROWS || '5000', 10) || 5000, 1)
    if (records.length > maxRows) {
      return res.status(400).json({ error: `CSV has ${records.length} rows; maximum allowed is ${maxRows}` })
    }

    const errors = []
    const docs = []

    for (let i = 0; i < records.length; i++) {
      const rowNumber = i + 2 // header is row 1
      const rec = normalizeCsvRecord(records[i])

      const supplierName = pickFirst(rec, ['suppliername', 'supplier', 'vendor', 'vendorname'])
      const invoiceNumber = pickFirst(rec, ['invoicenumber', 'invoice_no', 'invoice#', 'invoice'])
      const dateIssuedRaw = pickFirst(rec, ['dateissued', 'invoicedate', 'issuedate', 'date'])
      const dueDateRaw = pickFirst(rec, ['duedate', 'due'])
      const currency = (pickFirst(rec, ['currency']) || 'MAD').toString().trim().toUpperCase()
      const amountRaw = pickFirst(rec, ['amounttotal', 'amount', 'total', 'totalamount'])
      const contactInfo = pickFirst(rec, ['contactinfo', 'contact'])
      const notes = pickFirst(rec, ['notes', 'note', 'memo'])
      const statusRaw = pickFirst(rec, ['status'])
      const approvedAtRaw = pickFirst(rec, ['approvedat', 'approved_at'])

      const amountTotal = parseAmountNumber(amountRaw)
      const dateIssued = parseDateMiddayIfDateOnly(dateIssuedRaw)
      const dueDate = parseDateMiddayIfDateOnly(dueDateRaw)
      const approvedAt = parseDateMiddayIfDateOnly(approvedAtRaw) || new Date()

      if (!supplierName) {
        errors.push({ row: rowNumber, error: 'Missing supplierName' })
        continue
      }
      if (amountTotal == null) {
        errors.push({ row: rowNumber, error: 'Missing/invalid amountTotal' })
        continue
      }
      if (!dateIssued) {
        errors.push({ row: rowNumber, error: 'Missing/invalid dateIssued' })
        continue
      }

      const statusAllowed = ['approved', 'posted', 'locked', 'extracted', 'rejected', 'uploaded', 'extraction_failed']
      const statusNormalized = String(statusRaw || '').trim().toLowerCase()
      const status = statusAllowed.includes(statusNormalized)
        ? statusNormalized
        : 'approved'

      docs.push({
        supplierName,
        invoiceNumber: invoiceNumber || undefined,
        dateIssued,
        dueDate: dueDate || undefined,
        currency: currency || 'MAD',
        amountTotal,
        contactInfo: contactInfo || undefined,
        notes: notes || 'Imported from CSV',
        status,
        filePath: relPath,
        originalFilename: req.file.originalname,
        approvals: (['approved', 'posted', 'locked'].includes(status))
          ? { approvedBy: req.user._id, approvedAt }
          : {},
        postedAt: status === 'posted' ? approvedAt : undefined,
        lockedAt: status === 'locked' ? approvedAt : undefined,
        rejectedBy: status === 'rejected' ? req.user._id : undefined,
        rejectedAt: status === 'rejected' ? approvedAt : undefined,
        createdBy: req.user._id,
        organization: organizationId
      })
    }

    // Compute USD conversion for docs (sequential to keep it simple + stable)
    for (const doc of docs) {
      const { amountUSD, exchangeRate, rateSource } = await currencyService.convertToUSD(
        doc.amountTotal,
        doc.currency
      )
      doc.amountTotalUSD = amountUSD
      doc.exchangeRate = exchangeRate
      doc.exchangeRateSource = rateSource
    }

    const BATCH = 500
    let insertedCount = 0
    const insertedIds = []

    for (let i = 0; i < docs.length; i += BATCH) {
      const batch = docs.slice(i, i + BATCH)
      try {
        const inserted = await Invoice.insertMany(batch, { ordered: false })
        insertedCount += inserted.length
        for (const inv of inserted) insertedIds.push(inv._id)
      } catch (e) {
        const inserted = e?.insertedDocs || []
        insertedCount += inserted.length
        for (const inv of inserted) insertedIds.push(inv._id)

        const writeErrors = e?.writeErrors
        if (Array.isArray(writeErrors)) {
          for (const we of writeErrors) {
            const idx = typeof we?.index === 'number' ? we.index : null
            const row = idx == null ? null : (i + idx + 2)
            errors.push({ row, error: we?.errmsg || we?.message || 'Insert error' })
          }
        } else {
          errors.push({ row: null, error: e?.message || 'Insert error' })
        }
      }
    }

    // Create audit log entries for inserted invoices (cap to avoid huge audit floods)
    const auditCap = Math.max(parseInt(process.env.CSV_IMPORT_AUDIT_CAP || '200', 10) || 200, 0)
    const toAudit = insertedIds.slice(0, auditCap)
    for (const invoiceId of toAudit) {
      await AuditLog.log({
        entityType: 'invoice',
        entityId: invoiceId,
        action: 'create',
        actor: req.user._id,
        note: `Imported from CSV: ${req.file.originalname}`,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        organization: organizationId
      })
    }

    if (insertedIds.length > auditCap) {
      console.warn(`[CSV Import] Skipped audit logs for ${insertedIds.length - auditCap} invoices (cap=${auditCap})`)
    }

    return res.status(200).json({
      insertedCount,
      attemptedCount: docs.length,
      invalidRowCount: records.length - docs.length,
      errorCount: errors.length,
      errors: errors.slice(0, 50),
      filePath: relPath
    })
  } catch (error) {
    console.error('CSV import error:', error)
    res.status(500).json({ error: error.message })
  }
}

module.exports = {
  uploadInvoice,
  importInvoicesFromCsv,
  exportInvoicesCsv,
  getInvoices,
  getApprovedSuppliersForStats,
  getApprovedInvoiceStats,
  getInvoice,
  updateInvoice,
  approveInvoice,
  rejectInvoice,
  postInvoice,
  lockInvoice,
  acknowledgeAnomaly,
  getInvoiceAuditTrail,
  deleteInvoice,
  confirmUpload,
  cancelUpload,
  retryExtraction,
  getExchangeRates
}
