import { useState } from 'react'
import { useAuthContext } from './useAuthContext'
import api from '../services/api'

export const useSignup = () => {
  const [error, setError] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const { dispatch } = useAuthContext()

  // Register organization with admin (public signup)
  const signup = async (userData, organizationData = null) => {
    setIsLoading(true)
    setError(null)

    try {
      const payload = {
        email: userData.email,
        password: userData.password,
        name: userData.name,
      }

      // Add organization data if provided
      if (organizationData) {
        payload.organizationName = organizationData.name
        payload.organizationDescription = organizationData.description
        payload.organizationWebsite = organizationData.website
        payload.organizationAddress = organizationData.address
        payload.organizationPhone = organizationData.phone
      }

      const json = await api.registerOrganization(payload)
      
      // Save and login (always returns token)
      if (json.token) {
        localStorage.setItem('user', JSON.stringify(json))
        dispatch({ type: 'LOGIN', payload: json })
      }

      setIsLoading(false)
      return json
    } catch (err) {
      setIsLoading(false)
      setError(err.message || 'Signup failed')
      return null
    }
  }

  return { signup, isLoading, error }
}