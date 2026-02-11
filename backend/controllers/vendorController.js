const Vendor = require('../models/vendorModel')
const AuditLog = require('../models/auditLogModel')

// Get all vendors
const getVendors = async (req, res) => {
  try {
    const { search, limit = 100, skip = 0 } = req.query
    
    let filter = {}
    if (search) {
      filter = { $text: { $search: search } }
    }

    const vendors = await Vendor.find(filter)
      .sort({ name: 1 })
      .skip(parseInt(skip))
      .limit(parseInt(limit))

    const total = await Vendor.countDocuments(filter)

    res.status(200).json({
      vendors,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get single vendor
const getVendor = async (req, res) => {
  try {
    const vendor = await Vendor.findById(req.params.id)
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found' })
    }
    res.status(200).json(vendor)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Create vendor
const createVendor = async (req, res) => {
  try {
    const { name, contactInfo } = req.body

    if (!name) {
      return res.status(400).json({ error: 'Vendor name is required' })
    }

    const vendor = await Vendor.create({ name, contactInfo })

    // Audit log
    await AuditLog.log({
      entityType: 'vendor',
      entityId: vendor._id,
      action: 'create',
      actor: req.user._id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(201).json(vendor)
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

// Update vendor
const updateVendor = async (req, res) => {
  try {
    const { name, contactInfo } = req.body
    const vendor = await Vendor.findById(req.params.id)

    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found' })
    }

    const changes = []
    if (name && name !== vendor.name) {
      changes.push({ field: 'name', old: vendor.name, new: name })
      vendor.name = name
    }
    if (contactInfo) {
      changes.push({ field: 'contactInfo', old: vendor.contactInfo, new: contactInfo })
      vendor.contactInfo = contactInfo
    }

    await vendor.save()

    // Audit log
    if (changes.length > 0) {
      await AuditLog.log({
        entityType: 'vendor',
        entityId: vendor._id,
        action: 'update',
        actor: req.user._id,
        changes,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })
    }

    res.status(200).json(vendor)
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

module.exports = {
  getVendors,
  getVendor,
  createVendor,
  updateVendor
}
