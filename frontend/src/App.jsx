import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuthContext } from './hooks/useAuthContext'

// Layout
import Navbar from './components/navbar'

// Pages
import Home from './pages/Home'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Upload from './pages/Upload'
import InvoiceDetail from './pages/InvoiceDetail'
import Users from './pages/Users'
import UserActivity from './pages/UserActivity'
import Statistics from './pages/Statistics'

// Loading spinner component
const LoadingSpinner = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
  </div>
)

// Protected route wrapper
const ProtectedRoute = ({ children }) => {
  const { user, isLoading } = useAuthContext()
  
  if (isLoading) {
    return <LoadingSpinner />
  }
  
  if (!user) {
    return <Navigate to="/login" replace />
  }
  
  return children
}

// Admin-only route wrapper (superadmin and admin)
const AdminRoute = ({ children }) => {
  const { user, isLoading } = useAuthContext()
  
  if (isLoading) {
    return <LoadingSpinner />
  }
  
  if (!user) {
    return <Navigate to="/login" replace />
  }
  
  if (user.role !== 'admin' && user.role !== 'superadmin') {
    return <Navigate to="/" replace />
  }
  
  return children
}

// Non-viewer route wrapper (blocks viewer role from modifying data)
const ModifyRoute = ({ children }) => {
  const { user, isLoading } = useAuthContext()
  
  if (isLoading) {
    return <LoadingSpinner />
  }
  
  if (!user) {
    return <Navigate to="/login" replace />
  }
  
  if (user.role === 'viewer' || user.role === 'superadmin') {
    return <Navigate to="/" replace />
  }
  
  return children
}

// Public route (redirect if logged in)
const PublicRoute = ({ children }) => {
  const { user, isLoading } = useAuthContext()
  
  if (isLoading) {
    return <LoadingSpinner />
  }
  
  if (user) {
    return <Navigate to="/" replace />
  }
  
  return children
}

function App() {
  const { isLoading } = useAuthContext()

  if (isLoading) {
    return <LoadingSpinner />
  }

  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}

function AppShell() {
  return (
    <div className="App min-h-screen bg-gray-50 dark:bg-gray-900">
      <Navbar />
      <main>
        <Routes>
          {/* Public routes */}
          <Route
            path="/login"
            element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicRoute>
                <Signup />
              </PublicRoute>
            }
          />

          {/* Protected routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Home />
              </ProtectedRoute>
            }
          />
          <Route
            path="/upload"
            element={
              <ModifyRoute>
                <Upload />
              </ModifyRoute>
            }
          />
          <Route
            path="/statistics"
            element={
              <ModifyRoute>
                <Statistics />
              </ModifyRoute>
            }
          />
          <Route
            path="/invoices/:id"
            element={
              <ProtectedRoute>
                <InvoiceDetail />
              </ProtectedRoute>
            }
          />

          {/* Admin-only routes */}
          <Route
            path="/users"
            element={
              <AdminRoute>
                <Users />
              </AdminRoute>
            }
          />
          <Route
            path="/users/:id/activity"
            element={
              <AdminRoute>
                <UserActivity />
              </AdminRoute>
            }
          />

          {/* Catch all - redirect to home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
