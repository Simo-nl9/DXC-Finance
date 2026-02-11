const AuditLog = require('../models/auditLogModel')

// Get audit logs (filtered by organization for non-superadmin)
const getAuditLogs = async (req, res) => {
  try {
    const { entityType, entityId, action, actor, limit = 100, skip = 0 } = req.query
    
    const filter = {}
    
    // Organization filtering
    if (req.user.role !== 'superadmin') {
      filter.organization = req.user.organization
    } else if (req.query.organizationId) {
      filter.organization = req.query.organizationId
    }
    
    if (entityType) filter.entityType = entityType
    if (entityId) filter.entityId = entityId
    if (action) filter.action = action
    if (actor) filter.actor = actor

    const logs = await AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip(parseInt(skip))
      .limit(parseInt(limit))
      .populate('actor', 'name email role')

    const total = await AuditLog.countDocuments(filter)

    res.status(200).json({
      logs,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get audit trail for specific entity
const getEntityAuditTrail = async (req, res) => {
  try {
    const { entityType, entityId } = req.params
    const { limit = 50, skip = 0 } = req.query

    // Check if user has access to this entity
    // For now we'll check in the logs themselves since they have organization
    const filter = { entityType, entityId }
    
    // Organization filtering
    if (req.user.role !== 'superadmin') {
      filter.organization = req.user.organization
    }

    const logs = await AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip(parseInt(skip))
      .limit(parseInt(limit))
      .populate('actor', 'name email role')

    res.status(200).json(logs)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

module.exports = {
  getAuditLogs,
  getEntityAuditTrail
}
