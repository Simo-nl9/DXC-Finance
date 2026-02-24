const express = require('express')
const router = express.Router()
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const {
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
} = require('../controllers/invoiceController')
const requireAuth = require('../middleware/requireAuth')
const requireRole = require('../middleware/requireRole')

const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads'
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE) || 20 * 1024 * 1024 // 20MB default
const MAX_CSV_FILE_SIZE = parseInt(process.env.MAX_CSV_FILE_SIZE) || 10 * 1024 * 1024 // 10MB default

// Ensure upload directory exists
const uploadsPath = path.join(process.cwd(), UPLOAD_DIR, 'invoices')
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true })
}

// Ensure CSV import directory exists
const csvImportsPath = path.join(process.cwd(), UPLOAD_DIR, 'invoices', 'import-csv')
if (!fs.existsSync(csvImportsPath)) {
  fs.mkdirSync(csvImportsPath, { recursive: true })
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsPath)
  },
  filename: (req, file, cb) => {
    // Generate unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    const ext = path.extname(file.originalname)
    cb(null, `invoice-${uniqueSuffix}${ext}`)
  }
})

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']
  const allowedExtensions = ['.pdf', '.png', '.jpg', '.jpeg']
  
  const ext = path.extname(file.originalname).toLowerCase()
  
  if (allowedTypes.includes(file.mimetype) && allowedExtensions.includes(ext)) {
    cb(null, true)
  } else {
    cb(new Error('Invalid file type. Only PDF, PNG, JPG, JPEG files are allowed.'), false)
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE
  }
})

// Configure multer for CSV imports
const csvStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, csvImportsPath)
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    cb(null, `invoices-import-${uniqueSuffix}.csv`)
  }
})

const csvFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase()

  // Browsers can send CSV as text/csv or application/vnd.ms-excel
  const okMime = ['text/csv', 'application/vnd.ms-excel', 'application/csv', 'text/plain']

  if (ext === '.csv' && okMime.includes(file.mimetype)) {
    return cb(null, true)
  }

  if (ext === '.csv') {
    // Allow .csv even if mimetype is missing/odd (some clients)
    return cb(null, true)
  }

  return cb(new Error('Invalid file type. Only CSV files are allowed.'), false)
}

const csvUpload = multer({
  storage: csvStorage,
  fileFilter: csvFileFilter,
  limits: {
    fileSize: MAX_CSV_FILE_SIZE
  }
})

// Error handler for multer
const handleUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: `File too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB` })
      }
      return res.status(400).json({ error: err.message })
    } else if (err) {
      return res.status(400).json({ error: err.message })
    }
    next()
  })
}

const handleCsvUpload = (req, res, next) => {
  csvUpload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: `CSV file too large. Maximum size is ${MAX_CSV_FILE_SIZE / (1024 * 1024)}MB` })
      }
      return res.status(400).json({ error: err.message })
    } else if (err) {
      return res.status(400).json({ error: err.message })
    }
    next()
  })
}

// All routes require authentication
router.use(requireAuth)

// Superadmin has read-only access to invoices
const blockSuperadminMutations = (req, res, next) => {
  if (req.user?.role === 'superadmin') {
    return res.status(403).json({ error: 'Superadmin has read-only access to invoices' })
  }
  next()
}

// Exchange rates (all authenticated users)
router.get('/exchange-rates', getExchangeRates)

// Upload invoice (accountant, admin)
router.post('/upload', 
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  handleUpload,
  uploadInvoice
)

// Import invoices from CSV (admin)
router.post('/import-csv',
  blockSuperadminMutations,
  requireRole('admin'),
  handleCsvUpload,
  importInvoicesFromCsv
)

// Export invoices to CSV (accountant, admin)
router.get('/export-csv',
  requireRole('accountant', 'admin'),
  exportInvoicesCsv
)

// List invoices (all authenticated users)
router.get('/', getInvoices)

// Statistics endpoints (accountant, admin) - approved invoices only
router.get('/stats/suppliers', requireRole('accountant', 'admin'), getApprovedSuppliersForStats)
router.get('/stats', requireRole('accountant', 'admin'), getApprovedInvoiceStats)

// Get single invoice
router.get('/:id', getInvoice)

// Get invoice audit trail
router.get('/:id/audit', getInvoiceAuditTrail)

// Update invoice (accountant, admin)
router.patch('/:id', 
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  updateInvoice
)

// Approve invoice (accountant, admin - after all anomalies acknowledged)
router.post('/:id/approve',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  approveInvoice
)

// Reject invoice (accountant, admin)
router.post('/:id/reject',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  rejectInvoice
)

// Post invoice (accountant, admin)
router.post('/:id/post',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  postInvoice
)

// Lock invoice (admin only)
router.post('/:id/lock',
  blockSuperadminMutations,
  requireRole('admin'),
  lockInvoice
)

// Acknowledge anomaly (accountant, admin)
router.post('/:id/ack-anomaly/:anomalyId',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  acknowledgeAnomaly
)

// Retry extraction for failed invoices (accountant, admin)
router.post('/:id/retry-extraction',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  retryExtraction
)

// Confirm upload after missing-fields warning (accountant, admin)
router.post('/:id/confirm-upload',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  confirmUpload
)

// Cancel upload after missing-fields warning (accountant, admin)
router.post('/:id/cancel-upload',
  blockSuperadminMutations,
  requireRole('accountant', 'admin'),
  cancelUpload
)

// Delete invoice (admin only)
router.delete('/:id',
  blockSuperadminMutations,
  requireRole('admin'),
  deleteInvoice
)

module.exports = router
