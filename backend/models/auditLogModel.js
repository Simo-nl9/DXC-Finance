const mongoose = require('mongoose')

const Schema = mongoose.Schema

// Sub-schema for tracking field changes
const changeSchema = new Schema({
  field: { type: String, required: true },
  old: { type: Schema.Types.Mixed },
  new: { type: Schema.Types.Mixed }
}, { _id: false })

// Sub-schema for snapshots
const snapshotSchema = new Schema({
  anomalies: { type: Schema.Types.Mixed },
  extraction: { type: Schema.Types.Mixed }
}, { _id: false })

const auditLogSchema = new Schema({
  entityType: {
    type: String,
    enum: ['invoice', 'user', 'vendor'],
    required: true
  },
  entityId: {
    type: Schema.Types.ObjectId,
    required: true
  },
  action: {
    type: String,
    enum: [
      'create',
      'update',
      'status-change',
      'approve',
      'post',
      'reject',
      'lock',
      'ack-anomaly',
      'login',
      'logout',
      'register'
    ],
    required: true
  },
  actor: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true
  },
  changes: {
    type: [changeSchema],
    default: []
  },
  note: {
    type: String,
    trim: true
  },
  snapshot: {
    type: snapshotSchema
  },
  // Additional metadata
  ipAddress: { type: String },
  userAgent: { type: String },
  // Organization for multi-tenant filtering
  organization: {
    type: Schema.Types.ObjectId,
    ref: 'Organization'
  }
}, { timestamps: false })

// Indexes for efficient queries
auditLogSchema.index({ entityType: 1, entityId: 1 })
auditLogSchema.index({ actor: 1 })
auditLogSchema.index({ timestamp: -1 })
auditLogSchema.index({ action: 1 })
auditLogSchema.index({ organization: 1 })

// Static method to create audit log entry
auditLogSchema.statics.log = async function(params) {
  const {
    entityType,
    entityId,
    action,
    actor,
    changes = [],
    note,
    snapshot,
    ipAddress,
    userAgent,
    organization
  } = params

  const entry = await this.create({
    entityType,
    entityId,
    action,
    actor,
    timestamp: new Date(),
    changes,
    note,
    snapshot,
    ipAddress,
    userAgent,
    organization
  })

  return entry
}

// Static method to get audit trail for an entity
auditLogSchema.statics.getTrail = async function(entityType, entityId, options = {}) {
  const { limit = 50, skip = 0 } = options
  
  return this.find({ entityType, entityId })
    .sort({ timestamp: -1 })
    .skip(skip)
    .limit(limit)
    .populate('actor', 'name email role')
}

module.exports = mongoose.model('AuditLog', auditLogSchema)
