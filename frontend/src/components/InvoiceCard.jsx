import { Link } from 'react-router-dom'
import AnomalyBadge from './AnomalyBadge'
import {
  DocumentTextIcon,
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  LockClosedIcon,
  ArrowUpTrayIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline'

const statusConfig = {
  uploaded: {
    bg: 'bg-gray-100 dark:bg-gray-700',
    text: 'text-gray-700 dark:text-gray-300',
    icon: ArrowUpTrayIcon,
    label: 'Uploaded',
  },
  extraction_failed: {
    bg: 'bg-orange-100 dark:bg-orange-900',
    text: 'text-orange-700 dark:text-orange-300',
    icon: ExclamationTriangleIcon,
    label: 'Extraction Failed',
  },
  extracted: {
    bg: 'bg-blue-100 dark:bg-blue-900',
    text: 'text-blue-700 dark:text-blue-300',
    icon: DocumentTextIcon,
    label: 'Extracted',
  },
  approved: {
    bg: 'bg-green-100 dark:bg-green-900',
    text: 'text-green-700 dark:text-green-300',
    icon: CheckCircleIcon,
    label: 'Approved',
  },
  posted: {
    bg: 'bg-purple-100 dark:bg-purple-900',
    text: 'text-purple-700 dark:text-purple-300',
    icon: CheckCircleIcon,
    label: 'Posted',
  },
  locked: {
    bg: 'bg-gray-200 dark:bg-gray-600',
    text: 'text-gray-700 dark:text-gray-300',
    icon: LockClosedIcon,
    label: 'Locked',
  },
  rejected: {
    bg: 'bg-red-100 dark:bg-red-900',
    text: 'text-red-700 dark:text-red-300',
    icon: XCircleIcon,
    label: 'Rejected',
  },
}

const StatusBadge = ({ status }) => {
  const config = statusConfig[status] || statusConfig.uploaded
  const Icon = config.icon

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {config.label}
    </span>
  )
}

const InvoiceCard = ({ invoice }) => {
  const formatDate = (dateStr) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleDateString()
  }

  const formatCurrency = (amount, currency = 'MAD') => {
    if (amount == null) return '-'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'MAD',
      minimumFractionDigits: 2,
    }).format(amount)
  }

  const unackedAnomalies = invoice.anomalies?.filter(a => !a.acknowledgedBy) || []
  const hasBlockingAnomalies = unackedAnomalies.some(a => a.severity === 'block')

  return (
    <Link
      to={`/invoices/${invoice._id}`}
      className="block card hover:shadow-lg transition-shadow"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <StatusBadge status={invoice.status} />
            {hasBlockingAnomalies && (
              <span className="badge badge-error">Blocking</span>
            )}
          </div>

          <h3 className="text-lg font-semibold text-gray-900 dark:text-white truncate">
            {invoice.supplierName || 'Unknown Supplier'}
          </h3>

          {invoice.invoiceNumber && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              #{invoice.invoiceNumber}
            </p>
          )}
        </div>

        <div className="text-right ml-4">
          <p className="text-lg font-bold text-gray-900 dark:text-white">
            {formatCurrency(invoice.amountTotal, invoice.currency)}
          </p>
          {invoice.amountTotalUSD != null && invoice.currency !== 'USD' && (
            <p className="text-xs text-gray-400 dark:text-gray-500">
              ≈ {formatCurrency(invoice.amountTotalUSD, 'USD')}
            </p>
          )}
          <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center justify-end gap-1">
            <ClockIcon className="h-4 w-4" />
            {formatDate(invoice.dateIssued)}
          </p>
        </div>
      </div>

      {unackedAnomalies.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {unackedAnomalies.slice(0, 3).map((anomaly, index) => (
            <AnomalyBadge key={anomaly._id || index} anomaly={anomaly} />
          ))}
          {unackedAnomalies.length > 3 && (
            <span className="text-xs text-gray-500 dark:text-gray-400 px-2 py-1">
              +{unackedAnomalies.length - 3} more
            </span>
          )}
        </div>
      )}

      {invoice.extraction?.confidence != null && (
        <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
            <span>Extraction confidence</span>
            <span className={`font-medium ${
              invoice.extraction.confidence >= 0.7 
                ? 'text-green-600 dark:text-green-400' 
                : 'text-yellow-600 dark:text-yellow-400'
            }`}>
              {(invoice.extraction.confidence * 100).toFixed(0)}%
            </span>
          </div>
          <div className="mt-1 w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full ${
                invoice.extraction.confidence >= 0.7 
                  ? 'bg-green-500' 
                  : 'bg-yellow-500'
              }`}
              style={{ width: `${invoice.extraction.confidence * 100}%` }}
            />
          </div>
        </div>
      )}
    </Link>
  )
}

export { StatusBadge }
export default InvoiceCard
