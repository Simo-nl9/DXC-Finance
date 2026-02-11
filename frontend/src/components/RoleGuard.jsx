import { useAuthContext } from '../hooks/useAuthContext'

/**
 * RoleGuard component for conditional rendering based on user role
 * 
 * @param {Object} props
 * @param {string|string[]} props.allowedRoles - Role(s) allowed to view children
 * @param {React.ReactNode} props.children - Content to render if allowed
 * @param {React.ReactNode} props.fallback - Optional fallback content if not allowed
 */
const RoleGuard = ({ allowedRoles, children, fallback = null }) => {
  const { user } = useAuthContext()

  if (!user) {
    return fallback
  }

  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]
  
  if (!roles.includes(user.role)) {
    return fallback
  }

  return children
}

export default RoleGuard
