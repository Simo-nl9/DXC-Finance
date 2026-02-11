import { useState } from 'react'
import { useAuthContext } from './useAuthContext'
import api from '../services/api'

export const useLogin = () => {
  const [error, setError] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const { dispatch } = useAuthContext()

  const login = async (email, password) => {
    setIsLoading(true)
    setError(null)

    try {
      const json = await api.login(email, password)
      
      // save the user to local storage
      localStorage.setItem('user', JSON.stringify(json))

      // update the auth context
      dispatch({ type: 'LOGIN', payload: json })

      setIsLoading(false)
      return json
    } catch (err) {
      setIsLoading(false)
      setError(err.message || 'Login failed')
      return null
    }
  }

  return { login, isLoading, error }
}