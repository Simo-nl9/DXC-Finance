import { useState, useEffect } from 'react'
import { useAuthContext } from '../hooks/useAuthContext'
import InvoiceCard from '../components/InvoiceCard'
import api from '../services/api'
import RoleGuard from '../components/RoleGuard'
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline'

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

const Home = () => {
  const { user } = useAuthContext()
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [filters, setFilters] = useState({
    status: '',
    supplier: '',
    dateFrom: '',
    dateTo: '',
  })

  const exportCsv = async () => {
    setError(null)
    setExporting(true)
    try {
      const params = {}
      if (filters.status) params.status = filters.status
      if (filters.supplier) params.supplier = filters.supplier
      if (filters.dateFrom) params.dateFrom = filters.dateFrom
      if (filters.dateTo) params.dateTo = filters.dateTo

      const { blob, filename } = await api.exportInvoicesCsv(params)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const fetchInvoices = async () => {
    setLoading(true)
    setError(null)
    try {
      const params = {}
      if (filters.status) params.status = filters.status
      if (filters.supplier) params.supplier = filters.supplier
      if (filters.dateFrom) params.dateFrom = filters.dateFrom
      if (filters.dateTo) params.dateTo = filters.dateTo

      const data = await api.getInvoices(params)
      setInvoices(data.invoices || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInvoices()
  }, [filters])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters((prev) => ({ ...prev, [name]: value }))
  }

  const clearFilters = () => {
    setFilters({
      status: '',
      supplier: '',
      dateFrom: '',
      dateTo: '',
    })
  }

  // Stats calculation
  const stats = {
    total: invoices.length,
    extracted: invoices.filter((i) => i.status === 'extracted').length,
    approved: invoices.filter((i) => i.status === 'approved').length,
    posted: invoices.filter((i) => i.status === 'posted').length,
    withAnomalies: invoices.filter(
      (i) => i.anomalies?.some((a) => !a.acknowledgedBy)
    ).length,
    totalUSD: invoices.reduce((sum, i) => sum + (i.amountTotalUSD || 0), 0),
  }

  const formatUSD = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Invoice Dashboard
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Welcome back, {user?.name || user?.email}
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-8">
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Total</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {stats.total}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Extracted</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">
            {stats.extracted}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Approved</p>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400">
            {stats.approved}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Posted</p>
          <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
            {stats.posted}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            With Anomalies
          </p>
          <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">
            {stats.withAnomalies}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Total (USD)</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatUSD(stats.totalUSD)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-4">
          <FunnelIcon className="h-5 w-5 text-gray-400" />
          <span className="font-medium text-gray-700 dark:text-gray-300">
            Filters
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="label">Status</label>
            <select
              name="status"
              value={filters.status}
              onChange={handleFilterChange}
              className="input"
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Supplier</label>
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                name="supplier"
                value={filters.supplier}
                onChange={handleFilterChange}
                placeholder="Search supplier..."
                className="input pl-9"
              />
            </div>
          </div>
          <div>
            <label className="label">Date From</label>
            <input
              type="date"
              name="dateFrom"
              value={filters.dateFrom}
              onChange={handleFilterChange}
              className="input"
            />
          </div>
          <div>
            <label className="label">Date To</label>
            <input
              type="date"
              name="dateTo"
              value={filters.dateTo}
              onChange={handleFilterChange}
              className="input"
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={clearFilters} className="btn btn-secondary text-sm">
            Clear
          </button>
          <RoleGuard allowedRoles="admin">
            <button
              onClick={exportCsv}
              disabled={exporting}
              className="btn btn-secondary text-sm"
            >
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </RoleGuard>
          <button onClick={fetchInvoices} className="btn btn-primary text-sm">
            <ArrowPathIcon className="h-4 w-4 mr-1" />
            Refresh
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Invoice List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <ArrowPathIcon className="h-8 w-8 text-gray-400 animate-spin" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500 dark:text-gray-400">
            No invoices found. Upload your first invoice to get started.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {invoices.map((invoice) => (
            <InvoiceCard key={invoice._id} invoice={invoice} />
          ))}
        </div>
      )}
    </div>
  )
}

export default Home