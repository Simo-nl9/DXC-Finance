import { useState, useCallback, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import api from '../services/api'
import AnomalyBadge from '../components/AnomalyBadge'
import RoleGuard from '../components/RoleGuard'
import {
  CloudArrowUpIcon,
  DocumentTextIcon,
  XMarkIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ArrowLeftIcon,
} from '@heroicons/react/24/outline'

const Upload = () => {
  const navigate = useNavigate()
  const [file, setFile] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [showMissingModal, setShowMissingModal] = useState(false)
  const [notice, setNotice] = useState(null)

  const csvInputRef = useRef(null)
  const [csvUploading, setCsvUploading] = useState(false)
  const [csvSummary, setCsvSummary] = useState(null)
  const [csvError, setCsvError] = useState(null)

  const handleDrag = useCallback((e) => {
    e.preventDefault(); e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true)
    else if (e.type === 'dragleave') setDragActive(false)
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault(); e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const f = e.dataTransfer.files[0]
      if (isValidFile(f)) { setFile(f); setError(null); setNotice(null); setResult(null) }
    }
  }, [])

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0]
      if (isValidFile(f)) { setFile(f); setError(null); setNotice(null); setResult(null) }
    }
  }

  const isValidFile = (f) => {
    const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']
    if (!validTypes.includes(f.type)) { setError('Invalid file type. Please upload a PDF, PNG, or JPG.'); return false }
    if (f.size > 20 * 1024 * 1024) { setError('File size exceeds 20MB limit.'); return false }
    return true
  }

  const isValidCsv = (f) => {
    if (!f?.name?.toLowerCase().endsWith('.csv')) { setCsvError('Invalid file type. Please upload a CSV file.'); return false }
    if (f.size > 10 * 1024 * 1024) { setCsvError('CSV file size exceeds 10MB.'); return false }
    return true
  }

  const handleCsvChange = async (e) => {
    const selected = e.target.files?.[0]; e.target.value = ''
    if (!selected) return
    setCsvSummary(null); setCsvError(null); setNotice(null)
    if (!isValidCsv(selected)) return
    setCsvUploading(true)
    try {
      const res = await api.importInvoicesCsv(selected)
      setCsvSummary(res)
      setNotice(`CSV import completed: ${res.insertedCount} inserted.`)
    } catch (err) { setCsvError(err.message || 'CSV import failed') }
    finally { setCsvUploading(false) }
  }

  const handleUpload = async () => {
    if (!file) return
    setUploading(true); setUploadProgress(0); setError(null); setNotice(null)
    try {
      const interval = setInterval(() => {
        setUploadProgress(p => { if (p >= 90) { clearInterval(interval); return p } return p + 10 })
      }, 200)
      const data = await api.uploadInvoice(file)
      clearInterval(interval); setUploadProgress(100); setResult(data)
      if (data?.needsConfirmation) setShowMissingModal(true)
    } catch (err) { setError(err.message || 'Upload failed') }
    finally { setUploading(false) }
  }

  const handleClear = () => { setFile(null); setResult(null); setError(null); setUploadProgress(0); setShowMissingModal(false) }

  const formatCurrency = (amt) => {
    if (amt == null) return '—'
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: result?.currency || result?.extraction?.data?.currency || 'USD' }).format(amt)
  }
  const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'

  const getDisplayValue = (key) => {
    if (!result) return undefined
    if (result.needsConfirmation) return result?.extraction?.data?.[key]
    return result?.[key] ?? result?.extraction?.data?.[key]
  }

  const lineItems = result?.extraction?.lineItems || result?.extraction?.raw?.lineItems || result?.extraction?.raw?.data?.lineItems || []

  // ---------- Styles (identical to Home.jsx) ----------
  const cardStyle = {
    background: 'rgba(252,249,245,0.82)',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
    border: '1px solid rgba(255,255,255,0.75)',
    borderRadius: 20,
    boxShadow: '0 2px 4px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06), 0 24px 64px rgba(0,0,0,.07)',
  }

  const labelStyle = {
    display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280',
    textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 5,
  }

  const valueStyle = { fontSize: 14, fontWeight: 500, color: '#1a1f36' }

  const inputStyle = {
    width: '100%', padding: '10px 13px', borderRadius: 10, fontSize: 13,
    border: '1.5px solid rgba(0,0,0,.1)', background: 'rgba(255,255,255,.7)',
    color: '#1a1f36', outline: 'none', boxSizing: 'border-box',
    fontFamily: "'Inter', sans-serif",
  }

  const btnPrimary = {
    display: 'inline-flex', alignItems: 'center', gap: 7,
    padding: '11px 22px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer',
    background: 'linear-gradient(135deg, #7396DF, #e8826a)', color: '#fff', border: 'none',
    boxShadow: '0 4px 16px rgba(115,150,223,0.3)', transition: 'all 0.2s',
  }

  const btnSecondary = {
    display: 'inline-flex', alignItems: 'center', gap: 7,
    padding: '10px 20px', borderRadius: 10, fontSize: 13, fontWeight: 500, cursor: 'pointer',
    background: 'rgba(255,255,255,.7)', border: '1.5px solid rgba(0,0,0,.1)', color: '#6b7280',
    transition: 'all 0.15s',
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800&family=Inter:wght@400;500&display=swap');
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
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
          <div style={{ marginBottom: 32 }}>
            <Link
              to="/"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#6b7280', fontSize: 13, textDecoration: 'none', marginBottom: 16 }}
              onMouseEnter={e => e.currentTarget.style.color = '#374151'}
              onMouseLeave={e => e.currentTarget.style.color = '#6b7280'}
            >
              <ArrowLeftIcon style={{ width: 14, height: 14 }} />
              Back to Dashboard
            </Link>
            <h1 style={{ margin: '0 0 6px', fontFamily: "'Barlow', sans-serif", fontWeight: 800, fontSize: 30, letterSpacing: '-0.01em', color: '#1a1f36' }}>
              Upload Invoice
            </h1>
            <p style={{ margin: 0, fontSize: 13.5, color: '#6b7280' }}>
              Upload a PDF or image to extract invoice data automatically.
            </p>
          </div>

          {/* Notices */}
          {notice && (
            <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(115,150,223,.1)', border: '1px solid rgba(115,150,223,.25)', color: '#4a6bb5', fontSize: 13 }}>
              {notice}
            </div>
          )}
          {csvError && (
            <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.2)', color: '#dc2626', fontSize: 13, display: 'flex', gap: 8 }}>
              <ExclamationTriangleIcon style={{ width: 16, height: 16, flexShrink: 0 }} />{csvError}
            </div>
          )}
          {csvSummary && (
            <div style={{ marginBottom: 16, padding: '14px 16px', borderRadius: 10, background: 'rgba(115,150,223,.08)', border: '1px solid rgba(115,150,223,.2)', color: '#4a6bb5', fontSize: 13 }}>
              <strong>Imported {csvSummary.insertedCount} invoices</strong> (attempted {csvSummary.attemptedCount})
              {csvSummary.invalidRowCount > 0 && <div style={{ marginTop: 4 }}>Skipped {csvSummary.invalidRowCount} invalid rows.</div>}
            </div>
          )}

          {/* Upload area (no result yet) */}
          {!result && (
            <div style={cardStyle}>
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                style={{
                  position: 'relative',
                  borderRadius: 16,
                  padding: '48px 32px',
                  textAlign: 'center',
                  border: dragActive ? '2px dashed #7396DF' : '2px dashed rgba(0,0,0,.1)',
                  background: dragActive ? 'rgba(115,150,223,0.08)' : 'rgba(255,255,255,0.4)',
                  transition: 'all 0.2s',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileChange}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
                />
                <div style={{
                  width: 60, height: 60, borderRadius: '50%', margin: '0 auto 16px',
                  background: 'linear-gradient(135deg, rgba(115,150,223,0.2), rgba(248,135,90,0.2))',
                  border: '1px solid rgba(115,150,223,0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <CloudArrowUpIcon style={{ width: 28, height: 28, color: '#7396DF' }} />
                </div>
                <p style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600, color: '#1a1f36' }}>
                  <span style={{ background: 'linear-gradient(90deg, #7396DF, #e8826a)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Click to upload</span>
                  {' '}or drag and drop
                </p>
                <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>PDF, PNG, or JPG — up to 20MB</p>
              </div>

              {file && (
                <div style={{
                  marginTop: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.6)',
                  border: '1px solid rgba(0,0,0,.05)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 8, background: 'linear-gradient(135deg, rgba(115,150,223,0.2), rgba(248,135,90,0.2))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <DocumentTextIcon style={{ width: 18, height: 18, color: '#7396DF' }} />
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: '#1a1f36' }}>{file.name}</p>
                      <p style={{ margin: 0, fontSize: 11, color: '#6b7280' }}>{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                  </div>
                  <button onClick={handleClear} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: 4 }}>
                    <XMarkIcon style={{ width: 16, height: 16 }} />
                  </button>
                </div>
              )}

              {uploading && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6b7280', marginBottom: 6 }}>
                    <span>Processing invoice…</span><span>{uploadProgress}%</span>
                  </div>
                  <div style={{ height: 4, borderRadius: 4, background: 'rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 4, background: 'linear-gradient(90deg, #7396DF, #e8826a)', width: `${uploadProgress}%`, transition: 'width 0.3s' }} />
                  </div>
                </div>
              )}

              {error && (
                <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 10, background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.2)', color: '#dc2626', fontSize: 13, display: 'flex', gap: 8 }}>
                  <ExclamationTriangleIcon style={{ width: 16, height: 16, flexShrink: 0 }} />{error}
                </div>
              )}

              <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                <RoleGuard allowedRoles="admin">
                  <input ref={csvInputRef} type="file" accept=".csv,text/csv" onChange={handleCsvChange} style={{ display: 'none' }} />
                  <button
                    onClick={() => { setCsvError(null); csvInputRef.current?.click() }}
                    disabled={uploading || csvUploading}
                    style={btnSecondary}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,.95)'; e.currentTarget.style.borderColor = 'rgba(0,0,0,.18)'; e.currentTarget.style.color = '#374151'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,.7)'; e.currentTarget.style.borderColor = 'rgba(0,0,0,.1)'; e.currentTarget.style.color = '#6b7280'; }}
                  >
                    {csvUploading ? <><ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} />Importing…</> : 'Upload from CSV'}
                  </button>
                </RoleGuard>
                <button
                  onClick={handleUpload}
                  disabled={!file || uploading}
                  style={{ ...btnPrimary, opacity: (!file || uploading) ? 0.5 : 1 }}
                  onMouseEnter={e => { if (!(!file || uploading)) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(115,150,223,.4)' } }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(115,150,223,0.3)' }}
                >
                  {uploading ? <><ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} />Processing…</> : <><CloudArrowUpIcon style={{ width: 15, height: 15 }} />Upload & Extract</>}
                </button>
              </div>
            </div>
          )}

          {/* Extraction Result (after upload) */}
          {result && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Missing fields modal (same design) */}
              {showMissingModal && result?.needsConfirmation && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 24 }}>
                  <div style={{ background: 'rgba(252,249,245,0.98)', backdropFilter: 'blur(24px)', border: '1px solid rgba(255,255,255,0.8)', borderRadius: 20, padding: 28, width: '100%', maxWidth: 440, boxShadow: '0 24px 48px rgba(0,0,0,0.1)' }}>
                    <h3 style={{ margin: '0 0 8px', color: '#1a1f36', fontSize: 17, fontWeight: 700, fontFamily: "'Barlow', sans-serif" }}>Some fields were not detected</h3>
                    <p style={{ margin: '0 0 14px', fontSize: 13, color: '#6b7280' }}>The following fields could not be extracted:</p>
                    <ul style={{ margin: '0 0 16px', paddingLeft: 20, color: '#1a1f36', fontSize: 13, lineHeight: 1.8 }}>
                      {(result.missingFields || []).map(f => <li key={f}>{f}</li>)}
                    </ul>
                    <p style={{ margin: '0 0 20px', fontSize: 13, color: '#6b7280' }}>Do you wish to proceed with the available data?</p>
                    {error && <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 10, background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.2)', color: '#dc2626', fontSize: 13 }}>{error}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                      <button
                        onClick={async () => {
                          setUploading(true); setError(null)
                          try { await api.cancelUpload(result._id); handleClear(); setNotice('Upload canceled.') }
                          catch (err) { setError(err.message || 'Cancel failed') }
                          finally { setUploading(false) }
                        }}
                        disabled={uploading}
                        style={{ ...btnSecondary, color: '#dc2626', borderColor: 'rgba(220,38,38,0.3)' }}
                      >
                        Cancel Upload
                      </button>
                      <button
                        onClick={async () => {
                          setUploading(true); setError(null)
                          try { const c = await api.confirmUpload(result._id); setResult(c); setShowMissingModal(false) }
                          catch (err) { setError(err.message || 'Confirm failed') }
                          finally { setUploading(false) }
                        }}
                        disabled={uploading}
                        style={btnPrimary}
                      >
                        Continue
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Status banner */}
              <div style={cardStyle}>
                {result.status === 'extraction_failed' ? (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(248,135,90,0.15)', border: '1px solid rgba(248,135,90,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <ExclamationTriangleIcon style={{ width: 22, height: 22, color: '#e8826a' }} />
                    </div>
                    <div>
                      <p style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 600, color: '#1a1f36' }}>Extraction Failed</p>
                      <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>{result.extractionError || 'Could not extract data. Retry or edit manually.'}</p>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(22,163,74,0.15)', border: '1px solid rgba(22,163,74,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <CheckCircleIcon style={{ width: 22, height: 22, color: '#16a34a' }} />
                    </div>
                    <div>
                      <p style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 600, color: '#1a1f36' }}>Uploaded Successfully</p>
                      <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
                        Extraction completed with <span style={{ color: '#16a34a', fontWeight: 600 }}>{Math.round((result.extraction?.confidence || 0) * 100)}%</span> confidence
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Extracted Data Card */}
              <div style={cardStyle}>
                <h3 style={{ margin: '0 0 18px', fontSize: 14, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Extracted Data</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px 24px' }}>
                  {[
                    { label: 'Invoice Number', val: getDisplayValue('invoiceNumber') || '—' },
                    { label: 'Supplier', val: getDisplayValue('supplierName') || '—' },
                    { label: 'Invoice Date', val: formatDate(getDisplayValue('dateIssued')) },
                    { label: 'Due Date', val: formatDate(getDisplayValue('dueDate')) },
                    { label: 'Total Amount', val: formatCurrency(getDisplayValue('amountTotal')), big: true },
                    { label: 'Currency', val: getDisplayValue('currency') || 'USD' },
                  ].map(f => (
                    <div key={f.label}>
                      <span style={labelStyle}>{f.label}</span>
                      <span style={{ ...valueStyle, fontSize: f.big ? 20 : 14, fontWeight: f.big ? 700 : 500, color: f.big ? '#1a1f36' : '#374151' }}>{f.val}</span>
                    </div>
                  ))}
                </div>

                {lineItems.length > 0 && (
                  <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid rgba(0,0,0,.06)' }}>
                    <p style={labelStyle}>Line Items</p>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr>
                            {['Description', 'Qty', 'Unit Price', 'Amount'].map(h => (
                              <th key={h} style={{ padding: '8px 10px', fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em', textAlign: 'left' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {lineItems.map((item, idx) => (
                            <tr key={idx} style={{ borderTop: '1px solid rgba(0,0,0,.05)' }}>
                              <td style={{ padding: '10px', fontSize: 13, color: '#1a1f36' }}>{item.description || '—'}</td>
                              <td style={{ padding: '10px', fontSize: 13, color: '#1a1f36' }}>{item.quantity || '—'}</td>
                              <td style={{ padding: '10px', fontSize: 13, color: '#1a1f36' }}>{formatCurrency(item.unitPrice)}</td>
                              <td style={{ padding: '10px', fontSize: 13, color: '#1a1f36' }}>{formatCurrency(item.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Anomalies */}
              {result.anomalies?.length > 0 && (
                <div style={cardStyle}>
                  <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ExclamationTriangleIcon style={{ width: 15, height: 15, color: '#e8826a' }} />
                    Anomalies Detected
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {result.anomalies.map((anomaly, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'rgba(248,135,90,0.06)', border: '1px solid rgba(248,135,90,0.15)' }}>
                        <AnomalyBadge anomaly={anomaly} />
                        <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>{anomaly.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <button
                  onClick={handleClear}
                  style={btnSecondary}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,.95)'; e.currentTarget.style.borderColor = 'rgba(0,0,0,.18)'; e.currentTarget.style.color = '#374151'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,.7)'; e.currentTarget.style.borderColor = 'rgba(0,0,0,.1)'; e.currentTarget.style.color = '#6b7280'; }}
                >
                  Upload Another
                </button>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {result.status === 'extraction_failed' && (
                    <button
                      onClick={async () => {
                        setUploading(true); setError(null)
                        try { const r = await api.retryExtraction(result._id); setResult(r) }
                        catch (err) { setError(err.message || 'Retry failed') }
                        finally { setUploading(false) }
                      }}
                      disabled={uploading}
                      style={btnSecondary}
                    >
                      {uploading ? <ArrowPathIcon className="spin" style={{ width: 14, height: 14 }} /> : <ArrowPathIcon style={{ width: 14, height: 14 }} />}
                      Retry Extraction
                    </button>
                  )}
                  {result?.needsConfirmation && (
                    <button onClick={() => setShowMissingModal(true)} style={btnSecondary}>
                      Review Missing Fields
                    </button>
                  )}
                  <button
                    onClick={() => navigate(`/invoices/${result._id}`)}
                    style={btnPrimary}
                    onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 8px 20px rgba(115,150,223,.4)' }}
                    onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(115,150,223,0.3)' }}
                  >
                    View Invoice Details
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

export default Upload