import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuthContext } from '../hooks/useAuthContext'
import api from '../services/api'
import AnomalyBadge from '../components/AnomalyBadge'
import RoleGuard from '../components/RoleGuard'
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  CheckIcon,
  XMarkIcon,
  PencilIcon,
  DocumentTextIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  CheckCircleIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline'

// Reuse status config and badge from Home (or redefine)
const statusConfig = {
  uploaded:          { bg: 'rgba(107,114,128,.1)',  text: '#6b7280', border: 'rgba(107,114,128,.25)', label: 'Uploaded' },
  extraction_failed: { bg: 'rgba(234,88,12,.1)',    text: '#ea580c', border: 'rgba(234,88,12,.25)',   label: 'Extraction Failed' },
  extracted:         { bg: 'rgba(115,150,223,.12)', text: '#4a6bb5', border: 'rgba(115,150,223,.3)',  label: 'Extracted' },
  approved:          { bg: 'rgba(22,163,74,.1)',    text: '#16a34a', border: 'rgba(22,163,74,.25)',   label: 'Approved' },
  posted:            { bg: 'rgba(124,58,237,.1)',   text: '#7c3aed', border: 'rgba(124,58,237,.25)',  label: 'Posted' },
  locked:            { bg: 'rgba(107,114,128,.08)', text: '#9ca3af', border: 'rgba(107,114,128,.2)',  label: 'Locked' },
  rejected:          { bg: 'rgba(220,38,38,.1)',    text: '#dc2626', border: 'rgba(220,38,38,.25)',   label: 'Rejected' },
}

const StatusBadge = ({ status }) => {
  const cfg = statusConfig[status] || statusConfig.uploaded
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      background: cfg.bg, color: cfg.text, border: `1px solid ${cfg.border}`,
      letterSpacing: '0.03em', whiteSpace: 'nowrap',
    }}>
      {cfg.label}
    </span>
  )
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

  const handleRetryExtraction = async () => {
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

  // ----- Styles (matching Home.jsx) -----
  const cardStyle = {
    background: 'rgba(252,249,245,0.82)',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
    border: '1px solid rgba(255,255,255,0.75)',
    borderRadius: 20,
    boxShadow: '0 2px 4px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06), 0 24px 64px rgba(0,0,0,.07)',
  }

  const inputStyle = {
    width: '100%', padding: '10px 13px', borderRadius: 10, fontSize: 13,
    border: '1.5px solid rgba(0,0,0,.1)', background: 'rgba(255,255,255,.7)',
    color: '#1a1f36', outline: 'none', boxSizing: 'border-box',
    fontFamily: "'Inter', sans-serif",
  }

  const labelStyle = {
    display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280',
    textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 5,
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#f5f0eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <ArrowPathIcon className="spin" style={{ width: 26, height: 26, color: '#9ca3af' }} />
      </div>
    )
  }

  if (error && !invoice) {
    return (
      <div style={{ minHeight: '100vh', background: '#f5f0eb', padding: '36px 24px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', ...cardStyle, padding: 20, color: '#dc2626' }}>
          {error}
        </div>
      </div>
    )
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800&family=Inter:wght@400;500&display=swap');
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
        .btn-primary {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 10px 20px; border-radius: 10px; border: none; cursor: pointer;
          font-family: 'Barlow', sans-serif; font-weight: 700; font-size: 13px;
          text-transform: uppercase; letter-spacing: .04em;
          background: linear-gradient(135deg, #7396DF, #e8826a); color: #fff;
          box-shadow: 0 4px 14px rgba(115,150,223,.3);
          transition: all .2s; text-decoration: none;
        }
        .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 8px 20px rgba(115,150,223,.4); }
        .btn-primary:disabled { opacity: 0.5; transform: none; cursor: not-allowed; }
        .btn-secondary {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 9px 18px; border-radius: 10px; cursor: pointer;
          font-family: 'Inter', sans-serif; font-weight: 500; font-size: 13px;
          background: rgba(255,255,255,.7); border: 1.5px solid rgba(0,0,0,.1); color: #6b7280;
          transition: all .15s;
        }
        .btn-secondary:hover { background: rgba(255,255,255,.95); border-color: rgba(0,0,0,.18); color: #374151; }
        .btn-danger {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 9px 18px; border-radius: 10px; cursor: pointer;
          font-family: 'Inter', sans-serif; font-weight: 500; font-size: 13px;
          background: rgba(220,38,38,.1); border: 1.5px solid rgba(220,38,38,.3); color: #dc2626;
          transition: all .15s;
        }
        .btn-danger:hover { background: rgba(220,38,38,.2); border-color: rgba(220,38,38,.5); }
        .btn-success {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 9px 18px; border-radius: 10px; cursor: pointer;
          font-family: 'Inter', sans-serif; font-weight: 500; font-size: 13px;
          background: rgba(22,163,74,.1); border: 1.5px solid rgba(22,163,74,.3); color: #16a34a;
          transition: all .15s;
        }
        .btn-success:hover { background: rgba(22,163,74,.2); border-color: rgba(22,163,74,.5); }
      `}</style>

      <div style={{
        minHeight: '100vh',
        background: '#f5f0eb',
        position: 'relative',
        overflowX: 'hidden',
        padding: '36px 24px 60px',
        fontFamily: "'Inter', sans-serif",
      }}>
        {/* Blobs (same as Home) */}
        <div style={{ position: 'absolute', width: '560px', height: '360px', background: 'radial-gradient(ellipse, rgba(248,135,90,.45) 0%, rgba(248,180,130,.25) 50%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, top: '-80px', left: '-100px' }} />
        <div style={{ position: 'absolute', width: '420px', height: '270px', background: 'radial-gradient(ellipse, rgba(230,100,100,.28) 0%, rgba(240,140,120,.15) 50%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, top: '-50px', left: '180px' }} />
        <div style={{ position: 'absolute', width: '500px', height: '320px', background: 'radial-gradient(ellipse, rgba(115,150,223,.38) 0%, rgba(160,190,240,.2) 50%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, top: '-90px', right: '-80px' }} />
        <div style={{ position: 'absolute', width: '380px', height: '320px', background: 'radial-gradient(ellipse, rgba(248,135,90,.32) 0%, rgba(248,180,130,.15) 55%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, bottom: '-100px', left: '-50px' }} />
        <div style={{ position: 'absolute', width: '340px', height: '260px', background: 'radial-gradient(ellipse, rgba(115,150,223,.28) 0%, rgba(160,190,240,.15) 55%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, bottom: '-60px', right: '-40px' }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 1080, margin: '0 auto' }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 26, flexWrap: 'wrap', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                onClick={() => navigate('/')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: 4, borderRadius: 8 }}
                onMouseEnter={e => e.currentTarget.style.color = '#374151'}
                onMouseLeave={e => e.currentTarget.style.color = '#6b7280'}
              >
                <ArrowLeftIcon style={{ width: 20, height: 20 }} />
              </button>
              <div>
                <h1 style={{ margin: 0, fontFamily: "'Barlow', sans-serif", fontWeight: 800, fontSize: 28, letterSpacing: '-0.01em', color: '#1a1f36' }}>
                  Invoice #{invoice?.invoiceNumber || invoice?.extraction?.data?.invoiceNumber || 'N/A'}
                </h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                  <StatusBadge status={invoice?.status} />
                  {hasUnacknowledgedAnomalies() && (
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#ea580c', background: 'rgba(234,88,12,.1)', padding: '3px 8px', borderRadius: 20 }}>
                      Has Anomalies
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {invoice?.status === 'extraction_failed' && (user?.role === 'accountant' || user?.role === 'admin') && (
                <button onClick={handleRetryExtraction} disabled={actionLoading === 'retry'} className="btn-primary">
                  {actionLoading === 'retry' ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <ArrowPathIcon style={{ width: 14, height: 14 }} />}
                  Retry Extraction
                </button>
              )}
              {canEdit() && !editing && (
                <button onClick={() => setEditing(true)} className="btn-secondary">
                  <PencilIcon style={{ width: 14, height: 14 }} />
                  Edit
                </button>
              )}
              {canApprove() && (
                <>
                  <button onClick={() => setShowRejectModal(true)} disabled={actionLoading === 'reject'} className="btn-danger">
                    <XMarkIcon style={{ width: 14, height: 14 }} />
                    Reject
                  </button>
                  <button
                    onClick={() => handleAction('approve')}
                    disabled={actionLoading === 'approve' || hasUnacknowledgedAnomalies()}
                    className="btn-success"
                    title={hasUnacknowledgedAnomalies() ? 'Acknowledge all anomalies first' : ''}
                  >
                    {actionLoading === 'approve' ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <CheckIcon style={{ width: 14, height: 14 }} />}
                    Approve
                  </button>
                </>
              )}
              {canPost() && (
                <button onClick={() => handleAction('post')} disabled={actionLoading === 'post'} className="btn-primary">
                  {actionLoading === 'post' ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <CheckCircleIcon style={{ width: 14, height: 14 }} />}
                  Post
                </button>
              )}
              {canLock() && (
                <button onClick={() => handleAction('lock')} disabled={actionLoading === 'lock'} className="btn-secondary">
                  {actionLoading === 'lock' ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <LockClosedIcon style={{ width: 14, height: 14 }} />}
                  Lock
                </button>
              )}
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.2)', color: '#dc2626', fontSize: 13 }}>
              {error}
              <button onClick={() => setError(null)} style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626' }}>×</button>
            </div>
          )}

          {/* Extraction failed banner */}
          {invoice?.status === 'extraction_failed' && (
            <div style={{ marginBottom: 16, padding: '14px 18px', borderRadius: 16, background: 'rgba(234,88,12,.08)', border: '1px solid rgba(234,88,12,.2)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <ExclamationTriangleIcon style={{ width: 20, height: 20, color: '#ea580c', flexShrink: 0 }} />
              <div>
                <p style={{ fontWeight: 600, color: '#ea580c', marginBottom: 4 }}>Extraction Failed</p>
                <p style={{ fontSize: 13, color: '#6b7280' }}>{invoice.extractionError || 'Could not extract data from this invoice. You can retry extraction or edit the fields manually.'}</p>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
            {/* Main Content */}
            <div style={{ gridColumn: 'span 2' }}>
              <div style={{ ...cardStyle, padding: '24px', marginBottom: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                  <h2 style={{ margin: 0, fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 18, color: '#1a1f36' }}>Invoice Details</h2>
                  {invoice?.extraction?.confidence != null && (
                    <span style={{ fontSize: 12, color: '#6b7280' }}>Confidence: {Math.round(invoice.extraction.confidence * 100)}%</span>
                  )}
                </div>

                {editing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                      <div><label style={labelStyle}>Invoice Number</label><input type="text" name="invoiceNumber" value={editForm.invoiceNumber} onChange={handleEditChange} style={inputStyle} /></div>
                      <div><label style={labelStyle}>Supplier Name</label><input type="text" name="supplierName" value={editForm.supplierName} onChange={handleEditChange} style={inputStyle} /></div>
                      <div><label style={labelStyle}>Invoice Date</label><input type="date" name="invoiceDate" value={editForm.invoiceDate} onChange={handleEditChange} style={inputStyle} /></div>
                      <div><label style={labelStyle}>Due Date</label><input type="date" name="dueDate" value={editForm.dueDate} onChange={handleEditChange} style={inputStyle} /></div>
                      <div><label style={labelStyle}>Total Amount</label><input type="number" step="0.01" name="totalAmount" value={editForm.totalAmount} onChange={handleEditChange} style={inputStyle} /></div>
                      <div><label style={labelStyle}>Currency</label><select name="currency" value={editForm.currency} onChange={handleEditChange} style={inputStyle}><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="MAD">MAD</option></select></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                      <button onClick={() => setEditing(false)} className="btn-secondary">Cancel</button>
                      <button onClick={handleSave} disabled={saving} className="btn-primary">{saving ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <CheckIcon style={{ width: 14, height: 14 }} />}Save Changes</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px 24px' }}>
                    <div><dt style={labelStyle}>Invoice Number</dt><dd style={{ fontSize: 14, color: '#1a1f36' }}>{invoice?.invoiceNumber || invoice?.extraction?.data?.invoiceNumber || '—'}</dd></div>
                    <div><dt style={labelStyle}>Supplier</dt><dd style={{ fontSize: 14, color: '#1a1f36' }}>{invoice?.supplierName || invoice?.extraction?.data?.supplierName || '—'}</dd></div>
                    <div><dt style={labelStyle}>Invoice Date</dt><dd style={{ fontSize: 14, color: '#1a1f36' }}>{formatDate(invoice?.dateIssued || invoice?.extraction?.data?.dateIssued)}</dd></div>
                    <div><dt style={labelStyle}>Due Date</dt><dd style={{ fontSize: 14, color: '#1a1f36' }}>{formatDate(invoice?.dueDate || invoice?.extraction?.data?.dueDate)}</dd></div>
                    <div><dt style={labelStyle}>Total Amount</dt><dd style={{ fontSize: 18, fontWeight: 700, color: '#1a1f36' }}>{formatCurrency(invoice?.amountTotal ?? invoice?.extraction?.data?.amountTotal)}</dd></div>
                    <div><dt style={labelStyle}>Currency</dt><dd style={{ fontSize: 14, color: '#1a1f36' }}>{invoice?.currency || invoice?.extraction?.data?.currency || 'USD'}</dd></div>
                  </div>
                )}
              </div>

              {/* Line Items */}
              {invoice?.extraction?.lineItems?.length > 0 && (
                <div style={{ ...cardStyle, padding: '24px', marginBottom: 24 }}>
                  <h2 style={{ margin: '0 0 20px', fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 18, color: '#1a1f36' }}>Line Items</h2>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={{ textAlign: 'left', padding: '8px 8px 12px 0', fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Description</th>
                          <th style={{ textAlign: 'right', padding: '8px 0 12px', fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Qty</th>
                          <th style={{ textAlign: 'right', padding: '8px 0 12px', fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Unit Price</th>
                          <th style={{ textAlign: 'right', padding: '8px 0 12px', fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoice.extraction.lineItems.map((item, idx) => (
                          <tr key={idx} style={{ borderTop: '1px solid rgba(0,0,0,.05)' }}>
                            <td style={{ padding: '10px 8px 10px 0', fontSize: 13, color: '#1a1f36' }}>{item.description || '—'}</td>
                            <td style={{ padding: '10px 0', fontSize: 13, color: '#1a1f36', textAlign: 'right' }}>{item.quantity || '—'}</td>
                            <td style={{ padding: '10px 0', fontSize: 13, color: '#1a1f36', textAlign: 'right' }}>{formatCurrency(item.unitPrice)}</td>
                            <td style={{ padding: '10px 0', fontSize: 13, color: '#1a1f36', textAlign: 'right' }}>{formatCurrency(item.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Anomalies */}
              {invoice?.anomalies?.length > 0 && (
                <div style={{ ...cardStyle, padding: '24px', marginBottom: 24 }}>
                  <h2 style={{ margin: '0 0 16px', fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 18, color: '#1a1f36', display: 'flex', gap: 8, alignItems: 'center' }}>
                    <ExclamationTriangleIcon style={{ width: 18, height: 18, color: '#ea580c' }} />
                    Anomalies ({invoice.anomalies.filter(a => !a.acknowledgedBy).length} unacknowledged)
                  </h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {invoice.anomalies.map((anomaly) => (
                      <div key={anomaly._id} style={{ padding: '12px 14px', borderRadius: 12, background: anomaly.acknowledgedBy ? 'rgba(0,0,0,.02)' : 'rgba(234,88,12,.05)', border: `1px solid ${anomaly.acknowledgedBy ? 'rgba(0,0,0,.05)' : 'rgba(234,88,12,.2)'}` }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                          <div>
                            <AnomalyBadge anomaly={anomaly} />
                            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#6b7280' }}>{anomaly.message}</p>
                            {anomaly.acknowledgedBy && (
                              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>Acknowledged by {anomaly.acknowledgedBy.name || anomaly.acknowledgedBy.email} on {formatDateTime(anomaly.acknowledgedAt)}</p>
                            )}
                          </div>
                          {!anomaly.acknowledgedBy && (
                            <RoleGuard allowedRoles={['admin', 'accountant']}>
                              <button onClick={() => handleAcknowledgeAnomaly(anomaly._id)} className="btn-secondary" style={{ fontSize: 12, padding: '4px 12px' }}>Acknowledge</button>
                            </RoleGuard>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Original File */}
              {invoice?.filePath && (
                <div style={{ ...cardStyle, padding: '24px' }}>
                  <h2 style={{ margin: '0 0 12px', fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 18, color: '#1a1f36' }}>Original Document</h2>
                  <a href={`${import.meta.env.VITE_API_URL || 'http://localhost:4000'}/${invoice.filePath}`} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#7396DF', textDecoration: 'none', fontWeight: 500 }}>
                    <DocumentTextIcon style={{ width: 18, height: 18 }} />
                    View Original File
                  </a>
                </div>
              )}
            </div>

            {/* Sidebar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <div style={cardStyle}>
                <div style={{ padding: '24px' }}>
                  <h3 style={{ margin: '0 0 16px', fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 16, color: '#1a1f36' }}>Status Information</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
                    <div><span style={{ color: '#6b7280' }}>Created:</span> <span style={{ color: '#1a1f36' }}>{formatDateTime(invoice?.createdAt)}</span></div>
                    <div><span style={{ color: '#6b7280' }}>Last Updated:</span> <span style={{ color: '#1a1f36' }}>{formatDateTime(invoice?.updatedAt)}</span></div>
                    <div><span style={{ color: '#6b7280' }}>Uploaded By:</span> <span style={{ color: '#1a1f36' }}>{invoice?.createdBy?.name || invoice?.createdBy?.email || '—'}</span></div>
                    {invoice?.approvals?.approvedBy && (
                      <div><span style={{ color: '#6b7280' }}>Approved:</span> <span style={{ color: '#1a1f36' }}>{invoice.approvals.approvedBy?.name || invoice.approvals.approvedBy?.email}{invoice.approvals.approvedAt ? ` on ${formatDateTime(invoice.approvals.approvedAt)}` : ''}</span></div>
                    )}
                    {invoice?.rejectionNote && (
                      <div><span style={{ color: '#dc2626' }}>Rejection Reason:</span> <span style={{ color: '#dc2626' }}>{invoice.rejectionNote}</span></div>
                    )}
                  </div>
                </div>
              </div>

              {/* Audit Trail */}
              <div style={cardStyle}>
                <div style={{ padding: '24px' }}>
                  <h3 style={{ margin: '0 0 16px', fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 16, color: '#1a1f36' }}>Audit Trail</h3>
                  {auditTrail.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {auditTrail.slice(0, 10).map((entry) => (
                        <div key={entry._id} style={{ display: 'flex', gap: 10, fontSize: 12 }}>
                          <div style={{ flexShrink: 0, marginTop: 2 }}>
                            {entry.action === 'create' && <DocumentTextIcon style={{ width: 14, height: 14, color: '#16a34a' }} />}
                            {entry.action === 'update' && <PencilIcon style={{ width: 14, height: 14, color: '#7396DF' }} />}
                            {entry.action === 'approve' && <CheckCircleIcon style={{ width: 14, height: 14, color: '#16a34a' }} />}
                            {entry.action === 'reject' && <XCircleIcon style={{ width: 14, height: 14, color: '#dc2626' }} />}
                            {entry.action === 'post' && <CheckIcon style={{ width: 14, height: 14, color: '#7c3aed' }} />}
                            {entry.action === 'lock' && <LockClosedIcon style={{ width: 14, height: 14, color: '#6b7280' }} />}
                            {entry.action === 'ack-anomaly' && <ExclamationTriangleIcon style={{ width: 14, height: 14, color: '#ea580c' }} />}
                            {entry.action === 'status-change' && <ArrowPathIcon style={{ width: 14, height: 14, color: '#7396DF' }} />}
                            {!['create','update','approve','reject','post','lock','ack-anomaly','status-change'].includes(entry.action) && <ClockIcon style={{ width: 14, height: 14, color: '#9ca3af' }} />}
                          </div>
                          <div>
                            <p style={{ margin: 0, color: '#1a1f36' }}><span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{entry.action.replace('_', ' ')}</span>{entry.actor && <span style={{ color: '#6b7280' }}> by {entry.actor.name || entry.actor.email}</span>}</p>
                            <p style={{ margin: '4px 0 0', fontSize: 11, color: '#9ca3af' }}>{formatDateTime(entry.timestamp)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 13, color: '#6b7280' }}>No audit entries yet</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reject Modal */}
      {showRejectModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 24 }}>
          <div style={{ background: 'rgba(252,249,245,0.98)', backdropFilter: 'blur(24px)', border: '1px solid rgba(255,255,255,0.8)', borderRadius: 20, padding: 28, width: '100%', maxWidth: 440 }}>
            <h3 style={{ margin: '0 0 16px', fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 18, color: '#1a1f36' }}>Reject Invoice</h3>
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>Reason for rejection</label>
              <textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={3} style={inputStyle} placeholder="Enter reason..." />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => { setShowRejectModal(false); setRejectReason('') }} className="btn-secondary">Cancel</button>
              <button onClick={() => handleAction('reject', { reason: rejectReason })} disabled={!rejectReason.trim() || actionLoading === 'reject'} className="btn-danger">
                {actionLoading === 'reject' ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <XMarkIcon style={{ width: 14, height: 14 }} />}
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default InvoiceDetail