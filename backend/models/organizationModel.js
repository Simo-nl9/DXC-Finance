const mongoose = require('mongoose')

const Schema = mongoose.Schema

const organizationSchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  iconPath: {
    type: String,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  website: {
    type: String,
    trim: true
  },
  address: {
    type: String,
    trim: true
  },
  phone: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, { timestamps: true })

// Index for name search
organizationSchema.index({ name: 'text' })
organizationSchema.index({ isActive: 1 })

module.exports = mongoose.model('Organization', organizationSchema)
