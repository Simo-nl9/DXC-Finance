const User = require('../models/userModel')
const Organization = require('../models/organizationModel')
const AuditLog = require('../models/auditLogModel')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')

const createToken = (_id, email, name, role, organization = null) => {
  const payload = { _id, email, name, role }
  if (organization) {
    payload.organization = organization
  }
  return jwt.sign(payload, process.env.SECRET, { expiresIn: '3d' })
}

// Login user
const loginUser = async (req, res) => {
  const { email, password } = req.body

  try {
    const user = await User.login(email, password)
    
    // Check if user is active
    if (!user.isActive) {
      return res.status(403).json({ error: 'Account is deactivated. Contact your administrator.' })
    }
    
    // Populate organization if exists
    await user.populate('organization', 'name iconPath')
    
    const token = createToken(user._id, user.email, user.name, user.role, user.organization?._id)

    // Audit log
    await AuditLog.log({
      entityType: 'user',
      entityId: user._id,
      action: 'login',
      actor: user._id,
      organization: user.organization?._id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json({
      email: user.email,
      name: user.name,
      role: user.role,
      organization: user.organization ? {
        _id: user.organization._id,
        name: user.organization.name,
        iconPath: user.organization.iconPath
      } : null,
      token
    })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

// Register organization with admin (public signup)
const registerOrganization = async (req, res) => {
  const { email, password, name, organizationName, organizationDescription, organizationWebsite, organizationAddress, organizationPhone } = req.body

  try {
    // Check if this is the first user (becomes superadmin)
    const userCount = await User.countDocuments()
    const isFirstUser = userCount === 0

    if (isFirstUser) {
      // First user becomes superadmin (no organization required)
      const user = await User.signup(email, password, name, 'superadmin', null)
      
      // Audit log
      await AuditLog.log({
        entityType: 'user',
        entityId: user._id,
        action: 'register',
        actor: user._id,
        note: 'Initial superadmin user created',
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })

      const token = createToken(user._id, user.email, user.name, user.role, null)
      return res.status(201).json({
        email: user.email,
        name: user.name,
        role: user.role,
        organization: null,
        token,
        message: 'Superadmin user created successfully'
      })
    }

    // For subsequent users, create organization and admin
    if (!organizationName) {
      return res.status(400).json({ error: 'Organization name is required' })
    }

    // Create temporary user ID for organization createdBy (will update after)
    const mongoose = require('mongoose')
    const tempUserId = new mongoose.Types.ObjectId()

    // Create organization first
    const organization = await Organization.create({
      name: organizationName,
      description: organizationDescription,
      website: organizationWebsite,
      address: organizationAddress,
      phone: organizationPhone,
      createdBy: tempUserId
    })

    // Create admin user for this organization
    const user = await User.signup(email, password, name, 'admin', organization._id)

    // Update organization's createdBy to actual user
    organization.createdBy = user._id
    await organization.save()
    
    // Audit log
    await AuditLog.log({
      entityType: 'user',
      entityId: user._id,
      action: 'register',
      actor: user._id,
      organization: organization._id,
      note: `Organization admin created for ${organizationName}`,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    const token = createToken(user._id, user.email, user.name, user.role, organization._id)
    
    res.status(201).json({
      email: user.email,
      name: user.name,
      role: user.role,
      organization: {
        _id: organization._id,
        name: organization.name,
        iconPath: organization.iconPath
      },
      token,
      message: 'Organization and admin created successfully'
    })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

// Register new user within an organization (admin only)
const registerUser = async (req, res) => {
  const { email, password, name, role, organizationId } = req.body

  try {
    const currentUser = req.user
    
    // Validate role
    const allowedRoles = ['admin', 'accountant', 'viewer']
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Allowed roles: admin, accountant, viewer' })
    }

    let targetOrgId = organizationId

    // Superadmin can create users in any organization
    if (currentUser.role === 'superadmin') {
      if (!targetOrgId) {
        return res.status(400).json({ error: 'Organization ID is required for superadmin to create users' })
      }
      // Verify organization exists
      const org = await Organization.findById(targetOrgId)
      if (!org) {
        return res.status(404).json({ error: 'Organization not found' })
      }
    } else if (currentUser.role === 'admin') {
      // Admins can only create users in their own organization
      targetOrgId = currentUser.organization
    } else {
      return res.status(403).json({ error: 'Only admins and superadmins can register new users' })
    }

    const user = await User.signup(email, password, name, role, targetOrgId)
    
    // Audit log
    await AuditLog.log({
      entityType: 'user',
      entityId: user._id,
      action: 'register',
      actor: currentUser._id,
      organization: targetOrgId,
      note: `User registered by ${currentUser.role}`,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(201).json({
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      organization: targetOrgId,
      message: 'User registered successfully'
    })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

// Logout user (audit only, client handles token removal)
const logoutUser = async (req, res) => {
  try {
    if (req.user) {
      await AuditLog.log({
        entityType: 'user',
        entityId: req.user._id,
        action: 'logout',
        actor: req.user._id,
        organization: req.user.organization,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })
    }
    res.status(200).json({ message: 'Logged out successfully' })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get current user info
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate('organization', 'name iconPath description')
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    res.status(200).json(user)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// List users (filtered by organization for non-superadmins)
const listUsers = async (req, res) => {
  try {
    const currentUser = req.user
    let filter = {}

    // Superadmin sees all users
    // Admin sees only users in their organization
    if (currentUser.role !== 'superadmin') {
      filter.organization = currentUser.organization
    }

    // Allow filtering by organization (for superadmin)
    if (req.query.organizationId && currentUser.role === 'superadmin') {
      filter.organization = req.query.organizationId
    }

    const users = await User.find(filter)
      .select('-password')
      .populate('organization', 'name iconPath')
      .sort({ createdAt: -1 })
    
    res.status(200).json(users)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Update user role (admin only, within their organization)
const updateUserRole = async (req, res) => {
  const { id } = req.params
  const { role } = req.body

  try {
    const currentUser = req.user
    const allowedRoles = ['admin', 'accountant', 'viewer']
    
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Allowed roles: admin, accountant, viewer' })
    }

    const user = await User.findById(id)
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }

    // Prevent modifying superadmin
    if (user.role === 'superadmin') {
      return res.status(403).json({ error: 'Cannot modify superadmin role' })
    }

    // Only superadmin or admin from same organization can update
    if (currentUser.role !== 'superadmin' && 
        currentUser.organization?.toString() !== user.organization?.toString()) {
      return res.status(403).json({ error: 'Cannot modify users from other organizations' })
    }

    const oldRole = user.role
    user.role = role
    await user.save()

    // Audit log
    await AuditLog.log({
      entityType: 'user',
      entityId: user._id,
      action: 'update',
      actor: req.user._id,
      organization: user.organization,
      changes: [{ field: 'role', old: oldRole, new: role }],
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json({
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      organization: user.organization
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Delete user (admin only, within their organization)
const deleteUser = async (req, res) => {
  const { id } = req.params

  try {
    const currentUser = req.user
    const user = await User.findById(id)

    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }

    // Prevent self-deletion
    if (user._id.toString() === currentUser._id.toString()) {
      return res.status(400).json({ error: 'Cannot delete your own account' })
    }

    // Prevent deleting superadmin
    if (user.role === 'superadmin') {
      return res.status(403).json({ error: 'Cannot delete superadmin' })
    }

    // Only superadmin or admin from same organization can delete
    if (currentUser.role !== 'superadmin' && 
        currentUser.organization?.toString() !== user.organization?.toString()) {
      return res.status(403).json({ error: 'Cannot delete users from other organizations' })
    }

    // Soft delete by deactivating the user
    user.isActive = false
    await user.save()

    // Audit log
    await AuditLog.log({
      entityType: 'user',
      entityId: user._id,
      action: 'update',
      actor: req.user._id,
      organization: user.organization,
      changes: [{ field: 'isActive', old: true, new: false }],
      note: 'User account deactivated',
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    })

    res.status(200).json({ message: 'User deleted successfully' })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get user activity (audit trail for a specific user)
const getUserActivity = async (req, res) => {
  const { id } = req.params
  const { limit = 100, skip = 0 } = req.query

  try {
    const currentUser = req.user
    const targetUser = await User.findById(id).populate('organization', 'name')

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' })
    }

    // Only superadmin or admin from same organization can view activity
    if (currentUser.role !== 'superadmin') {
      const currentOrgId = currentUser.organization?._id?.toString() || currentUser.organization?.toString()
      const targetOrgId = targetUser.organization?._id?.toString() || targetUser.organization?.toString()
      if (currentOrgId !== targetOrgId) {
        return res.status(403).json({ error: 'Cannot view activity of users from other organizations' })
      }
    }

    // Validate the user ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID' })
    }

    const logs = await AuditLog.find({ actor: new mongoose.Types.ObjectId(id) })
      .sort({ timestamp: -1 })
      .skip(parseInt(skip))
      .limit(parseInt(limit))
      .populate('actor', 'name email role')

    const total = await AuditLog.countDocuments({ actor: new mongoose.Types.ObjectId(id) })

    res.status(200).json({
      user: {
        _id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        organization: targetUser.organization
      },
      logs,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// List all organizations (superadmin only)
const listOrganizations = async (req, res) => {
  try {
    const organizations = await Organization.find()
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
    
    res.status(200).json(organizations)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Get single organization
const getOrganization = async (req, res) => {
  const { id } = req.params

  try {
    const currentUser = req.user
    const organization = await Organization.findById(id)
      .populate('createdBy', 'name email')

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' })
    }

    // Only superadmin or members of the organization can view
    if (currentUser.role !== 'superadmin' && 
        currentUser.organization?.toString() !== id) {
      return res.status(403).json({ error: 'Access denied' })
    }

    res.status(200).json(organization)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// Update organization (admin of org or superadmin)
const updateOrganization = async (req, res) => {
  const { id } = req.params
  const { name, description, website, address, phone } = req.body

  try {
    const currentUser = req.user
    const organization = await Organization.findById(id)

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' })
    }

    // Only superadmin or admin of the organization can update
    if (currentUser.role !== 'superadmin' && 
        (currentUser.role !== 'admin' || currentUser.organization?.toString() !== id)) {
      return res.status(403).json({ error: 'Access denied' })
    }

    const changes = []
    if (name && name !== organization.name) {
      changes.push({ field: 'name', old: organization.name, new: name })
      organization.name = name
    }
    if (description !== undefined && description !== organization.description) {
      changes.push({ field: 'description', old: organization.description, new: description })
      organization.description = description
    }
    if (website !== undefined && website !== organization.website) {
      changes.push({ field: 'website', old: organization.website, new: website })
      organization.website = website
    }
    if (address !== undefined && address !== organization.address) {
      changes.push({ field: 'address', old: organization.address, new: address })
      organization.address = address
    }
    if (phone !== undefined && phone !== organization.phone) {
      changes.push({ field: 'phone', old: organization.phone, new: phone })
      organization.phone = phone
    }

    await organization.save()

    if (changes.length > 0) {
      await AuditLog.log({
        entityType: 'organization',
        entityId: organization._id,
        action: 'update',
        actor: req.user._id,
        organization: organization._id,
        changes,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })
    }

    res.status(200).json(organization)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

module.exports = {
  loginUser,
  registerOrganization,
  registerUser,
  logoutUser,
  getMe,
  listUsers,
  updateUserRole,
  deleteUser,
  getUserActivity,
  listOrganizations,
  getOrganization,
  updateOrganization
}
