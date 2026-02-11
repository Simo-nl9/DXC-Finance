const express = require('express')
const router = express.Router()
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const {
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
} = require('../controllers/authController')
const requireAuth = require('../middleware/requireAuth')
const requireRole = require('../middleware/requireRole')
const { requireAdmin } = require('../middleware/requireRole')

// Configure multer for organization icon uploads
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads'
const ORG_ICONS_DIR = path.join(UPLOAD_DIR, 'org-icons')

// Ensure directory exists
if (!fs.existsSync(ORG_ICONS_DIR)) {
  fs.mkdirSync(ORG_ICONS_DIR, { recursive: true })
}

const iconStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, ORG_ICONS_DIR)
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    const ext = path.extname(file.originalname)
    cb(null, `org-icon-${uniqueSuffix}${ext}`)
  }
})

const iconUpload = multer({
  storage: iconStorage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|svg|webp/
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase())
    const mimetype = allowedTypes.test(file.mimetype)
    if (extname && mimetype) {
      return cb(null, true)
    }
    cb(new Error('Only image files are allowed'))
  }
})

// Public routes
router.post('/login', loginUser)

// Register organization with admin (public signup)
router.post('/register-organization', registerOrganization)

// Protected routes
router.post('/logout', requireAuth, logoutUser)
router.get('/me', requireAuth, getMe)

// Admin routes - register users within organization
router.post('/register', requireAuth, requireAdmin, registerUser)

// User management (admin only)
router.get('/users', requireAuth, requireAdmin, listUsers)
router.patch('/users/:id/role', requireAuth, requireAdmin, updateUserRole)
router.delete('/users/:id', requireAuth, requireAdmin, deleteUser)
router.get('/users/:id/activity', requireAuth, requireAdmin, getUserActivity)

// Organization management
router.get('/organizations', requireAuth, requireRole('superadmin'), listOrganizations)
router.get('/organizations/:id', requireAuth, getOrganization)
router.patch('/organizations/:id', requireAuth, requireAdmin, updateOrganization)

// Upload organization icon
router.post('/organizations/:id/icon', requireAuth, requireAdmin, iconUpload.single('icon'), async (req, res) => {
  try {
    const { id } = req.params
    const Organization = require('../models/organizationModel')
    
    const organization = await Organization.findById(id)
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' })
    }

    // Check access
    if (req.user.role !== 'superadmin' && req.user.organization?.toString() !== id) {
      return res.status(403).json({ error: 'Access denied' })
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' })
    }

    // Delete old icon if exists
    if (organization.iconPath) {
      const oldPath = path.join(process.cwd(), organization.iconPath)
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath)
      }
    }

    // Save new icon path
    const iconPath = path.relative(process.cwd(), req.file.path).split(path.sep).join('/')
    organization.iconPath = iconPath
    await organization.save()

    res.status(200).json({
      message: 'Icon uploaded successfully',
      iconPath: iconPath
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

module.exports = router
