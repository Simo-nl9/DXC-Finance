import { useState, useEffect } from 'react'
import { useSignup } from '../hooks/useSignup'
import { Link } from 'react-router-dom'
import api from '../services/api'
import {
  EnvelopeIcon,
  LockClosedIcon,
  UserIcon,
  ExclamationCircleIcon,
  InformationCircleIcon,
  BuildingOfficeIcon,
  GlobeAltIcon,
  PhoneIcon,
  MapPinIcon,
} from '@heroicons/react/24/outline'

const Signup = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [isFirstUser, setIsFirstUser] = useState(null)
  
  // Organization fields
  const [orgName, setOrgName] = useState('')
  const [orgDescription, setOrgDescription] = useState('')
  const [orgWebsite, setOrgWebsite] = useState('')
  const [orgPhone, setOrgPhone] = useState('')
  const [orgAddress, setOrgAddress] = useState('')
  
  const { signup, error, isLoading } = useSignup()

  // Check if this is first user (will become superadmin)
  useEffect(() => {
    const checkFirstUser = async () => {
      try {
        // Try to get users - if auth required, we know there are users
        const response = await fetch('/api/auth/users')
        if (response.status === 401) {
          // Need to check via a different method - try login endpoint
          setIsFirstUser(false)
        } else if (response.ok) {
          const users = await response.json()
          setIsFirstUser(users.length === 0)
        }
      } catch {
        // Assume not first user
        setIsFirstUser(false)
      }
    }
    // For now, we'll show org fields for all (backend handles first user logic)
    setIsFirstUser(false)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    const userData = { email, password, name }
    
    // Only include org data if not first user
    const orgData = isFirstUser ? null : {
      name: orgName,
      description: orgDescription,
      website: orgWebsite,
      phone: orgPhone,
      address: orgAddress,
    }
    
    await signup(userData, orgData)
  }

  return (
    <div className="min-h-[calc(100dvh-80px)] flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4 sm:px-6 lg:px-8 py-8">
      <div className="max-w-lg w-full space-y-6">
        <div>
          <h2 className="text-center text-3xl font-extrabold text-gray-900 dark:text-white">
            Create your account
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
            Finance Mini-ERP
          </p>
        </div>

        <form className="mt-4 space-y-6" onSubmit={handleSubmit}>
          <div className="card">
            <div className="mb-4 flex items-start gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg text-blue-700 dark:text-blue-400 text-sm">
              <InformationCircleIcon className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <span>
                Sign up to create your organization and become its administrator.
                You'll be able to add users to your organization after registration.
              </span>
            </div>

            {/* User Information */}
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Your Information
            </h3>
            <div className="space-y-4">
              <div>
                <label htmlFor="name" className="label">
                  Full Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <UserIcon className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="input pl-10"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="email" className="label">
                  Email address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <EnvelopeIcon className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="input pl-10"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="label">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <LockClosedIcon className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="input pl-10"
                    placeholder="••••••••"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Must be at least 8 characters with uppercase, lowercase, number, and symbol.
                </p>
              </div>
            </div>

            {/* Organization Information - shown for all except first user */}
            {isFirstUser === false && (
              <>
                <hr className="my-6 border-gray-200 dark:border-gray-700" />
                <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  Organization Information
                </h3>
                <div className="space-y-4">
                  <div>
                    <label htmlFor="orgName" className="label">
                      Organization Name *
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <BuildingOfficeIcon className="h-5 w-5 text-gray-400" />
                      </div>
                      <input
                        id="orgName"
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        required
                        className="input pl-10"
                        placeholder="Acme Corporation"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="orgDescription" className="label">
                      Description
                    </label>
                    <textarea
                      id="orgDescription"
                      value={orgDescription}
                      onChange={(e) => setOrgDescription(e.target.value)}
                      className="input"
                      rows="2"
                      placeholder="Brief description of your organization..."
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="orgWebsite" className="label">
                        Website
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <GlobeAltIcon className="h-5 w-5 text-gray-400" />
                        </div>
                        <input
                          id="orgWebsite"
                          type="url"
                          value={orgWebsite}
                          onChange={(e) => setOrgWebsite(e.target.value)}
                          className="input pl-10"
                          placeholder="https://example.com"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="orgPhone" className="label">
                        Phone
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <PhoneIcon className="h-5 w-5 text-gray-400" />
                        </div>
                        <input
                          id="orgPhone"
                          type="tel"
                          value={orgPhone}
                          onChange={(e) => setOrgPhone(e.target.value)}
                          className="input pl-10"
                          placeholder="+1 234 567 890"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="orgAddress" className="label">
                      Address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <MapPinIcon className="h-5 w-5 text-gray-400" />
                      </div>
                      <input
                        id="orgAddress"
                        type="text"
                        value={orgAddress}
                        onChange={(e) => setOrgAddress(e.target.value)}
                        className="input pl-10"
                        placeholder="123 Business St, City, Country"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="mt-4 flex items-center gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
                <ExclamationCircleIcon className="h-5 w-5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-6 w-full btn btn-primary"
            >
              {isLoading ? 'Creating account...' : 'Sign up'}
            </button>
          </div>
        </form>

        <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
          Already have an account?{' '}
          <Link to="/login" className="text-primary-600 hover:text-primary-500 font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}

export default Signup