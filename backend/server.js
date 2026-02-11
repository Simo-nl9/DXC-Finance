require('dotenv').config({ quiet: true });

const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

// import dependencies
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

// import routes
const authRoutes = require('./routes/auth');
const invoiceRoutes = require('./routes/invoices');
const vendorRoutes = require('./routes/vendors');
const auditRoutes = require('./routes/audit');

// initialize express app
const app = express();

// CORS configuration
const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser tools (no Origin header)
    if (!origin) return callback(null, true)

    const configured = process.env.CORS_ORIGIN
    if (configured && origin === configured) return callback(null, true)

    // Allow Vite dev servers on localhost ports 5170-5179
    if (/^http:\/\/(localhost|127\.0\.0\.1):517\d$/.test(origin)) {
      return callback(null, true)
    }

    return callback(new Error('Not allowed by CORS'))
  },
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Serve uploaded files statically (for viewing)
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads';
app.use('/uploads', express.static(path.join(process.cwd(), UPLOAD_DIR)));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/audit', auditRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' 
      ? 'Internal server error' 
      : err.message
  });
});

// connect to mongodb
mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    const PORT = process.env.PORT || 4000;
    app.listen(PORT, () => {
      console.log(`Connected to MongoDB and server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Error connecting to MongoDB:', error);
  });

