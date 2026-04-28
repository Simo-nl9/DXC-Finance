// frontend/src/components/InvoiceReview.jsx
import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuthContext } from '../hooks/useAuthContext'
import api from '../services/api'
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  PencilIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline'

const InvoiceReview = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuthContext()
  const [invoice, setInvoice] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  // Editable fields
  const [editData, setEditData] = useState({
    invoiceNumber: '',
    supplierName: '',
    dateIssued: '',
    dueDate: '',
    amountTotal: '',
    currency: 'USD',
  })
  const [lineItems, setLineItems] = useState([])
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => {
    const fetchInvoice = async () => {
      try {
        const data = await api.getInvoice(id)
        setInvoice(data)
        // Populate editable fields from extraction
        const extracted = data.extraction?.data || {}
        setEditData({
          invoiceNumber: data.invoiceNumber || extracted.invoiceNumber || '',
          supplierName: data.supplierName || extracted.supplierName || '',
          dateIssued: (data.dateIssued || extracted.dateIssued || '').split('T')[0],
          dueDate: (data.dueDate || extracted.dueDate || '').split('T')[0],
          amountTotal: data.amountTotal ?? extracted.amountTotal ?? '',
          currency: data.currency || extracted.currency || 'USD',
        })
        setLineItems(data.extraction?.lineItems || [])
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchInvoice()
  }, [id])

  const handleEditChange = (e) => {
    const { name, value } = e.target
    setEditData(prev => ({ ...prev, [name]: value }))
  }

  const handleLineItemChange = (index, field, value) => {
    const updated = [...lineItems]
    updated[index][field] = field === 'quantity' || field === 'unitPrice' || field === 'amount'
      ? parseFloat(value) || 0
      : value
    setLineItems(updated)
  }

  const handleConfirm = async () => {
    setSaving(true)
    try {
      // First update the invoice with edited fields
      await api.updateInvoice(id, {
        invoiceNumber: editData.invoiceNumber,
        supplierName: editData.supplierName,
        dateIssued: editData.dateIssued,
        dueDate: editData.dueDate,
        amountTotal: parseFloat(editData.amountTotal) || 0,
        currency: editData.currency,
      })
      // If line items were modified, you may need a separate endpoint
      // For now, assume we only update main fields
      // Then confirm the upload (finalizes the invoice)
      await api.confirmUpload(id)
      // Navigate to dashboard or invoice detail
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const getFilePreview = () => {
    if (!invoice?.filePath) return null
    const fileUrl = `${import.meta.env.VITE_API_URL || ''}/${invoice.filePath}`
    const ext = invoice.filePath.split('.').pop().toLowerCase()
    if (ext === 'pdf') {
      return (
        <iframe
          src={fileUrl}
          className="w-full h-full min-h-[500px] rounded-lg border-0"
          title="Invoice PDF"
        />
      )
    } else if (['jpg', 'jpeg', 'png', 'gif'].includes(ext)) {
      return (
        <img
          src={fileUrl}
          alt="Invoice"
          className="w-full h-auto rounded-lg shadow-sm"
        />
      )
    }
    return (
      <div className="text-center p-8 bg-gray-100 rounded-lg">
        <DocumentTextIcon className="w-16 h-16 mx-auto text-gray-400" />
        <p className="mt-2 text-sm text-gray-500">Preview not available</p>
        <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-primary-600 underline">
          Open original file
        </a>
      </div>
    )
  }

  // Styles (matching Home/Upload)
  const cardStyle = {
    background: 'rgba(252,249,245,0.82)',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
    border: '1px solid rgba(255,255,255,0.75)',
    borderRadius: 20,
    boxShadow: '0 2px 4px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06), 0 24px 64px rgba(0,0,0,.07)',
  }

  const labelStyle = {
    display: 'block',
    fontSize: 11,
    fontWeight: 600,
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.07em',
    marginBottom: 5,
  }

  const inputStyle = {
    width: '100%',
    padding: '10px 13px',
    borderRadius: 10,
    fontSize: 13,
    border: '1.5px solid rgba(0,0,0,.1)',
    background: 'rgba(255,255,255,.7)',
    color: '#1a1f36',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: "'Inter', sans-serif",
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#f5f0eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <ArrowPathIcon className="spin" style={{ width: 26, height: 26, color: '#9ca3af' }} />
      </div>
    )
  }

  if (error || !invoice) {
    return (
      <div style={{ minHeight: '100vh', background: '#f5f0eb', padding: '36px 24px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', ...cardStyle, padding: 20, color: '#dc2626' }}>
          {error || 'Invoice not found'}
        </div>
      </div>
    )
  }

  return (
    <>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
        .btn-primary {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 11px 22px; border-radius: 10px; font-size: 14px; font-weight: 600;
          background: linear-gradient(135deg, #7396DF, #e8826a);
          color: #fff; border: none; cursor: pointer;
          box-shadow: 0 4px 16px rgba(115,150,223,0.3);
          transition: all 0.2s;
        }
        .btn-primary:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 8px 20px rgba(115,150,223,0.4);
        }
        .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
        .btn-secondary {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 9px 18px; border-radius: 10px; font-size: 13px; font-weight: 500;
          background: rgba(255,255,255,.7); border: 1.5px solid rgba(0,0,0,.1);
          color: #6b7280; cursor: pointer;
          transition: all 0.15s;
        }
        .btn-secondary:hover { background: rgba(255,255,255,.95); border-color: rgba(0,0,0,.18); color: #374151; }
      `}</style>

      <div style={{
        minHeight: '100vh',
        background: '#f5f0eb',
        padding: '36px 24px 60px',
        position: 'relative',
        fontFamily: "'Inter', sans-serif",
      }}>
        {/* Blobs (same as other pages) */}
        <div style={{ position: 'absolute', width: '560px', height: '360px', background: 'radial-gradient(ellipse, rgba(248,135,90,.45) 0%, rgba(248,180,130,.25) 50%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, top: '-80px', left: '-100px' }} />
        <div style={{ position: 'absolute', width: '500px', height: '320px', background: 'radial-gradient(ellipse, rgba(115,150,223,.38) 0%, rgba(160,190,240,.2) 50%, transparent 80%)', borderRadius: '50%', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 0, top: '-90px', right: '-80px' }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 1400, margin: '0 auto' }}>
          {/* Header */}
          <div style={{ marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <Link
                to="/upload"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#6b7280', fontSize: 13, textDecoration: 'none', marginBottom: 8 }}
              >
                <ArrowLeftIcon style={{ width: 14, height: 14 }} />
                Back to Upload
              </Link>
              <h1 style={{ margin: 0, fontFamily: "'Barlow', sans-serif", fontWeight: 800, fontSize: 28, color: '#1a1f36' }}>
                Review & Confirm Invoice
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#6b7280' }}>
                Verify AI-extracted data, edit if needed, then confirm to add to dashboard.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setIsEditing(!isEditing)}
                className="btn-secondary"
              >
                <PencilIcon style={{ width: 14, height: 14 }} />
                {isEditing ? 'Cancel Editing' : 'Edit Fields'}
              </button>
              <button
                onClick={handleConfirm}
                disabled={saving}
                className="btn-primary"
              >
                {saving ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <CheckCircleIcon style={{ width: 14, height: 14 }} />}
                Confirm & Save
              </button>
            </div>
          </div>

          {/* Two‑column layout */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            {/* Left: Original File Preview */}
            <div style={cardStyle}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1a1f36' }}>Original Document</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#9ca3af' }}>PDF / Image as uploaded</p>
              </div>
              <div style={{ padding: 20, maxHeight: '70vh', overflowY: 'auto' }}>
                {getFilePreview()}
              </div>
            </div>

            {/* Right: Editable Extracted Data */}
            <div style={cardStyle}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1a1f36' }}>Extracted Information</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#9ca3af' }}>
                  Confidence: {Math.round((invoice.extraction?.confidence || 0) * 100)}%
                </p>
              </div>
              <div style={{ padding: 20, maxHeight: '70vh', overflowY: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 20px' }}>
                  <div>
                    <label style={labelStyle}>Invoice Number</label>
                    {isEditing ? (
                      <input
                        type="text"
                        name="invoiceNumber"
                        value={editData.invoiceNumber}
                        onChange={handleEditChange}
                        style={inputStyle}
                      />
                    ) : (
                      <p style={{ fontSize: 14, color: '#1a1f36' }}>{editData.invoiceNumber || '—'}</p>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle}>Supplier Name</label>
                    {isEditing ? (
                      <input
                        type="text"
                        name="supplierName"
                        value={editData.supplierName}
                        onChange={handleEditChange}
                        style={inputStyle}
                      />
                    ) : (
                      <p style={{ fontSize: 14, color: '#1a1f36' }}>{editData.supplierName || '—'}</p>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle}>Invoice Date</label>
                    {isEditing ? (
                      <input
                        type="date"
                        name="dateIssued"
                        value={editData.dateIssued}
                        onChange={handleEditChange}
                        style={inputStyle}
                      />
                    ) : (
                      <p style={{ fontSize: 14, color: '#1a1f36' }}>{editData.dateIssued || '—'}</p>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle}>Due Date</label>
                    {isEditing ? (
                      <input
                        type="date"
                        name="dueDate"
                        value={editData.dueDate}
                        onChange={handleEditChange}
                        style={inputStyle}
                      />
                    ) : (
                      <p style={{ fontSize: 14, color: '#1a1f36' }}>{editData.dueDate || '—'}</p>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle}>Total Amount</label>
                    {isEditing ? (
                      <input
                        type="number"
                        step="0.01"
                        name="amountTotal"
                        value={editData.amountTotal}
                        onChange={handleEditChange}
                        style={inputStyle}
                      />
                    ) : (
                      <p style={{ fontSize: 16, fontWeight: 700, color: '#1a1f36' }}>
                        {new Intl.NumberFormat('en-US', { style: 'currency', currency: editData.currency }).format(editData.amountTotal)}
                      </p>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle}>Currency</label>
                    {isEditing ? (
                      <select name="currency" value={editData.currency} onChange={handleEditChange} style={inputStyle}>
                        <option value="USD">USD</option><option value="EUR">EUR</option>
                        <option value="GBP">GBP</option><option value="MAD">MAD</option>
                      </select>
                    ) : (
                      <p style={{ fontSize: 14, color: '#1a1f36' }}>{editData.currency}</p>
                    )}
                  </div>
                </div>

                {/* Line Items */}
                {lineItems.length > 0 && (
                  <div style={{ marginTop: 24 }}>
                    <label style={labelStyle}>Line Items</label>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: 'left', padding: '8px 6px', color: '#9ca3af' }}>Description</th>
                            <th style={{ textAlign: 'right', padding: '8px 6px', color: '#9ca3af' }}>Qty</th>
                            <th style={{ textAlign: 'right', padding: '8px 6px', color: '#9ca3af' }}>Unit Price</th>
                            <th style={{ textAlign: 'right', padding: '8px 6px', color: '#9ca3af' }}>Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lineItems.map((item, idx) => (
                            <tr key={idx} style={{ borderTop: '1px solid rgba(0,0,0,0.05)' }}>
                              <td style={{ padding: '8px 6px' }}>
                                {isEditing ? (
                                  <input
                                    value={item.description || ''}
                                    onChange={(e) => handleLineItemChange(idx, 'description', e.target.value)}
                                    style={{ ...inputStyle, padding: '6px 8px', fontSize: 12 }}
                                  />
                                ) : (
                                  item.description || '—'
                                )}
                              </td>
                              <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                                {isEditing ? (
                                  <input
                                    type="number"
                                    value={item.quantity || 0}
                                    onChange={(e) => handleLineItemChange(idx, 'quantity', e.target.value)}
                                    style={{ ...inputStyle, padding: '6px 8px', fontSize: 12, width: 80 }}
                                  />
                                ) : (
                                  item.quantity || '—'
                                )}
                              </td>
                              <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                                {isEditing ? (
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={item.unitPrice || 0}
                                    onChange={(e) => handleLineItemChange(idx, 'unitPrice', e.target.value)}
                                    style={{ ...inputStyle, padding: '6px 8px', fontSize: 12, width: 100 }}
                                  />
                                ) : (
                                  new Intl.NumberFormat('en-US', { style: 'currency', currency: editData.currency }).format(item.unitPrice || 0)
                                )}
                              </td>
                              <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                                {isEditing ? (
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={item.amount || 0}
                                    onChange={(e) => handleLineItemChange(idx, 'amount', e.target.value)}
                                    style={{ ...inputStyle, padding: '6px 8px', fontSize: 12, width: 100 }}
                                  />
                                ) : (
                                  new Intl.NumberFormat('en-US', { style: 'currency', currency: editData.currency }).format(item.amount || 0)
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {invoice.anomalies?.length > 0 && (
                  <div style={{ marginTop: 20, padding: '12px 14px', borderRadius: 12, background: 'rgba(234,88,12,0.08)', border: '1px solid rgba(234,88,12,0.2)' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#ea580c' }}>
                      <ExclamationTriangleIcon style={{ width: 18, height: 18 }} />
                      <span style={{ fontWeight: 600 }}>Anomalies Detected</span>
                    </div>
                    <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 12, color: '#6b7280' }}>
                      {invoice.anomalies.map((a, i) => (
                        <li key={i}>{a.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default InvoiceReview