import { useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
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
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0]
      if (isValidFile(droppedFile)) {
        setFile(droppedFile)
        setError(null)
        setNotice(null)
        setResult(null)
      }
    }
  }, [])

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0]
      if (isValidFile(selectedFile)) {
        setFile(selectedFile)
        setError(null)
        setNotice(null)
        setResult(null)
      }
    }
  }

  const isValidFile = (file) => {
    const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg']
    if (!validTypes.includes(file.type)) {
      setError('Invalid file type. Please upload a PDF, PNG, or JPG file.')
      return false
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('File size exceeds 20MB limit.')
      return false
    }
    return true
  }

  const isValidCsv = (csvFile) => {
    const name = csvFile?.name || ''
    if (!name.toLowerCase().endsWith('.csv')) {
      setCsvError('Invalid file type. Please upload a CSV file.')
      return false
    }
    if (csvFile.size > 10 * 1024 * 1024) {
      setCsvError('CSV file size exceeds 10MB limit.')
      return false
    }
    return true
  }

  const handleCsvPick = () => {
    setCsvError(null)
    csvInputRef.current?.click()
  }

  const handleCsvChange = async (e) => {
    const selected = e.target.files?.[0]
    // allow re-selecting the same file
    e.target.value = ''

    if (!selected) return

    setCsvSummary(null)
    setCsvError(null)
    setNotice(null)

    if (!isValidCsv(selected)) return

    setCsvUploading(true)
    try {
      const res = await api.importInvoicesCsv(selected)
      setCsvSummary(res)
      setNotice(`CSV import completed: ${res.insertedCount} inserted (attempted ${res.attemptedCount}).`)
    } catch (err) {
      setCsvError(err.message || 'CSV import failed')
    } finally {
      setCsvUploading(false)
    }
  }

  const handleUpload = async () => {
    if (!file) return

    setUploading(true)
    setUploadProgress(0)
    setError(null)
    setNotice(null)

    try {
      // Simulate progress (actual progress would require XMLHttpRequest)
      const progressInterval = setInterval(() => {
        setUploadProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval)
            return prev
          }
          return prev + 10
        })
      }, 200)

      const data = await api.uploadInvoice(file)
      
      clearInterval(progressInterval)
      setUploadProgress(100)
      setResult(data)

      if (data?.needsConfirmation) {
        setShowMissingModal(true)
      }
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleClear = () => {
    setFile(null)
    setResult(null)
    setError(null)
    setUploadProgress(0)
    setShowMissingModal(false)
  }

  const formatCurrency = (amount) => {
    if (amount == null) return '—'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: result?.currency || result?.extraction?.data?.currency || 'USD',
    }).format(amount)
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString()
  }

  const getDisplayValue = (key) => {
    if (!result) return undefined
    if (result.needsConfirmation) {
      return result?.extraction?.data?.[key]
    }
    return result?.[key] ?? result?.extraction?.data?.[key]
  }

  const lineItems =
    result?.extraction?.lineItems ||
    result?.extraction?.raw?.lineItems ||
    result?.extraction?.raw?.data?.lineItems ||
    []

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Upload Invoice
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Upload a PDF or image file to extract invoice data
        </p>
      </div>

      {notice && (
        <div className="mb-6 p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-700 dark:text-gray-300 text-sm">
          {notice}
        </div>
      )}

      {csvError && (
        <div className="mb-6 flex items-center gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
          <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
          <span>{csvError}</span>
        </div>
      )}

      {csvSummary && (
        <div className="mb-6 p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-700 dark:text-gray-300 text-sm">
          <div className="font-medium">
            Imported {csvSummary.insertedCount} invoices (attempted {csvSummary.attemptedCount})
          </div>
          {csvSummary.invalidRowCount > 0 && (
            <div className="mt-1">
              Skipped {csvSummary.invalidRowCount} invalid row{csvSummary.invalidRowCount === 1 ? '' : 's'}.
            </div>
          )}
          {csvSummary.errorCount > 0 && (
            <div className="mt-2">
              <div className="font-medium">Some rows failed:</div>
              <ul className="mt-1 list-disc pl-5">
                {(csvSummary.errors || []).slice(0, 5).map((er, idx) => (
                  <li key={idx}>
                    {er.row ? `Row ${er.row}: ` : ''}{er.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Upload Area */}
      {!result && (
        <div className="card mb-6">
          <div
            className={`relative border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              dragActive
                ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                : 'border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            
            <CloudArrowUpIcon className="mx-auto h-12 w-12 text-gray-400" />
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              <span className="font-semibold text-primary-600">
                Click to upload
              </span>{' '}
              or drag and drop
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-500">
              PDF, PNG, or JPG up to 20MB
            </p>
          </div>

          {/* Selected File */}
          {file && (
            <div className="mt-4 flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <div className="flex items-center gap-3">
                <DocumentTextIcon className="h-8 w-8 text-gray-400" />
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {file.name}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
              </div>
              <button
                onClick={handleClear}
                className="p-1 text-gray-400 hover:text-gray-500"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
          )}

          {/* Upload Progress */}
          {uploading && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-400">
                  Processing invoice...
                </span>
                <span className="text-gray-900 dark:text-white">
                  {uploadProgress}%
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="mt-4 flex items-center gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
              <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Upload Button */}
          <div className="mt-6 flex justify-end gap-2">
            <RoleGuard allowedRoles="admin">
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvChange}
                className="hidden"
              />
              <button
                onClick={handleCsvPick}
                disabled={uploading || csvUploading}
                className="btn btn-secondary"
              >
                {csvUploading ? (
                  <>
                    <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                    Importing...
                  </>
                ) : (
                  'Upload from CSV'
                )}
              </button>
            </RoleGuard>
            <button
              onClick={handleUpload}
              disabled={!file || uploading}
              className="btn btn-primary"
            >
              {uploading ? (
                <>
                  <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CloudArrowUpIcon className="h-4 w-4 mr-2" />
                  Upload & Extract
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Extraction Result */}
      {result && (
        <div className="space-y-6">
          {/* Missing Fields Warning Modal */}
          {showMissingModal && result?.needsConfirmation && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
                  Some fields were not detected
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  The following field{(result.missingFields?.length || 0) === 1 ? '' : 's'} could not be detected:
                </p>
                <ul className="mb-6 list-disc pl-5 text-sm text-gray-700 dark:text-gray-300">
                  {(result.missingFields || []).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                  Do you wish to proceed?
                </p>

                {error && (
                  <div className="mb-4 flex items-center gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
                    <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    onClick={async () => {
                      setUploading(true)
                      setError(null)
                      try {
                        await api.cancelUpload(result._id)
                        handleClear()
                        setNotice('Upload canceled.')
                      } catch (err) {
                        setError(err.message || 'Cancel failed')
                      } finally {
                        setUploading(false)
                      }
                    }}
                    disabled={uploading}
                    className="btn btn-danger"
                  >
                    Cancel Upload
                  </button>
                  <button
                    onClick={async () => {
                      setUploading(true)
                      setError(null)
                      try {
                        const confirmed = await api.confirmUpload(result._id)
                        setResult(confirmed)
                        setShowMissingModal(false)
                      } catch (err) {
                        setError(err.message || 'Confirm failed')
                      } finally {
                        setUploading(false)
                      }
                    }}
                    disabled={uploading}
                    className="btn btn-primary"
                  >
                    Continue
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Success / Failure Header */}
          <div className="card">
            {result.status === 'extraction_failed' ? (
              <div className="flex items-center gap-3">
                <ExclamationTriangleIcon className="h-8 w-8 text-orange-500" />
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Extraction Failed
                  </h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {result.extractionError || 'Could not extract data from the invoice. You can retry or edit manually.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <CheckCircleIcon className="h-8 w-8 text-green-500" />
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Invoice Uploaded Successfully
                  </h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Extraction completed with{' '}
                    {Math.round((result.extraction?.confidence || 0) * 100)}%
                    confidence
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Extracted Fields */}
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Extracted Data
            </h3>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <dt className="text-sm text-gray-500 dark:text-gray-400">
                  Invoice Number
                </dt>
                <dd className="text-sm font-medium text-gray-900 dark:text-white">
                  {getDisplayValue('invoiceNumber') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500 dark:text-gray-400">
                  Supplier
                </dt>
                <dd className="text-sm font-medium text-gray-900 dark:text-white">
                  {getDisplayValue('supplierName') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500 dark:text-gray-400">
                  Invoice Date
                </dt>
                <dd className="text-sm font-medium text-gray-900 dark:text-white">
                  {formatDate(getDisplayValue('dateIssued'))}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500 dark:text-gray-400">
                  Due Date
                </dt>
                <dd className="text-sm font-medium text-gray-900 dark:text-white">
                  {formatDate(getDisplayValue('dueDate'))}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500 dark:text-gray-400">
                  Total Amount
                </dt>
                <dd className="text-lg font-semibold text-gray-900 dark:text-white">
                  {formatCurrency(getDisplayValue('amountTotal'))}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500 dark:text-gray-400">
                  Currency
                </dt>
                <dd className="text-sm font-medium text-gray-900 dark:text-white">
                  {getDisplayValue('currency') || 'USD'}
                </dd>
              </div>
            </dl>

            {/* Line Items */}
            {lineItems.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-2">
                  Line Items
                </h4>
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
                      {lineItems.map((item, idx) => (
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
          </div>

          {/* Anomalies */}
          {result.anomalies?.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                <ExclamationTriangleIcon className="h-5 w-5 text-yellow-500" />
                Anomalies Detected
              </h3>
              <div className="space-y-3">
                {result.anomalies.map((anomaly, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
                  >
                    <AnomalyBadge anomaly={anomaly} />
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {anomaly.type}
                      </p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {anomaly.message}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-between">
            <button onClick={handleClear} className="btn btn-secondary">
              Upload Another
            </button>
            <div className="flex gap-3">
              {result.status === 'extraction_failed' && (
                <button
                  onClick={async () => {
                    setUploading(true)
                    setError(null)
                    try {
                      const retried = await api.retryExtraction(result._id)
                      setResult(retried)
                    } catch (err) {
                      setError(err.message || 'Retry failed')
                    } finally {
                      setUploading(false)
                    }
                  }}
                  disabled={uploading}
                  className="btn btn-primary"
                >
                  {uploading ? (
                    <>
                      <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                      Retrying...
                    </>
                  ) : (
                    <>
                      <ArrowPathIcon className="h-4 w-4 mr-2" />
                      Retry Extraction
                    </>
                  )}
                </button>
              )}
              {result?.needsConfirmation && (
                <button
                  onClick={() => setShowMissingModal(true)}
                  className="btn btn-secondary"
                >
                  Review Missing Fields
                </button>
              )}
              <button
                onClick={() => navigate(`/invoices/${result._id}`)}
                className="btn btn-primary"
              >
                View Invoice Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Upload
