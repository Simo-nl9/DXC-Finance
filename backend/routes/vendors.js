const express = require('express')
const router = express.Router()
const {
  getVendors,
  getVendor,
  createVendor,
  updateVendor
} = require('../controllers/vendorController')
const requireAuth = require('../middleware/requireAuth')

// All vendor routes require authentication
router.use(requireAuth)

// Routes
router.get('/', getVendors)
router.get('/:id', getVendor)
router.post('/', createVendor)
router.patch('/:id', updateVendor)

module.exports = router
