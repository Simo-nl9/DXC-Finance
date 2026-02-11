const express = require('express')
const router = express.Router()
const { getAuditLogs, getEntityAuditTrail } = require('../controllers/auditController')
const requireAuth = require('../middleware/requireAuth')
const requireRole = require('../middleware/requireRole')

// All audit routes require admin role
router.use(requireAuth)
router.use(requireRole('admin'))

// Get audit logs with filters
router.get('/', getAuditLogs)

// Get audit trail for specific entity
router.get('/:entityType/:entityId', getEntityAuditTrail)

module.exports = router
