const mongoose = require('mongoose')
const bcrypt = require('bcrypt')
const validator = require('validator')

const Schema = mongoose.Schema

const userSchema = new Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  role: {
    type: String,
    enum: ['superadmin', 'admin', 'accountant', 'viewer'],
    default: 'accountant',
    required: true
  },
  organization: {
    type: Schema.Types.ObjectId,
    ref: 'Organization',
    required: function() {
      // superadmin doesn't need an organization
      return this.role !== 'superadmin'
    }
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { timestamps: true })

// Indexes
userSchema.index({ organization: 1 })
userSchema.index({ role: 1 })

// static signup method
userSchema.statics.signup = async function(email, password, name, role = 'accountant', organizationId = null) {
  // validation
  if (!email || !password || !name) {
    throw Error('All fields must be filled')
  }
  if (!validator.isEmail(email)) {
    throw Error('Email not valid')
  }
  if (!validator.isStrongPassword(password)) {
    throw Error('Password not strong enough')
  }
  if (!['superadmin', 'admin', 'accountant', 'viewer'].includes(role)) {
    throw Error('Invalid role')
  }
  
  // superadmin doesn't require organization, all others do
  if (role !== 'superadmin' && !organizationId) {
    throw Error('Organization is required for non-superadmin users')
  }

  const exists = await this.findOne({ email })
  if (exists) {
    throw Error('Email already in use')
  }

  const salt = await bcrypt.genSalt(10)
  const hash = await bcrypt.hash(password, salt)

  const userData = { email, password: hash, name, role }
  if (organizationId) {
    userData.organization = organizationId
  }

  const user = await this.create(userData)
  return user
}

// static login method
userSchema.statics.login = async function(email, password) {
  if (!email || !password) {
    throw Error('All fields must be filled')
  }

  const user = await this.findOne({ email })
  if (!user) {
    throw Error('Incorrect email')
  }

  const match = await bcrypt.compare(password, user.password)
  if (!match) {
    throw Error('Incorrect password')
  }

  return user
}

module.exports = mongoose.model('User', userSchema)