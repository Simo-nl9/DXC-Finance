import {
  ExclamationTriangleIcon,
  InformationCircleIcon,
  XCircleIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline'

const severityConfig = {
  info: {
    bg: 'bg-blue-100 dark:bg-blue-900',
    text: 'text-blue-800 dark:text-blue-200',
    icon: InformationCircleIcon,
  },
  warn: {
    bg: 'bg-yellow-100 dark:bg-yellow-900',
    text: 'text-yellow-800 dark:text-yellow-200',
    icon: ExclamationTriangleIcon,
  },
  block: {
    bg: 'bg-red-100 dark:bg-red-900',
    text: 'text-red-800 dark:text-red-200',
    icon: XCircleIcon,
  },
}

const typeLabels = {
  duplicate: 'Duplicate',
  period: 'Period Issue',
  amount: 'Unusual Amount',
  confidence: 'Low Confidence',
}

const AnomalyBadge = ({ anomaly, showMessage = false, onAcknowledge }) => {
  const config = severityConfig[anomaly.severity] || severityConfig.info
  const Icon = config.icon
  const isAcknowledged = !!anomaly.acknowledgedBy

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
        isAcknowledged
          ? 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
          : `${config.bg} ${config.text}`
      }`}
      title={anomaly.message}
    >
      {isAcknowledged ? (
        <CheckCircleIcon className="h-3.5 w-3.5" />
      ) : (
        <Icon className="h-3.5 w-3.5" />
      )}
      <span>{typeLabels[anomaly.type] || anomaly.type}</span>
      {showMessage && (
        <span className="ml-1 max-w-xs truncate">{anomaly.message}</span>
      )}
      {onAcknowledge && !isAcknowledged && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onAcknowledge(anomaly._id)
          }}
          className="ml-1 hover:underline text-xs"
        >
          Ack
        </button>
      )}
    </div>
  )
}

export const AnomalyList = ({ anomalies, onAcknowledge, userRole }) => {
  if (!anomalies || anomalies.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">No anomalies detected</p>
    )
  }

  const canAcknowledge = userRole === 'accountant' || userRole === 'admin'

  return (
    <div className="space-y-2">
      {anomalies.map((anomaly, index) => (
        <div
          key={anomaly._id || index}
          className={`p-3 rounded-lg ${
            anomaly.acknowledgedBy
              ? 'bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700'
              : severityConfig[anomaly.severity]?.bg || 'bg-gray-100'
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <AnomalyBadge anomaly={anomaly} />
                {anomaly.acknowledgedBy && (
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    (Acknowledged)
                  </span>
                )}
              </div>
              <p className={`mt-1 text-sm ${
                anomaly.acknowledgedBy 
                  ? 'text-gray-500 dark:text-gray-400' 
                  : severityConfig[anomaly.severity]?.text || 'text-gray-700'
              }`}>
                {anomaly.message}
              </p>
            </div>
            {canAcknowledge && !anomaly.acknowledgedBy && onAcknowledge && (
              <button
                onClick={() => onAcknowledge(anomaly._id)}
                className="ml-2 px-3 py-1 text-xs font-medium text-white bg-primary-600 hover:bg-primary-700 rounded"
              >
                Acknowledge
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export default AnomalyBadge
