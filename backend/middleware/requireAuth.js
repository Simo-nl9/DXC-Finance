const jwt = require('jsonwebtoken')
const User = require('../models/userModel')

const requireAuth = async (req, res, next) => {
  // verify user is authenticated
  const { authorization } = req.headers

  if (!authorization) {
    return res.status(401).json({ error: 'Authorization token required' })
  }

  const token = authorization.split(' ')[1]

  try {
    const { _id } = jwt.verify(token, process.env.SECRET)

    req.user = await User.findOne({ _id }).select('_id email name role organization isActive')
    if (!req.user) {
      return res.status(401).json({ error: 'User not found' })
    }
    
    // Check if user is active
    if (!req.user.isActive) {
      return res.status(403).json({ error: 'Account is deactivated. Contact your administrator.' })
    }
    
    next()

  } catch (error) {
    console.log(error)
    res.status(401).json({ error: 'Request is not authorized' })
  }
}

module.exports = requireAuth