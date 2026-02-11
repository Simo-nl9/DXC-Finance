const mongoose = require('mongoose')

const Schema = mongoose.Schema

const vendorSchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  contactInfo: {
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true }
  }
}, { timestamps: true })

// Index for name search
vendorSchema.index({ name: 'text' })

module.exports = mongoose.model('Vendor', vendorSchema)
