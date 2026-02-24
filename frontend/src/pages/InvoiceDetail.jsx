import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuthContext } from '../hooks/useAuthContext'
import api from '../services/api'
import AnomalyBadge from '../components/AnomalyBadge'
import RoleGuard from '../components/RoleGuard'
import { StatusBadge } from '../components/InvoiceCard'
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  CheckIcon,
  XMarkIcon,
  PencilIcon,
  DocumentTextIcon,
  ClockIcon,
  UserIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  CheckCircleIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline'

const statusConfig = {
  uploaded: { color: 'gray', label: 'Uploaded' },
  extraction_failed: { color: 'orange', label: 'Extraction Failed' },
  extracted: { color: 'blue', label: 'Extracted' },
  approved: { color: 'green', label: 'Approved' },
  posted: { color: 'purple', label: 'Posted' },
  locked: { color: 'gray', label: 'Locked' },
  rejected: { color: 'red', label: 'Rejected' },
}

const InvoiceDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuthContext()
  
  const [invoice, setInvoice] = useState(null)
  const [auditTrail, setAuditTrail] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [actionLoading, setActionLoading] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectModal, setShowRejectModal] = useState(false)

  const fetchInvoice = async () => {
    try {
      const data = await api.getInvoice(id)
      setInvoice(data)
      setEditForm({
        invoiceNumber: data.invoiceNumber || data.extraction?.data?.invoiceNumber || '',
        supplierName: data.supplierName || data.extraction?.data?.supplierName || '',
        invoiceDate: (data.dateIssued || data.extraction?.data?.dateIssued || '')?.toString().split('T')[0] || '',
        dueDate: (data.dueDate || data.extraction?.data?.dueDate || '')?.toString().split('T')[0] || '',
        totalAmount: data.amountTotal ?? data.extraction?.data?.amountTotal ?? '',
        currency: data.currency || data.extraction?.data?.currency || 'USD',
      })
    } catch (err) {
      setError(err.message)
    }
  }

  

  const fetchAuditTrail = async () => {
    try {
      const data = await api.getInvoiceAuditTrail(id)
      setAuditTrail(data)
    } catch (err) {
      console.error('Failed to fetch audit trail:', err)
    }
  }

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      await Promise.all([fetchInvoice(), fetchAuditTrail()])
      setLoading(false)
    }
    loadData()
  }, [id])

  const handleEditChange = (e) => {
    const { name, value } = e.target
    setEditForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const updated = await api.updateInvoice(id, {
        invoiceNumber: editForm.invoiceNumber || undefined,
        supplierName: editForm.supplierName || undefined,
        dateIssued: editForm.invoiceDate || undefined,
        dueDate: editForm.dueDate || undefined,
        amountTotal: editForm.totalAmount === '' ? undefined : parseFloat(editForm.totalAmount),
        currency: editForm.currency || undefined,
      })
      setInvoice(updated)
      setEditing(false)
      await fetchAuditTrail()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleAction = async (action, data = {}) => {
    setActionLoading(action)
    try {
      let updated
      switch (action) {
        case 'approve':
          updated = await api.approveInvoice(id)
          break
        case 'reject':
          updated = await api.rejectInvoice(id, data.reason)
          setShowRejectModal(false)
          setRejectReason('')
          break
        case 'post':
          updated = await api.postInvoice(id)
          break
        case 'lock':
          updated = await api.lockInvoice(id)
          break
        default:
          return
      }
      setInvoice(updated)
      await fetchAuditTrail()
    } catch (err) {
      setError(err.message)
    } finally {
      setActionLoading(null)
    }
  }

  const handleAcknowledgeAnomaly = async (anomalyId) => {
    try {
      const updated = await api.acknowledgeAnomaly(id, anomalyId)
      setInvoice(updated)
      await fetchAuditTrail()
    } catch (err) {
      setError(err.message)
    }
  }

  const formatCurrency = (amount) => {
    if (amount == null) return '—'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: invoice?.currency || invoice?.extraction?.data?.currency || 'USD',
    }).format(amount)
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString()
  }

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleString()
  }

  const canEdit = () => {
    return (
      ['uploaded', 'extracted', 'extraction_failed'].includes(invoice?.status) &&
      (user?.role === 'admin' || user?.role === 'accountant')
    )
  }

  const canApprove = () => {
    return invoice?.status === 'extracted' && 
           (user?.role === 'admin' || user?.role === 'accountant')
  }

  const canPost = () => {
    return invoice?.status === 'approved' && 
           (user?.role === 'admin' || user?.role === 'accountant')
  }

  const canLock = () => {
    return invoice?.status === 'posted' && user?.role === 'admin'
  }

  const hasUnacknowledgedAnomalies = () => {
    return invoice?.anomalies?.some((a) => !a.acknowledgedBy)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <ArrowPathIcon className="h-8 w-8 text-gray-400 animate-spin" />
      </div>
    )
  }

  if (error && !invoice) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400">
          {error}
        </div>
      </div>
    )
  }

  const status = statusConfig[invoice?.status] || statusConfig.uploaded

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <ArrowLeftIcon className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            {/* Organization icon */}
            {invoice?.organization ? (
              invoice.organization.iconPath ? (
                <img src={`/${invoice.organization.iconPath}`} alt={invoice.organization.name} className="h-10 w-10 rounded-full object-cover" />
              ) : (
                <div className="h-10 w-10 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                  <DocumentTextIcon className="h-6 w-6 text-gray-600 dark:text-gray-300" />
                </div>
              )
            ) : null}

            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                Invoice #{invoice?.invoiceNumber || invoice?.extraction?.data?.invoiceNumber || 'N/A'}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <StatusBadge status={invoice?.status} />
                {hasUnacknowledgedAnomalies() && (
                  <span className="badge badge-warn">Has Anomalies</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {invoice?.status === 'extraction_failed' && (user?.role === 'accountant' || user?.role === 'admin') && (
            <button
              onClick={async () => {
                setActionLoading('retry')
                setError(null)
                try {
                  const retried = await api.retryExtraction(invoice._id)
                  setInvoice(retried)
                } catch (err) {
                  setError(err.message || 'Retry extraction failed')
                } finally {
                  setActionLoading(null)
                }
              }}
              disabled={actionLoading}
              className="btn btn-primary"
            >
              {actionLoading === 'retry' ? (
                <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <ArrowPathIcon className="h-4 w-4 mr-2" />
              )}
              Retry Extraction
            </button>
          )}

          {canEdit() && !editing && (
            <button
              onClick={() => setEditing(true)}
              className="btn btn-secondary"
            >
              <PencilIcon className="h-4 w-4 mr-2" />
              Edit
            </button>
          )}
          
          {canApprove() && (
            <>
              <button
                onClick={() => setShowRejectModal(true)}
                disabled={actionLoading}
                className="btn btn-danger"
              >
                <XMarkIcon className="h-4 w-4 mr-2" />
                Reject
              </button>
              <button
                onClick={() => handleAction('approve')}
                disabled={actionLoading || hasUnacknowledgedAnomalies()}
                className="btn btn-success"
                title={hasUnacknowledgedAnomalies() ? 'Acknowledge all anomalies first' : ''}
              >
                {actionLoading === 'approve' ? (
                  <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <CheckIcon className="h-4 w-4 mr-2" />
                )}
                Approve
              </button>
            </>
          )}

          {canPost() && (
            <button
              onClick={() => handleAction('post')}
              disabled={actionLoading}
              className="btn btn-primary"
            >
              {actionLoading === 'post' ? (
                <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircleIcon className="h-4 w-4 mr-2" />
              )}
              Post
            </button>
          )}

          {canLock() && (
            <button
              onClick={() => handleAction('lock')}
              disabled={actionLoading}
              className="btn btn-secondary"
            >
              {actionLoading === 'lock' ? (
                <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <LockClosedIcon className="h-4 w-4 mr-2" />
              )}
              Lock
            </button>
          )}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400">
          {error}
          <button
            onClick={() => setError(null)}
            className="ml-2 text-red-500 hover:text-red-700"
          >
            ×
          </button>
        </div>
      )}

      {/* Extraction Failed Banner */}
      {invoice?.status === 'extraction_failed' && (
        <div className="mb-6 p-4 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg">
          <div className="flex items-center gap-2 text-orange-700 dark:text-orange-400">
            <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
            <div>
              <p className="font-medium">Extraction Failed</p>
              <p className="text-sm mt-1">{invoice.extractionError || 'Could not extract data from this invoice. You can retry extraction or edit the fields manually.'}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Invoice Details */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white">
                Invoice Details
              </h2>
              {invoice?.extraction?.confidence != null && (
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  Confidence: {Math.round(invoice.extraction.confidence * 100)}%
                </span>
              )}
            </div>

            {editing ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Invoice Number</label>
                    <input
                      type="text"
                      name="invoiceNumber"
                      value={editForm.invoiceNumber}
                      onChange={handleEditChange}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label">Supplier Name</label>
                    <input
                      type="text"
                      name="supplierName"
                      value={editForm.supplierName}
                      onChange={handleEditChange}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label">Invoice Date</label>
                    <input
                      type="date"
                      name="invoiceDate"
                      value={editForm.invoiceDate}
                      onChange={handleEditChange}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label">Due Date</label>
                    <input
                      type="date"
                      name="dueDate"
                      value={editForm.dueDate}
                      onChange={handleEditChange}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label">Total Amount</label>
                    <input
                      type="number"
                      step="0.01"
                      name="totalAmount"
                      value={editForm.totalAmount}
                      onChange={handleEditChange}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label">Currency</label>
                    <select
                      name="currency"
                      value={editForm.currency}
                      onChange={handleEditChange}
                      className="input"
                    >
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="MAD">MAD</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setEditing(false)}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="btn btn-primary"
                  >
                    {saving ? (
                      <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <CheckIcon className="h-4 w-4 mr-2" />
                    )}
                    Save Changes
                  </button>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    Invoice Number
                  </dt>
                  <dd className="text-sm font-medium text-gray-900 dark:text-white">
                    {invoice?.invoiceNumber || invoice?.extraction?.data?.invoiceNumber || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    Supplier
                  </dt>
                  <dd className="text-sm font-medium text-gray-900 dark:text-white">
                    {invoice?.supplierName || invoice?.extraction?.data?.supplierName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    Invoice Date
                  </dt>
                  <dd className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatDate(invoice?.dateIssued || invoice?.extraction?.data?.dateIssued)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    Due Date
                  </dt>
                  <dd className="text-sm font-medium text-gray-900 dark:text-white">
                    {formatDate(invoice?.dueDate || invoice?.extraction?.data?.dueDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    Total Amount
                  </dt>
                  <dd className="text-lg font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(invoice?.amountTotal ?? invoice?.extraction?.data?.amountTotal)}
                  </dd>
                  {invoice?.amountTotalUSD != null && (invoice?.currency || 'USD') !== 'USD' && (
                    <dd className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">
                      ≈ {new Intl.NumberFormat('en-US', {
                        style: 'currency',
                        currency: 'USD',
                      }).format(invoice.amountTotalUSD)}
                      {invoice.exchangeRateSource && (
                        <span className="ml-1 text-xs text-gray-400">
                          ({invoice.exchangeRateSource === 'live' ? 'live rate' : 'approx.'})
                        </span>
                      )}
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-sm text-gray-500 dark:text-gray-400">
                    Currency
                  </dt>
                  <dd className="text-sm font-medium text-gray-900 dark:text-white">
                    {invoice?.currency || invoice?.extraction?.data?.currency || 'USD'}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {/* Line Items */}
          {invoice?.extraction?.lineItems?.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Line Items
              </h2>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead>
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Description
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Qty
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Unit Price
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {invoice.extraction.lineItems.map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">
                          {item.description || '—'}
                        </td>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">
                          {item.quantity || '—'}
                        </td>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">
                          {formatCurrency(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2 text-sm text-gray-900 dark:text-white text-right">
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Anomalies */}
          {invoice?.anomalies?.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <ExclamationTriangleIcon className="h-5 w-5 text-yellow-500" />
                Anomalies ({invoice.anomalies.filter((a) => !a.acknowledgedBy).length} unacknowledged)
              </h2>
              <div className="space-y-3">
                {invoice.anomalies.map((anomaly) => (
                  <div
                    key={anomaly._id}
                    className={`flex items-start justify-between p-3 rounded-lg ${
                      anomaly.acknowledgedBy
                        ? 'bg-gray-50 dark:bg-gray-700/50'
                        : 'bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <AnomalyBadge anomaly={anomaly} />
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {anomaly.type}
                        </p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          {anomaly.message}
                        </p>
                        {anomaly.acknowledgedBy && (
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                            Acknowledged by {anomaly.acknowledgedBy.name || anomaly.acknowledgedBy.email} on{' '}
                            {formatDateTime(anomaly.acknowledgedAt)}
                          </p>
                        )}
                      </div>
                    </div>
                    {!anomaly.acknowledgedBy && (
                      <RoleGuard allowedRoles={['admin', 'accountant']}>
                        <button
                          onClick={() => handleAcknowledgeAnomaly(anomaly._id)}
                          className="btn btn-secondary text-xs px-2 py-1"
                        >
                          Acknowledge
                        </button>
                      </RoleGuard>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Original File */}
          {invoice?.filePath && (
            <div className="card">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Original Document
              </h2>
              <a
                href={`${import.meta.env.VITE_API_URL || 'http://localhost:4000'}/${invoice.filePath}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-primary-600 hover:text-primary-500"
              >
                <DocumentTextIcon className="h-5 w-5" />
                View Original File
              </a>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Status Info */}
          <div className="card">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-4">
              Status Information
            </h3>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-gray-500 dark:text-gray-400">Created</dt>
                <dd className="text-gray-900 dark:text-white">
                  {formatDateTime(invoice?.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500 dark:text-gray-400">Last Updated</dt>
                <dd className="text-gray-900 dark:text-white">
                  {formatDateTime(invoice?.updatedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500 dark:text-gray-400">Uploaded By</dt>
                <dd className="text-gray-900 dark:text-white">
                  {invoice?.createdBy?.name || invoice?.createdBy?.email || '—'}
                </dd>
              </div>
              {invoice?.approvals?.approvedBy && (
                <div>
                  <dt className="text-gray-500 dark:text-gray-400">Approved</dt>
                  <dd className="text-gray-900 dark:text-white">
                    {invoice.approvals.approvedBy?.name || invoice.approvals.approvedBy?.email || '—'}
                    {invoice.approvals.approvedAt ? ` on ${formatDateTime(invoice.approvals.approvedAt)}` : ''}
                  </dd>
                </div>
              )}
              {invoice?.rejectionNote && (
                <div>
                  <dt className="text-gray-500 dark:text-gray-400">
                    Rejection Reason
                  </dt>
                  <dd className="text-red-600 dark:text-red-400">
                    {invoice.rejectionNote}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Audit Trail */}
          <div className="card">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-4">
              Audit Trail
            </h3>
            {auditTrail.length > 0 ? (
              <div className="space-y-3">
                {auditTrail.slice(0, 10).map((entry) => (
                  <div
                    key={entry._id}
                    className="flex items-start gap-2 text-sm"
                  >
                    <div className="flex-shrink-0 mt-0.5">
                      {entry.action === 'create' && (
                        <DocumentTextIcon className="h-4 w-4 text-green-500" />
                      )}
                      {entry.action === 'update' && (
                        <PencilIcon className="h-4 w-4 text-blue-500" />
                      )}
                      {entry.action === 'approve' && (
                        <CheckCircleIcon className="h-4 w-4 text-green-500" />
                      )}
                      {entry.action === 'reject' && (
                        <XCircleIcon className="h-4 w-4 text-red-500" />
                      )}
                      {entry.action === 'post' && (
                        <CheckIcon className="h-4 w-4 text-purple-500" />
                      )}
                      {entry.action === 'lock' && (
                        <LockClosedIcon className="h-4 w-4 text-gray-500" />
                      )}
                      {entry.action === 'ack-anomaly' && (
                        <ExclamationTriangleIcon className="h-4 w-4 text-yellow-500" />
                      )}
                      {entry.action === 'status-change' && (
                        <ArrowPathIcon className="h-4 w-4 text-blue-500" />
                      )}
                      {!['create', 'update', 'approve', 'reject', 'post', 'lock', 'ack-anomaly', 'status-change'].includes(entry.action) && (
                        <ClockIcon className="h-4 w-4 text-gray-400" />
                      )}
                    </div>
                    <div>
                      <p className="text-gray-900 dark:text-white">
                        <span className="font-medium capitalize">
                          {entry.action.replace('_', ' ')}
                        </span>
                        {entry.actor && (
                          <span className="text-gray-500 dark:text-gray-400">
                            {' '}by{' '}
                            {(user?.role === 'admin' || user?.role === 'superadmin') ? (
                              <Link
                                to={`/users/${entry.actor._id}/activity`}
                                className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 hover:underline"
                              >
                                {entry.actor.name || entry.actor.email}
                              </Link>
                            ) : (
                              <span>{entry.actor.name || entry.actor.email}</span>
                            )}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {formatDateTime(entry.timestamp)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No audit entries yet
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Reject Invoice
            </h3>
            <div className="mb-4">
              <label className="label">Reason for rejection</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="input"
                rows={3}
                placeholder="Enter reason..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowRejectModal(false)
                  setRejectReason('')
                }}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={() => handleAction('reject', { reason: rejectReason })}
                disabled={!rejectReason.trim() || actionLoading}
                className="btn btn-danger"
              >
                {actionLoading === 'reject' ? (
                  <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <XMarkIcon className="h-4 w-4 mr-2" />
                )}
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default InvoiceDetail
