/**
 * Middleware to require specific role(s) for route access
 * @param {...string} roles - Allowed roles (e.g., 'superadmin', 'admin', 'accountant', 'viewer')
 * @returns Express middleware function
 * 
 * Role hierarchy:
 * - superadmin: Full access to everything, all organizations
 * - admin: Full access within their organization
 * - accountant: Can upload, edit, approve invoices within their organization
 * - viewer: Read-only access to dashboard within their organization
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    // requireAuth must be called before this middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' })
    }

    // Superadmin always has access
    if (req.user.role === 'superadmin') {
      return next()
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Access denied. Insufficient permissions.',
        required: roles,
        current: req.user.role
      })
    }

    next()
  }
}

/**
 * Middleware to require admin or higher role
 * This allows both 'admin' and 'superadmin' roles
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  if (!['superadmin', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ 
      error: 'Admin access required',
      current: req.user.role
    })
  }

  next()
}

/**
 * Middleware to allow only non-viewer roles (for modification actions)
 */
const requireModifyAccess = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  if (req.user.role === 'viewer') {
    return res.status(403).json({ 
      error: 'Viewers have read-only access',
      current: req.user.role
    })
  }

  next()
}

module.exports = requireRole
module.exports.requireAdmin = requireAdmin
module.exports.requireModifyAccess = requireModifyAccess
