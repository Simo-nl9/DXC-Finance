import { createContext, useReducer, useEffect } from 'react'
import api from '../services/api'

export const AuthContext = createContext()

export const authReducer = (state, action) => {
  switch (action.type) {
    case 'LOGIN':
      return { user: action.payload, isLoading: false }
    case 'LOGOUT':
      return { user: null, isLoading: false }
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload }
    default:
      return state
  }
}

export const AuthContextProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, { 
    user: null,
    isLoading: true
  })

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('user'))
    if (user) {
      dispatch({ type: 'LOGIN', payload: user }) 
    } else {
      dispatch({ type: 'SET_LOADING', payload: false })
    }

    // Handle 401 Unauthorized errors from API
    api.setUnauthorizedCallback(() => {
      localStorage.removeItem('user')
      dispatch({ type: 'LOGOUT' })
    })

    // Handle logout from other tabs
    const handleStorageChange = (e) => {
      if (e.key === 'user' && !e.newValue) {
        dispatch({ type: 'LOGOUT' })
      }
    }

    window.addEventListener('storage', handleStorageChange)

    return () => {
      window.removeEventListener('storage', handleStorageChange)
      api.setUnauthorizedCallback(null) 
    }
  }, [])
  
  return (
    <AuthContext.Provider value={{ ...state, dispatch }}>
      { children }
    </AuthContext.Provider>
  )
}

export default AuthContextProvider