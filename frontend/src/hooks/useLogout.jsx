import { useAuthContext } from './useAuthContext'
import api from '../services/api'

export const useLogout = () => {
  const { dispatch } = useAuthContext()

  const logout = async () => {
    try {
      await api.logout()
    } catch (err) {
      // Ignore errors on logout
    }
    
    // remove user from storage
    localStorage.removeItem('user')

    // dispatch logout action
    dispatch({ type: 'LOGOUT' })
  }

  return { logout }
}