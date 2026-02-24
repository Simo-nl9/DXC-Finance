import { useEffect, useMemo, useRef, useState } from 'react'
import api from '../services/api'
import {
  ArrowPathIcon,
  FunnelIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts'

const formatNumber = (value) => {
  const num = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(num)) return '0'
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num)
}

const formatCurrency = (value, currency = 'USD') => {
  const num = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(num)) return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(0)

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num)
}

const toISODateInputValue = (date) => {
  // Produces YYYY-MM-DD in local time
  const pad = (n) => String(n).padStart(2, '0')
  const y = date.getFullYear()
  const m = pad(date.getMonth() + 1)
  const d = pad(date.getDate())
  return `${y}-${m}-${d}`
}

const uniqCaseInsensitive = (values) => {
  const seen = new Set()
  const result = []
  for (const value of values) {
    const key = String(value).trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    result.push(String(value).trim())
  }
  return result
}

const Statistics = () => {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [supplierOptions, setSupplierOptions] = useState([])
  const [supplierSearch, setSupplierSearch] = useState('')
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false)
  const supplierDropdownRef = useRef(null)

  const [filters, setFilters] = useState(() => {
    const end = new Date()
    const start = new Date()
    start.setFullYear(start.getFullYear() - 1)
    return {
      dateFrom: toISODateInputValue(start),
      dateTo: toISODateInputValue(end),
      suppliers: [],
    }
  })

  const [stats, setStats] = useState(null)

  const supplierFilteredOptions = useMemo(() => {
    const q = supplierSearch.trim().toLowerCase()
    const selected = new Set(filters.suppliers.map(s => s.toLowerCase()))
    const base = supplierOptions.filter(s => !selected.has(s.toLowerCase()))
    if (!q) return base.slice(0, 50)
    return base.filter(s => s.toLowerCase().includes(q)).slice(0, 50)
  }, [supplierOptions, supplierSearch, filters.suppliers])

  const fetchSuppliers = async () => {
    try {
      const data = await api.getInvoiceStatsSuppliers()
      const suppliers = (data?.suppliers || []).map(s => s.supplierName).filter(Boolean)
      setSupplierOptions(uniqCaseInsensitive(suppliers))
    } catch (e) {
      // Non-blocking; page still works with manual supplier entries
      console.warn('Failed to fetch suppliers:', e)
    }
  }

  const fetchStats = async () => {
    setLoading(true)
    setError(null)
    try {
      const params = {
        dateFrom: filters.dateFrom || '',
        dateTo: filters.dateTo || '',
      }
      if (filters.suppliers.length > 0) {
        params.suppliers = filters.suppliers.join(',')
      }

      const data = await api.getInvoiceStats(params)
      setStats(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSuppliers()
  }, [])

  useEffect(() => {
    fetchStats()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.dateFrom, filters.dateTo, filters.suppliers])

  useEffect(() => {
    const onClickAway = (e) => {
      if (!supplierDropdownRef.current) return
      if (!supplierDropdownRef.current.contains(e.target)) {
        setSupplierDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickAway)
    return () => document.removeEventListener('mousedown', onClickAway)
  }, [])

  const clearFilters = () => {
    const end = new Date()
    const start = new Date()
    start.setFullYear(start.getFullYear() - 1)
    setSupplierSearch('')
    setSupplierDropdownOpen(false)
    setFilters({
      dateFrom: toISODateInputValue(start),
      dateTo: toISODateInputValue(end),
      suppliers: [],
    })
  }

  const addSupplier = (name) => {
    const clean = String(name || '').trim()
    if (!clean) return
    setFilters(prev => ({
      ...prev,
      suppliers: uniqCaseInsensitive([...prev.suppliers, clean]),
    }))
    setSupplierSearch('')
    setSupplierDropdownOpen(false)
  }

  const removeSupplier = (name) => {
    setFilters(prev => ({
      ...prev,
      suppliers: prev.suppliers.filter(s => s.toLowerCase() !== String(name).toLowerCase()),
    }))
  }

  const kpis = stats?.kpis || {}
  const totalsCurrency = stats?.totalsCurrency || 'USD'
  const currencyWarning = stats?.currencySummary?.multipleCurrencies

  const monthly = stats?.monthly || []
  const topSuppliers = stats?.topSuppliers || []

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Statistics
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Visualisations based on approved invoices only.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Approved total today (invoice date)</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {formatCurrency(kpis.approvedTotalToday || 0, totalsCurrency)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {formatNumber(kpis.approvedCountToday || 0)} invoices
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Approved today (approval date)</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {formatCurrency(kpis.approvedTotalTodayByApprovalDate || 0, totalsCurrency)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {formatNumber(kpis.approvedCountTodayByApprovalDate || 0)} invoices
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Approved total (range)</p>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400">
            {formatCurrency(kpis.approvedTotal || 0, totalsCurrency)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {formatNumber(kpis.approvedCount || 0)} invoices
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500 dark:text-gray-400">Suppliers selected</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {filters.suppliers.length}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Matches any selected supplier
          </p>
        </div>
      </div>

      {currencyWarning && (
        <div className="mb-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg text-yellow-800 dark:text-yellow-300 text-sm">
          Multiple currencies detected in this range. Totals are shown in USD where available.
        </div>
      )}

      {/* Filters */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-4">
          <FunnelIcon className="h-5 w-5 text-gray-400" />
          <span className="font-medium text-gray-700 dark:text-gray-300">
            Filters
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="label">Date From</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters(prev => ({ ...prev, dateFrom: e.target.value }))}
              className="input"
            />
          </div>
          <div>
            <label className="label">Date To</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters(prev => ({ ...prev, dateTo: e.target.value }))}
              className="input"
            />
          </div>

          <div ref={supplierDropdownRef} className="relative">
            <label className="label">Suppliers (multi-select)</label>
            <input
              type="text"
              value={supplierSearch}
              onChange={(e) => {
                setSupplierSearch(e.target.value)
                setSupplierDropdownOpen(true)
              }}
              onFocus={() => setSupplierDropdownOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addSupplier(supplierSearch)
                }
                if (e.key === 'Escape') setSupplierDropdownOpen(false)
              }}
              placeholder="Type to search then Enter to add..."
              className="input"
            />

            {supplierDropdownOpen && supplierFilteredOptions.length > 0 && (
              <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm max-h-56 overflow-auto">
                {supplierFilteredOptions.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => addSupplier(name)}
                    className="w-full text-left px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {filters.suppliers.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {filters.suppliers.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
              >
                {name}
                <button
                  type="button"
                  className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-600"
                  onClick={() => removeSupplier(name)}
                  aria-label={`Remove ${name}`}
                >
                  <XMarkIcon className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={clearFilters} className="btn btn-secondary text-sm">
            Clear
          </button>
          <button onClick={fetchStats} className="btn btn-primary text-sm">
            <ArrowPathIcon className="h-4 w-4 mr-1" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <ArrowPathIcon className="h-8 w-8 text-gray-400 animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Monthly totals (area) */}
          <div className="card lg:col-span-2">
            <div className="mb-4">
              <p className="text-sm text-gray-500 dark:text-gray-400">Monthly approved total</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-white">Total amount</p>
            </div>
            <div className="h-72 text-green-600 dark:text-green-400">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthly} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="approvedTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="currentColor" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="currentColor" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={(v) => formatCurrency(v, totalsCurrency)} />
                  <Tooltip formatter={(v) => formatCurrency(v, totalsCurrency)} />
                  <Area
                    type="monotone"
                    dataKey="totalAmount"
                    stroke="currentColor"
                    fill="currentColor"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Monthly counts (bar) */}
          <div className="card">
            <div className="mb-4">
              <p className="text-sm text-gray-500 dark:text-gray-400">Approved invoices</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-white">Count per month</p>
            </div>
            <div className="h-72 text-blue-600 dark:text-blue-400">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={formatNumber} />
                  <Tooltip formatter={(v) => formatNumber(v)} />
                  <Bar dataKey="count" fill="currentColor" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top suppliers (bar) */}
          <div className="card lg:col-span-3">
            <div className="mb-4">
              <p className="text-sm text-gray-500 dark:text-gray-400">Top suppliers</p>
              <p className="text-lg font-semibold text-gray-900 dark:text-white">Approved total by supplier</p>
            </div>
            <div className="h-80 text-purple-600 dark:text-purple-400">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topSuppliers} margin={{ top: 10, right: 20, left: 0, bottom: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="supplierName" interval={0} angle={-25} textAnchor="end" height={70} />
                  <YAxis tickFormatter={(v) => formatCurrency(v, totalsCurrency)} />
                  <Tooltip formatter={(v) => formatCurrency(v, totalsCurrency)} />
                  <Bar dataKey="totalAmount" fill="currentColor" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Statistics
