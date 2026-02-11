import { useState, useEffect } from 'react'
import { useAuthContext } from '../hooks/useAuthContext'
import { useNavigate, Link } from 'react-router-dom'
import api from '../services/api'
import {
  UserIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  PencilIcon,
  TrashIcon,
  PlusIcon,
  XMarkIcon,
  CheckIcon,
  ExclamationCircleIcon,
  EyeIcon,
} from '@heroicons/react/24/outline'

const roleConfig = {
  superadmin: {
    color: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
    label: 'Super Admin',
  },
  admin: {
    color: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
    label: 'Admin',
  },
  accountant: {
    color: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    label: 'Accountant',
  },
  viewer: {
    color: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
    label: 'Viewer',
  },
}

const Users = () => {
  const { user: currentUser } = useAuthContext()
  const navigate = useNavigate()
  
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'accountant',
  })

  useEffect(() => {
    // Redirect non-admin users
    if (currentUser && !['admin', 'superadmin'].includes(currentUser.role)) {
      navigate('/')
      return
    }
    fetchUsers()
  }, [currentUser, navigate])

  const fetchUsers = async () => {
    try {
      const data = await api.listUsers()
      setUsers(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddUser = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    
    try {
      await api.register(newUser.email, newUser.password, newUser.name, newUser.role)
      setShowAddModal(false)
      setNewUser({ name: '', email: '', password: '', role: 'accountant' })
      await fetchUsers()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateRole = async (userId, newRole) => {
    try {
      await api.updateUserRole(userId, newRole)
      setEditingUser(null)
      await fetchUsers()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDeleteUser = async (userId) => {
    try {
      await api.deleteUser(userId)
      setDeleteConfirm(null)
      await fetchUsers()
    } catch (err) {
      setError(err.message)
    }
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString()
  }

  // Get available roles based on current user
  const getAvailableRoles = () => {
    // Superadmin and admin can assign these roles
    return ['admin', 'accountant', 'viewer']
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <ArrowPathIcon className="h-8 w-8 text-gray-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            User Management
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Manage users and their roles
            {currentUser?.organization && ` for ${currentUser.organization.name}`}
          </p>
        </div>
        {currentUser?.role !== 'superadmin' && (
          <button
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary"
          >
            <PlusIcon className="h-4 w-4 mr-2" />
            Add User
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-center gap-2 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400">
          <ExclamationCircleIcon className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-red-500 hover:text-red-700"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Users Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Joined
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {users.map((user) => (
                <tr key={user._id} className={!user.isActive ? 'opacity-50' : ''}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="flex-shrink-0 h-10 w-10">
                        <div className="h-10 w-10 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                          <UserIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                        </div>
                      </div>
                      <div className="ml-4">
                        <Link 
                          to={`/users/${user._id}/activity`}
                          className="text-sm font-medium text-gray-900 dark:text-white hover:text-primary-600 dark:hover:text-primary-400"
                        >
                          {user.name}
                        </Link>
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          {user.email}
                        </div>
                        {!user.isActive && (
                          <span className="text-xs text-red-500">Deactivated</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {editingUser === user._id ? (
                      <div className="flex items-center gap-2">
                        <select
                          defaultValue={user.role}
                          onChange={(e) => handleUpdateRole(user._id, e.target.value)}
                          className="input text-sm py-1"
                        >
                          {getAvailableRoles().map((role) => (
                            <option key={role} value={role}>
                              {roleConfig[role]?.label || role}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => setEditingUser(null)}
                          className="p-1 text-gray-400 hover:text-gray-600"
                        >
                          <XMarkIcon className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          roleConfig[user.role]?.color || roleConfig.accountant.color
                        }`}
                      >
                        <ShieldCheckIcon className="h-3 w-3 mr-1" />
                        {roleConfig[user.role]?.label || user.role}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {formatDate(user.createdAt)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex items-center justify-end gap-2">
                      {/* View activity button */}
                      <Link
                        to={`/users/${user._id}/activity`}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                        title="View activity"
                      >
                        <EyeIcon className="h-4 w-4" />
                      </Link>
                      
                      {/* Edit and Delete buttons - not for superadmin users or self */}
                      {user._id !== currentUser._id && user.role !== 'superadmin' && editingUser !== user._id && (
                        <>
                          <button
                            onClick={() => setEditingUser(user._id)}
                            className="text-primary-600 hover:text-primary-900 dark:hover:text-primary-400"
                            title="Edit role"
                          >
                            <PencilIcon className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(user._id)}
                            className="text-red-600 hover:text-red-900 dark:hover:text-red-400"
                            title="Delete user"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </>
                      )}
                      {user._id === currentUser._id && (
                        <span className="text-xs text-gray-400">(You)</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Legend */}
      <div className="mt-6 card">
        <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
          Role Permissions
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
          {currentUser?.role === 'superadmin' && (
            <div>
              <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${roleConfig.superadmin.color}`}>
                Super Admin
              </span>
              <ul className="mt-2 text-gray-600 dark:text-gray-400 space-y-1">
                <li>• Manage all organizations</li>
                <li>• Access all invoices</li>
                <li>• Create organization admins</li>
                <li>• Full system access</li>
              </ul>
            </div>
          )}
          <div>
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${roleConfig.admin.color}`}>
              Admin
            </span>
            <ul className="mt-2 text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Manage org users & roles</li>
              <li>• All invoice actions</li>
              <li>• View audit logs</li>
              <li>• Lock invoices</li>
            </ul>
          </div>
          <div>
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${roleConfig.accountant.color}`}>
              Accountant
            </span>
            <ul className="mt-2 text-gray-600 dark:text-gray-400 space-y-1">
              <li>• Upload invoices</li>
              <li>• Review & edit</li>
              <li>• Approve & post</li>
              <li>• Acknowledge anomalies</li>
            </ul>
          </div>
          <div>
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${roleConfig.viewer.color}`}>
              Viewer
            </span>
            <ul className="mt-2 text-gray-600 dark:text-gray-400 space-y-1">
              <li>• View dashboard</li>
              <li>• View invoices</li>
              <li>• Read-only access</li>
              <li>• No modifications</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                Add New User
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-500"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddUser} className="space-y-4">
              <div>
                <label className="label">Full Name</label>
                <input
                  type="text"
                  value={newUser.name}
                  onChange={(e) =>
                    setNewUser({ ...newUser, name: e.target.value })
                  }
                  required
                  className="input"
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label className="label">Email Address</label>
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) =>
                    setNewUser({ ...newUser, email: e.target.value })
                  }
                  required
                  className="input"
                  placeholder="john@example.com"
                />
              </div>

              <div>
                <label className="label">Password</label>
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(e) =>
                    setNewUser({ ...newUser, password: e.target.value })
                  }
                  required
                  className="input"
                  placeholder="••••••••"
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Min 8 chars with uppercase, lowercase, number & symbol
                </p>
              </div>

              <div>
                <label className="label">Role</label>
                <select
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({ ...newUser, role: e.target.value })
                  }
                  className="input"
                >
                  {getAvailableRoles().map((role) => (
                    <option key={role} value={role}>
                      {roleConfig[role]?.label || role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary"
                >
                  {saving ? (
                    <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <CheckIcon className="h-4 w-4 mr-2" />
                  )}
                  Add User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-sm mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                <ExclamationCircleIcon className="h-6 w-6 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                Delete User
              </h3>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
              Are you sure you want to delete this user? This action will deactivate their account.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteUser(deleteConfirm)}
                className="btn bg-red-600 hover:bg-red-700 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Users
