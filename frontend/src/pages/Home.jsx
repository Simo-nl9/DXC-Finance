import { useState, useEffect } from 'react'
import { useAuthContext } from '../hooks/useAuthContext'
import { Link, useNavigate } from 'react-router-dom'
import api from '../services/api'
import AnomalyBadge from '../components/AnomalyBadge'
import RoleGuard from '../components/RoleGuard'
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  ArrowPathIcon,
  CloudArrowUpIcon,
  DocumentTextIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  LockClosedIcon,
  ArrowUpTrayIcon,
  ExclamationTriangleIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from '@heroicons/react/24/outline'

const statusConfig = {
  uploaded:          { bg: 'rgba(107,114,128,.1)',  text: '#6b7280', border: 'rgba(107,114,128,.25)', icon: ArrowUpTrayIcon,        label: 'Uploaded' },
  extraction_failed: { bg: 'rgba(234,88,12,.1)',    text: '#ea580c', border: 'rgba(234,88,12,.25)',   icon: ExclamationTriangleIcon, label: 'Extraction Failed' },
  extracted:         { bg: 'rgba(115,150,223,.12)', text: '#4a6bb5', border: 'rgba(115,150,223,.3)',  icon: DocumentTextIcon,        label: 'Extracted' },
  approved:          { bg: 'rgba(22,163,74,.1)',    text: '#16a34a', border: 'rgba(22,163,74,.25)',   icon: CheckCircleIcon,         label: 'Approved' },
  posted:            { bg: 'rgba(124,58,237,.1)',   text: '#7c3aed', border: 'rgba(124,58,237,.25)',  icon: CheckCircleIcon,         label: 'Posted' },
  locked:            { bg: 'rgba(107,114,128,.08)', text: '#9ca3af', border: 'rgba(107,114,128,.2)',  icon: LockClosedIcon,          label: 'Locked' },
  rejected:          { bg: 'rgba(220,38,38,.1)',    text: '#dc2626', border: 'rgba(220,38,38,.25)',   icon: XCircleIcon,             label: 'Rejected' },
}

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'uploaded', label: 'Uploaded' },
  { value: 'extraction_failed', label: 'Extraction Failed' },
  { value: 'extracted', label: 'Extracted' },
  { value: 'approved', label: 'Approved' },
  { value: 'posted', label: 'Posted' },
  { value: 'locked', label: 'Locked' },
  { value: 'rejected', label: 'Rejected' },
]

const StatusBadge = ({ status }) => {
  const cfg = statusConfig[status] || statusConfig.uploaded
  const Icon = cfg.icon
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      background: cfg.bg, color: cfg.text, border: `1px solid ${cfg.border}`,
      letterSpacing: '0.03em', whiteSpace: 'nowrap',
    }}>
      <Icon style={{ width: 11, height: 11 }} />
      {cfg.label}
    </span>
  )
}

const InvoiceRow = ({ invoice }) => {
  const navigate = useNavigate()
  const [hovered, setHovered] = useState(false)
  const formatDate = d => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
  const formatAmt = (amt, cur) => amt == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: cur || 'MAD', minimumFractionDigits: 0 }).format(amt)
  const unacked = invoice.anomalies?.filter(a => !a.acknowledgedBy) || []

  return (
    <tr
      onClick={() => navigate(`/invoices/${invoice._id}`)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ cursor: 'pointer', background: hovered ? 'rgba(115,150,223,0.05)' : 'transparent', transition: 'background 0.15s' }}
    >
      <td style={{ padding: '13px 16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1a1f36', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>
            {invoice.supplierName || 'Unknown Supplier'}
          </span>
          {invoice.invoiceNumber && (
            <span style={{ fontSize: 11, color: '#9ca3af' }}>#{invoice.invoiceNumber}</span>
          )}
        </div>
      </td>
      <td style={{ padding: '13px 16px' }}>
        <StatusBadge status={invoice.status} />
      </td>
      <td style={{ padding: '13px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#9ca3af', fontSize: 13 }}>
          <ClockIcon style={{ width: 13, height: 13 }} />
          {formatDate(invoice.dateIssued)}
        </div>
      </td>
      <td style={{ padding: '13px 16px', textAlign: 'right' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
          <span style={{ fontWeight: 700, fontSize: 13.5, color: '#1a1f36' }}>{formatAmt(invoice.amountTotal, invoice.currency)}</span>
          {invoice.amountTotalUSD != null && invoice.currency !== 'USD' && (
            <span style={{ fontSize: 11, color: '#9ca3af' }}>≈ {formatAmt(invoice.amountTotalUSD, 'USD')}</span>
          )}
        </div>
      </td>
      <td style={{ padding: '13px 16px' }}>
        {unacked.length > 0 ? (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {unacked.slice(0, 2).map((a, i) => <AnomalyBadge key={i} anomaly={a} />)}
            {unacked.length > 2 && <span style={{ fontSize: 11, color: '#9ca3af' }}>+{unacked.length - 2}</span>}
          </div>
        ) : (
          <span style={{ fontSize: 12, color: '#d1d5db' }}>—</span>
        )}
      </td>
      <td style={{ padding: '13px 14px', textAlign: 'center' }}>
        <ChevronRightIcon style={{ width: 15, height: 15, color: hovered ? '#7396DF' : '#d1d5db', transition: 'color 0.15s' }} />
      </td>
    </tr>
  )
}

const EmptyState = () => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '72px 24px', gap: 22 }}>
    <div style={{
      width: 72, height: 72, borderRadius: '50%',
      background: 'linear-gradient(135deg, rgba(115,150,223,0.15), rgba(248,135,90,0.15))',
      border: '1.5px solid rgba(115,150,223,0.25)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <DocumentTextIcon style={{ width: 32, height: 32, color: '#7396DF' }} />
    </div>
    <div style={{ textAlign: 'center' }}>
      <h3 style={{ margin: '0 0 8px', color: '#1a1f36', fontSize: 19, fontFamily: "'Barlow', sans-serif", fontWeight: 800, textTransform: 'uppercase', letterSpacing: '-0.01em' }}>
        No Invoices Yet
      </h3>
      <p style={{ margin: 0, color: '#6b7280', fontSize: 13.5, maxWidth: 300, lineHeight: 1.6 }}>
        Upload your first invoice to start automated extraction and processing.
      </p>
    </div>
    <Link
      to="/upload"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        padding: '12px 28px', borderRadius: 12, fontFamily: "'Barlow', sans-serif",
        fontWeight: 700, fontSize: 13.5, textTransform: 'uppercase', letterSpacing: '0.04em',
        background: 'linear-gradient(135deg, #7396DF, #e8826a)',
        color: '#fff', textDecoration: 'none',
        boxShadow: '0 4px 16px rgba(115,150,223,0.35)',
        transition: 'all 0.2s',
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(115,150,223,0.45)' }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(115,150,223,0.35)' }}
    >
      <CloudArrowUpIcon style={{ width: 17, height: 17 }} />
      Upload Invoice
    </Link>
  </div>
)

const Home = () => {
  const { user } = useAuthContext()
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [filters, setFilters] = useState({ status: '', supplier: '', dateFrom: '', dateTo: '' })

  const fetchInvoices = async () => {
    setLoading(true); setError(null)
    try {
      const params = {}
      if (filters.status) params.status = filters.status
      if (filters.supplier) params.supplier = filters.supplier
      if (filters.dateFrom) params.dateFrom = filters.dateFrom
      if (filters.dateTo) params.dateTo = filters.dateTo
      const data = await api.getInvoices(params)
      setInvoices(data.invoices || [])
    } catch (err) { setError(err.message) }
    finally { setLoading(false) }
  }

  useEffect(() => { fetchInvoices() }, [filters])

  const handleFilterChange = e => {
    const { name, value } = e.target
    setFilters(p => ({ ...p, [name]: value }))
  }
  const clearFilters = () => setFilters({ status: '', supplier: '', dateFrom: '', dateTo: '' })

  const exportCsv = async () => {
    setExporting(true)
    try {
      const params = {}
      if (filters.status) params.status = filters.status
      if (filters.supplier) params.supplier = filters.supplier
      if (filters.dateFrom) params.dateFrom = filters.dateFrom
      if (filters.dateTo) params.dateTo = filters.dateTo
      const { blob, filename } = await api.exportInvoicesCsv(params)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = filename
      document.body.appendChild(a); a.click(); a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) { setError(err.message || 'Export failed') }
    finally { setExporting(false) }
  }

  const formatUSD = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n)

  const stats = {
    total: invoices.length,
    extracted: invoices.filter(i => i.status === 'extracted').length,
    approved: invoices.filter(i => i.status === 'approved').length,
    posted: invoices.filter(i => i.status === 'posted').length,
    withAnomalies: invoices.filter(i => i.anomalies?.some(a => !a.acknowledgedBy)).length,
    totalUSD: invoices.reduce((s, i) => s + (i.amountTotalUSD || 0), 0),
  }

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

  const statCards = [
    { label: 'Total Invoices', value: stats.total,        color: '#1a1f36' },
    { label: 'Extracted',      value: stats.extracted,    color: '#4a6bb5' },
    { label: 'Approved',       value: stats.approved,     color: '#16a34a' },
    { label: 'Posted',         value: stats.posted,       color: '#7c3aed' },
    { label: 'With Anomalies', value: stats.withAnomalies,color: '#ea580c' },
    { label: 'Total (USD)',    value: formatUSD(stats.totalUSD), color: '#16a34a', isString: true },
  ]

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800&family=Inter:wght@400;500&display=swap');

        .dash-root {
          min-height: 100vh;
          background: #f5f0eb;
          position: relative;
          overflow-x: hidden;
          padding: 36px 24px 60px;
          font-family: 'Inter', sans-serif;
        }
        .blob { position:absolute; border-radius:50%; filter:blur(90px); pointer-events:none; z-index:0; }
        .blob-orange { width:560px;height:360px; background:radial-gradient(ellipse,rgba(248,135,90,.45) 0%,rgba(248,180,130,.25) 50%,transparent 80%); top:-80px;left:-100px; }
        .blob-pink   { width:420px;height:270px; background:radial-gradient(ellipse,rgba(230,100,100,.28) 0%,rgba(240,140,120,.15) 50%,transparent 80%); top:-50px;left:180px; }
        .blob-blue   { width:500px;height:320px; background:radial-gradient(ellipse,rgba(115,150,223,.38) 0%,rgba(160,190,240,.2) 50%,transparent 80%); top:-90px;right:-80px; }
        .blob-bot    { width:380px;height:320px; background:radial-gradient(ellipse,rgba(248,135,90,.32) 0%,rgba(248,180,130,.15) 55%,transparent 80%); bottom:-100px;left:-50px; }
        .blob-bot2   { width:340px;height:260px; background:radial-gradient(ellipse,rgba(115,150,223,.28) 0%,rgba(160,190,240,.15) 55%,transparent 80%); bottom:-60px;right:-40px; }

        .dash-inner { position:relative; z-index:1; max-width:1080px; margin:0 auto; }

        .stat-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:12px; margin-bottom:22px; }

        .filter-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:14px; }

        .dash-table { width:100%; border-collapse:collapse; }
        .dash-table th {
          padding:10px 16px; font-size:11px; font-weight:700; color:#9ca3af;
          text-transform:uppercase; letter-spacing:.07em; text-align:left;
          border-bottom:1px solid rgba(0,0,0,.06);
        }
        .dash-table th.right { text-align:right; }
        .dash-table td { border-bottom:1px solid rgba(0,0,0,.04); }
        .dash-table tr:last-child td { border-bottom:none; }

        .btn-primary {
          display:inline-flex; align-items:center; gap:7px;
          padding:10px 20px; border-radius:10px; border:none; cursor:pointer;
          font-family:'Barlow',sans-serif; font-weight:700; font-size:13px;
          text-transform:uppercase; letter-spacing:.04em;
          background:linear-gradient(135deg,#7396DF,#e8826a); color:#fff;
          box-shadow:0 4px 14px rgba(115,150,223,.3);
          transition:all .2s; text-decoration:none;
        }
        .btn-primary:hover { transform:translateY(-1px); box-shadow:0 8px 20px rgba(115,150,223,.4); }

        .btn-secondary {
          display:inline-flex; align-items:center; gap:7px;
          padding:9px 18px; border-radius:10px; cursor:pointer;
          font-family:'Inter',sans-serif; font-weight:500; font-size:13px;
          background:rgba(255,255,255,.7); border:1.5px solid rgba(0,0,0,.1); color:#6b7280;
          transition:all .15s;
        }
        .btn-secondary:hover { background:rgba(255,255,255,.95); border-color:rgba(0,0,0,.18); color:#374151; }
        .btn-filter-active { background:rgba(115,150,223,.12) !important; border-color:rgba(115,150,223,.4) !important; color:#4a6bb5 !important; }

        @keyframes spin { to { transform:rotate(360deg); } }
        .spin { animation:spin 1s linear infinite; }

        @media(max-width:600px){
          .dash-root { padding:20px 14px 48px; }
          .stat-grid { grid-template-columns:repeat(2,1fr); }
        }
      `}</style>

      <div className="dash-root">
        {/* Blobs */}
        <div className="blob blob-orange" />
        <div className="blob blob-pink" />
        <div className="blob blob-blue" />
        <div className="blob blob-bot" />
        <div className="blob blob-bot2" />

        <div className="dash-inner">

          {/* ── Header ── */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 26, flexWrap: 'wrap', gap: 14 }}>
            <div>
              <h1 style={{ margin: '0 0 4px', fontFamily: "'Barlow', sans-serif", fontWeight: 800, fontSize: 30, textTransform: 'uppercase', letterSpacing: '-0.01em', color: '#1a1f36' }}>
                Invoice Dashboard
              </h1>
              <p style={{ margin: 0, fontSize: 13.5, color: '#6b7280' }}>
                Welcome back,{' '}
                <span style={{ background: 'linear-gradient(90deg,#7396DF,#e8826a)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontWeight: 600 }}>
                  {user?.name || user?.email}
                </span>
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <RoleGuard allowedRoles="admin">
                <button onClick={exportCsv} disabled={exporting} className="btn-secondary">
                  {exporting ? 'Exporting…' : 'Export CSV'}
                </button>
              </RoleGuard>
              <button
                onClick={() => setFiltersOpen(o => !o)}
                className={`btn-secondary${filtersOpen ? ' btn-filter-active' : ''}`}
              >
                <FunnelIcon style={{ width: 14, height: 14 }} />
                Filters
                {filtersOpen
                  ? <ChevronUpIcon style={{ width: 13, height: 13 }} />
                  : <ChevronDownIcon style={{ width: 13, height: 13 }} />}
              </button>
              <button onClick={fetchInvoices} className="btn-primary">
                <ArrowPathIcon style={{ width: 14, height: 14 }} />
                Refresh
              </button>
            </div>
          </div>

          {/* ── Stat cards (only when invoices exist) ── */}
          {stats.total > 0 && (
            <div className="stat-grid">
              {statCards.map(s => (
                <div key={s.label} style={{ ...cardStyle, padding: '18px 20px' }}>
                  <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{s.label}</p>
                  <p style={{ margin: 0, fontSize: s.isString ? 18 : 28, fontWeight: 800, color: s.color, fontFamily: "'Barlow', sans-serif", lineHeight: 1 }}>{s.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* ── Filters panel ── */}
          {filtersOpen && (
            <div style={{ ...cardStyle, padding: '22px 24px', marginBottom: 18 }}>
              <div className="filter-grid">
                <div>
                  <label style={labelStyle}>Status</label>
                  <select name="status" value={filters.status} onChange={handleFilterChange} style={inputStyle}>
                    {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Supplier</label>
                  <div style={{ position: 'relative' }}>
                    <MagnifyingGlassIcon style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: '#9ca3af', pointerEvents: 'none' }} />
                    <input type="text" name="supplier" value={filters.supplier} onChange={handleFilterChange} placeholder="Search supplier…" style={{ ...inputStyle, paddingLeft: 34 }} />
                  </div>
                </div>
                <div>
                  <label style={labelStyle}>Date From</label>
                  <input type="date" name="dateFrom" value={filters.dateFrom} onChange={handleFilterChange} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Date To</label>
                  <input type="date" name="dateTo" value={filters.dateTo} onChange={handleFilterChange} style={inputStyle} />
                </div>
              </div>
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={clearFilters} className="btn-secondary" style={{ fontSize: 12 }}>Clear Filters</button>
              </div>
            </div>
          )}

          {/* ── Error ── */}
          {error && (
            <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 10, background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.2)', color: '#dc2626', fontSize: 13 }}>
              {error}
            </div>
          )}

          {/* ── Content ── */}
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
              <ArrowPathIcon className="spin" style={{ width: 26, height: 26, color: '#9ca3af' }} />
            </div>
          ) : invoices.length === 0 ? (
            <div style={cardStyle}>
              <EmptyState />
            </div>
          ) : (
            <div style={{ ...cardStyle, overflow: 'hidden' }}>
              {/* Table toolbar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '15px 20px', borderBottom: '1px solid rgba(0,0,0,.06)', flexWrap: 'wrap', gap: 10 }}>
                <span style={{ fontFamily: "'Barlow', sans-serif", fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9ca3af' }}>
                  {invoices.length} Invoice{invoices.length !== 1 ? 's' : ''}
                </span>
                <RoleGuard allowedRoles={['accountant', 'admin']}>
                  <Link to="/upload" className="btn-primary" style={{ fontSize: 12, padding: '8px 16px' }}>
                    <CloudArrowUpIcon style={{ width: 13, height: 13 }} />
                    Upload New
                  </Link>
                </RoleGuard>
              </div>

              {/* Table */}
              <div style={{ overflowX: 'auto' }}>
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Supplier</th>
                      <th>Status</th>
                      <th>Date</th>
                      <th className="right">Amount</th>
                      <th>Anomalies</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map(inv => <InvoiceRow key={inv._id} invoice={inv} />)}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  )
}

export default Home