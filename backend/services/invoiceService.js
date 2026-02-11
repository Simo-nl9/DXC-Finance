const Invoice = require('../models/invoiceModel')
const axios = require('axios')
const path = require('path')

const PY_AI_BASE_URL = process.env.PY_AI_BASE_URL || 'http://localhost:8000'
const CONFIDENCE_THRESHOLD = parseFloat(process.env.CONFIDENCE_THRESHOLD) || 0.7
const AMOUNT_HISTORY_COUNT = parseInt(process.env.AMOUNT_HISTORY_COUNT) || 10
const AI_EXTRACT_TIMEOUT_MS = parseInt(process.env.AI_EXTRACT_TIMEOUT_MS) || 900000
const AI_LEARN_TIMEOUT_MS = parseInt(process.env.AI_LEARN_TIMEOUT_MS) || 120000

const AI_LEARN_ON_EDIT = (process.env.AI_LEARN_ON_EDIT || 'true').toLowerCase() === 'true'

const toYMD = (value) => {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

const resolveInvoiceFilePath = (invoiceFilePath) => {
  if (!invoiceFilePath) return null
  if (path.isAbsolute(invoiceFilePath)) return invoiceFilePath
  return path.resolve(__dirname, '..', invoiceFilePath)
}

/**
 * Call AI service to extract invoice data from file
 */
const extractInvoiceData = async (filePath) => {
  try {
    // Use JSON endpoint which accepts { file_path } in the request body
    // Timeout must be long enough to cover AI service retries (OLLAMA_RETRIES * OLLAMA_TIMEOUT + backoff)
    const response = await axios.post(`${PY_AI_BASE_URL}/ocr-extract-json`, {
      file_path: filePath
    }, {
      timeout: AI_EXTRACT_TIMEOUT_MS
    })
    return response.data
  } catch (error) {
    console.error('AI extraction error:', error.message)
    // Return fallback with error flag so controller can set proper status
    return {
      data: {},
      confidence: 0,
      method: 'error',
      raw: null,
      error: error.message
    }
  }
}

/**
 * Feedback loop: store corrected invoice header fields as a learnable example.
 * This should never throw in a way that blocks user workflows.
 */
const learnExample = async ({ filePath, data, meta }) => {
  if (!AI_LEARN_ON_EDIT) {
    return { ok: true, stored: false, reason: 'AI_LEARN_ON_EDIT disabled' }
  }

  const absPath = resolveInvoiceFilePath(filePath)
  if (!absPath) {
    return { ok: true, stored: false, reason: 'No filePath' }
  }

  const payload = {
    file_path: absPath,
    data: {
      supplierName: data?.supplierName ?? null,
      invoiceNumber: data?.invoiceNumber ?? null,
      dateIssued: toYMD(data?.dateIssued),
      dueDate: toYMD(data?.dueDate),
      currency: data?.currency ?? null,
      amountTotal: data?.amountTotal ?? null,
      contactInfo: data?.contactInfo ?? null
    },
    meta: meta || null
  }

  if (!payload.data.supplierName || payload.data.amountTotal == null || !payload.data.dateIssued) {
    return { ok: true, stored: false, reason: 'Missing required fields for learning' }
  }

  const response = await axios.post(`${PY_AI_BASE_URL}/learn-example`, payload, {
    timeout: AI_LEARN_TIMEOUT_MS
  })

  return response.data
}

/**
 * Check for duplicate invoice (within same organization)
 */
const checkDuplicates = async (supplierName, invoiceNumber, dateIssued, excludeId = null, organizationId = null) => {
  if (!supplierName || !invoiceNumber || !dateIssued) {
    return null
  }

  const query = {
    supplierName: { $regex: new RegExp(`^${escapeRegex(supplierName)}$`, 'i') },
    invoiceNumber: invoiceNumber,
    dateIssued: new Date(dateIssued)
  }

  if (excludeId) {
    query._id = { $ne: excludeId }
  }

  // Filter by organization - duplicates only count within the same org
  if (organizationId) {
    query.organization = organizationId
  }

  const existing = await Invoice.findOne(query)
  
  if (existing) {
    return {
      type: 'duplicate',
      severity: 'block',
      message: `Duplicate invoice found: Invoice #${invoiceNumber} from ${supplierName} dated ${new Date(dateIssued).toLocaleDateString()}`,
      details: {
        existingInvoiceId: existing._id,
        existingStatus: existing.status
      }
    }
  }
  return null
}

/**
 * Check for period issues (future date or too old)
 */
const checkPeriodIssues = (dateIssued) => {
  if (!dateIssued) return null

  const now = new Date()
  const issueDate = new Date(dateIssued)
  const twelveMonthsAgo = new Date()
  twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12)

  if (issueDate > now) {
    return {
      type: 'period',
      severity: 'warn',
      message: `Invoice date is in the future: ${issueDate.toLocaleDateString()}`,
      details: { dateIssued: issueDate, currentDate: now }
    }
  }

  if (issueDate < twelveMonthsAgo) {
    return {
      type: 'period',
      severity: 'warn',
      message: `Invoice is older than 12 months: ${issueDate.toLocaleDateString()}`,
      details: { dateIssued: issueDate, threshold: twelveMonthsAgo }
    }
  }

  return null
}

/**
 * Check for unusual amounts based on supplier history (within same organization)
 */
const checkAmountAnomaly = async (supplierName, amountTotal, excludeId = null, organizationId = null) => {
  if (!supplierName || amountTotal == null) return null

  // Get historical invoices for this supplier within the same organization
  const query = {
    supplierName: { $regex: new RegExp(`^${escapeRegex(supplierName)}$`, 'i') },
    status: { $in: ['extracted', 'approved', 'posted', 'locked'] }
  }
  
  if (excludeId) {
    query._id = { $ne: excludeId }
  }

  // Filter by organization
  if (organizationId) {
    query.organization = organizationId
  }

  const history = await Invoice.find(query)
    .select('amountTotal')
    .sort({ createdAt: -1 })
    .limit(AMOUNT_HISTORY_COUNT)

  if (history.length < 3) {
    // Not enough history to detect anomalies
    return null
  }

  const amounts = history.map(inv => inv.amountTotal)
  const median = calculateMedian(amounts)
  const mad = calculateMAD(amounts, median)

  // Check if amount is unusual
  const deviation = Math.abs(amountTotal - median)
  const isUnusual = (mad > 0 && deviation > 3 * mad) || (median > 0 && amountTotal > 3 * median)

  if (isUnusual) {
    return {
      type: 'amount',
      severity: 'warn',
      message: `Amount ${amountTotal} is unusual compared to supplier history (median: ${median.toFixed(2)})`,
      details: {
        amount: amountTotal,
        median,
        mad,
        historicalCount: history.length,
        deviation: deviation.toFixed(2)
      }
    }
  }

  return null
}

/**
 * Check for low confidence extraction
 */
const checkConfidenceAnomaly = (confidence) => {
  if (confidence != null && confidence < CONFIDENCE_THRESHOLD) {
    return {
      type: 'confidence',
      severity: 'warn',
      message: `Low extraction confidence (${(confidence * 100).toFixed(0)}%). Manual review recommended.`,
      details: { confidence, threshold: CONFIDENCE_THRESHOLD }
    }
  }
  return null
}

/**
 * Run all anomaly checks
 */
const runAnomalyChecks = async (invoiceData, excludeId = null, organizationId = null) => {
  const anomalies = []

  const duplicateAnomaly = await checkDuplicates(
    invoiceData.supplierName,
    invoiceData.invoiceNumber,
    invoiceData.dateIssued,
    excludeId,
    organizationId
  )
  if (duplicateAnomaly) anomalies.push(duplicateAnomaly)

  const periodAnomaly = checkPeriodIssues(invoiceData.dateIssued)
  if (periodAnomaly) anomalies.push(periodAnomaly)

  const amountAnomaly = await checkAmountAnomaly(
    invoiceData.supplierName,
    invoiceData.amountTotal,
    excludeId,
    organizationId
  )
  if (amountAnomaly) anomalies.push(amountAnomaly)

  const confidenceAnomaly = checkConfidenceAnomaly(invoiceData.confidence)
  if (confidenceAnomaly) anomalies.push(confidenceAnomaly)

  return anomalies
}

/**
 * Check if invoice can be approved by given role
 * Note: Accountants can now acknowledge anomalies and approve invoices
 */
const canApproveWithRole = (invoice, userRole) => {
  // Must be in extracted status
  if (invoice.status !== 'extracted') {
    return { allowed: false, reason: 'Invoice must be in extracted status to approve' }
  }

  // Check required fields
  if (!invoice.supplierName || invoice.amountTotal == null || !invoice.dateIssued) {
    return { allowed: false, reason: 'Missing required fields: supplierName, amountTotal, dateIssued' }
  }

  // Check for blocking anomalies
  const blockingAnomalies = invoice.anomalies.filter(a => 
    a.severity === 'block' && !a.acknowledgedBy
  )
  
  if (blockingAnomalies.length > 0) {
    return { 
      allowed: false, 
      reason: 'Blocking anomalies must be acknowledged before approval',
      blockingAnomalies
    }
  }

  // Check for any unacknowledged anomalies (warn level)
  const unackedAnomalies = invoice.anomalies.filter(a => !a.acknowledgedBy)
  
  if (unackedAnomalies.length > 0) {
    return { 
      allowed: false, 
      reason: 'All anomalies must be acknowledged before approval',
      unackedAnomalies
    }
  }

  return { allowed: true }
}

// Helper functions
function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function calculateMedian(arr) {
  const sorted = [...arr].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 !== 0 
    ? sorted[mid] 
    : (sorted[mid - 1] + sorted[mid]) / 2
}

function calculateMAD(arr, median) {
  const deviations = arr.map(x => Math.abs(x - median))
  return calculateMedian(deviations)
}

module.exports = {
  extractInvoiceData,
  learnExample,
  checkDuplicates,
  checkPeriodIssues,
  checkAmountAnomaly,
  checkConfidenceAnomaly,
  runAnomalyChecks,
  canApproveWithRole,
  CONFIDENCE_THRESHOLD
}
