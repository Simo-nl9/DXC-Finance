const mongoose = require('mongoose')

const Schema = mongoose.Schema

// Sub-schema for extraction data
const extractionDataSchema = new Schema({
  supplierName: { type: String },
  invoiceNumber: { type: String },
  dateIssued: { type: Date },
  dueDate: { type: Date },
  currency: { type: String },
  amountTotal: { type: Number },
  contactInfo: { type: String }
}, { _id: false })

// Sub-schema for extraction
const extractionSchema = new Schema({
  data: { type: extractionDataSchema, default: {} },
  confidence: { type: Number, min: 0, max: 1, default: 0 },
  method: { 
    type: String, 
    enum: ['ocr+llm', 'ocr', 'rules', 'manual', 'error'],
    default: 'manual'
  },
  raw: { type: Schema.Types.Mixed }
}, { _id: false })

// Sub-schema for anomalies
const anomalySchema = new Schema({
  type: {
    type: String,
    enum: ['duplicate', 'period', 'amount', 'confidence'],
    required: true
  },
  severity: {
    type: String,
    enum: ['info', 'warn', 'block'],
    required: true
  },
  message: { type: String, required: true },
  details: { type: Schema.Types.Mixed },
  acknowledgedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  acknowledgedAt: { type: Date }
}, { _id: true })

// Sub-schema for reviewer override
const reviewerOverrideSchema = new Schema({
  by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  at: { type: Date, required: true },
  note: { type: String }
}, { _id: false })

// Sub-schema for approvals
const approvalsSchema = new Schema({
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  reviewerOverride: { type: reviewerOverrideSchema }
}, { _id: false })

// Main invoice schema
const invoiceSchema = new Schema({
  // Required invoice header fields
  supplierName: {
    type: String,
    required: true,
    trim: true
  },
  amountTotal: {
    type: Number,
    required: true
  },
  dateIssued: {
    type: Date,
    required: true
  },
  
  // Optional fields
  invoiceNumber: { type: String, trim: true },
  dueDate: { type: Date },
  currency: { type: String, default: 'MAD', trim: true },
  contactInfo: { type: String, trim: true },
  notes: { type: String, trim: true },

  // USD conversion (auto-computed on save)
  amountTotalUSD: { type: Number },
  exchangeRate: { type: Number },
  exchangeRateSource: {
    type: String,
    enum: ['live', 'fallback', 'identity', 'none', 'unknown_currency', null],
    default: null
  },
  
  // Status workflow
  status: {
    type: String,
    enum: ['uploaded', 'extraction_failed', 'extracted', 'approved', 'posted', 'locked', 'rejected'],
    default: 'uploaded',
    required: true
  },

  // Error info when extraction fails
  extractionError: {
    type: String,
    trim: true
  },
  
  // File storage
  filePath: {
    type: String,
    required: true
  },
  originalFilename: {
    type: String
  },
  
  // AI extraction results
  extraction: {
    type: extractionSchema,
    default: {}
  },
  
  // Anomalies detected
  anomalies: {
    type: [anomalySchema],
    default: []
  },
  
  // Approval tracking
  approvals: {
    type: approvalsSchema,
    default: {}
  },
  
  // Posting and locking
  postedAt: { type: Date },
  lockedAt: { type: Date },
  
  // Rejection tracking
  rejectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  rejectedAt: { type: Date },
  rejectionNote: { type: String },
  
  // Creator
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Organization (for multi-tenant support)
  organization: {
    type: Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  }
}, { timestamps: true })

// Compound index for duplicate detection (sparse to allow missing invoiceNumber)
invoiceSchema.index(
  { supplierName: 1, invoiceNumber: 1, dateIssued: 1, organization: 1 },
  { 
    unique: true,
    sparse: true,
    partialFilterExpression: { invoiceNumber: { $exists: true, $ne: null, $ne: '' } }
  }
)

// Index for organization filtering
invoiceSchema.index({ organization: 1 })

// Index for queries
invoiceSchema.index({ status: 1 })
invoiceSchema.index({ createdBy: 1 })
invoiceSchema.index({ supplierName: 1 })
invoiceSchema.index({ dateIssued: -1 })
invoiceSchema.index({ createdAt: -1 })

// Case-insensitive text index for search
invoiceSchema.index({ supplierName: 'text', invoiceNumber: 'text' })

// Virtual for checking if invoice has unacknowledged blocking anomalies
invoiceSchema.virtual('hasUnacknowledgedBlockingAnomalies').get(function() {
  return this.anomalies.some(a => 
    a.severity === 'block' && !a.acknowledgedBy
  )
})

// Virtual for checking if invoice has any unacknowledged anomalies
invoiceSchema.virtual('hasUnacknowledgedAnomalies').get(function() {
  return this.anomalies.some(a => !a.acknowledgedBy)
})

// Check if invoice can be edited
invoiceSchema.methods.canEdit = function() {
  return !['posted', 'locked'].includes(this.status)
}

// Check if invoice can be approved
invoiceSchema.methods.canApprove = function() {
  return this.status === 'extracted' && 
         this.supplierName && 
         this.amountTotal != null && 
         this.dateIssued
}

// Check if invoice can be posted
invoiceSchema.methods.canPost = function() {
  return this.status === 'approved' &&
         this.supplierName &&
         this.amountTotal != null &&
         this.dateIssued
}

module.exports = mongoose.model('Invoice', invoiceSchema)
