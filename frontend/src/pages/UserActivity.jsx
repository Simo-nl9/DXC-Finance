import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useAuthContext } from '../hooks/useAuthContext'
import api from '../services/api'
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  DocumentTextIcon,
  UserCircleIcon,
  ClockIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline'

function UserActivity() {
  const { id } = useParams()
  const { user: currentUser } = useAuthContext()
  const [user, setUser] = useState(null)
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchUserActivity()
  }, [id])

  const fetchUserActivity = async () => {
    try {
      setLoading(true)
      setError('')
      const data = await api.getUserActivity(id)
      setUser(data.user)
      setActivities(data.logs || [])
    } catch (err) {
      const status = err?.status ? ` (HTTP ${err.status})` : ''
      const message = err?.data?.error || err?.message || 'Failed to load user activity'
      setError(`${message}${status}`)
    } finally {
      setLoading(false)
    }
  }

  const getActionBadge = (action) => {
    const actionConfig = {
      upload: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-800 dark:text-green-300', label: 'Upload' },
      validate: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-800 dark:text-blue-300', label: 'Validate' },
      lock: { bg: 'bg-purple-100 dark:bg-purple-900/30', text: 'text-purple-800 dark:text-purple-300', label: 'Lock' },
      unlock: { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-800 dark:text-orange-300', label: 'Unlock' },
      delete: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-800 dark:text-red-300', label: 'Delete' },
      view: { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-800 dark:text-gray-300', label: 'View' },
      login: { bg: 'bg-indigo-100 dark:bg-indigo-900/30', text: 'text-indigo-800 dark:text-indigo-300', label: 'Login' },
      logout: { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-800 dark:text-gray-300', label: 'Logout' },
    }
    const config = actionConfig[action] || actionConfig.view
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        {config.label}
      </span>
    )
  }

  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getRoleBadge = (role) => {
    const roleConfig = {
      superadmin: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-800 dark:text-red-300' },
      admin: { bg: 'bg-purple-100 dark:bg-purple-900/30', text: 'text-purple-800 dark:text-purple-300' },
      accountant: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-800 dark:text-blue-300' },
      viewer: { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-800 dark:text-gray-300' },
    }
    const config = roleConfig[role] || roleConfig.viewer
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text} capitalize`}>
        {role}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <ArrowPathIcon className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 text-center">
          <ExclamationCircleIcon className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-red-800 dark:text-red-300 mb-2">Error Loading Activity</h3>
          <p className="text-red-600 dark:text-red-400">{error}</p>
          <Link to="/users" className="mt-4 inline-flex items-center text-blue-600 hover:text-blue-700">
            <ArrowLeftIcon className="h-4 w-4 mr-2" />
            Back to Users
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <Link
          to="/users"
          className="inline-flex items-center text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 mb-4"
        >
          <ArrowLeftIcon className="h-4 w-4 mr-2" />
          Back to Users
        </Link>

        <div className="flex items-center gap-4">
          <div className="flex-shrink-0">
            <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center">
              <UserCircleIcon className="h-10 w-10 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {user?.name || 'Unknown User'}
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {user?.email}
            </p>
            <div className="mt-1 flex items-center gap-2">
              {getRoleBadge(user?.role)}
              {user?.organization?.name && (
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  • {user.organization.name}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Activity List */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-medium text-gray-900 dark:text-white flex items-center gap-2">
            <ClockIcon className="h-5 w-5 text-gray-400" />
            Activity Log
            <span className="ml-2 text-sm font-normal text-gray-500">
              ({activities.length} {activities.length === 1 ? 'entry' : 'entries'})
            </span>
          </h2>
        </div>

        {activities.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <DocumentTextIcon className="h-12 w-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <p className="text-gray-500 dark:text-gray-400">No activity recorded yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {activities.map((activity) => (
              <div key={activity._id} className="px-6 py-4 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {getActionBadge(activity.action)}
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(activity.timestamp)}
                      </span>
                    </div>
                    {activity.entityType === 'invoice' && activity.entityId && (
                      <div className="mt-2">
                        <Link
                          to={`/invoices/${activity.entityId}`}
                          className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          <DocumentTextIcon className="h-4 w-4 mr-1" />
                          View Invoice
                          {activity.note && (
                            <span className="ml-2 text-gray-500 dark:text-gray-400">
                              - {activity.note}
                            </span>
                          )}
                        </Link>
                      </div>
                    )}
                    {activity.entityType === 'user' && (
                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        {activity.note || `User ${activity.action}`}
                      </p>
                    )}
                    {!activity.entityType && activity.note && (
                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        {activity.note}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default UserActivity
