// In development, requests are proxied through Vite
// In production, use the VITE_API_URL environment variable
const API_URL = import.meta.env.VITE_API_URL || ''

class ApiClient {
  constructor() {
    this.baseUrl = API_URL
    this.onUnauthorized = null
  }

  setUnauthorizedCallback(callback) {
    this.onUnauthorized = callback
  }

  getToken() {
    const user = JSON.parse(localStorage.getItem('user'))
    return user?.token
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`
    const token = this.getToken()
    
    const headers = {
      ...options.headers,
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
    }

    const response = await fetch(url, {
      ...options,
      headers,
    })

    const data = await response.json().catch(() => null)

    if (!response.ok) {
      if (response.status === 401 && this.onUnauthorized) {
        this.onUnauthorized()
      }
      
      const error = new Error(data?.error || 'Request failed')
      error.status = response.status
      error.data = data
      throw error
    }

    return data
  }

  async download(endpoint, params = {}) {
    const query = new URLSearchParams(params).toString()
    const url = `${this.baseUrl}${endpoint}${query ? `?${query}` : ''}`
    const token = this.getToken()

    const headers = {}
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    const response = await fetch(url, { headers })
    if (!response.ok) {
      const data = await response.json().catch(() => null)
      if (response.status === 401 && this.onUnauthorized) {
        this.onUnauthorized()
      }
      const error = new Error(data?.error || 'Request failed')
      error.status = response.status
      error.data = data
      throw error
    }

    const blob = await response.blob()
    const cd = response.headers.get('Content-Disposition') || ''
    const match = /filename="?([^";]+)"?/i.exec(cd)
    const filename = match?.[1] || 'export.csv'

    return { blob, filename }
  }

  // Auth endpoints
  async login(email, password) {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  }

  // Register organization with admin (public signup)
  async registerOrganization(data) {
    return this.request('/api/auth/register-organization', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  // Register user within organization (admin only)
  async register(email, password, name, role, organizationId = null) {
    const body = { email, password, name, role }
    if (organizationId) body.organizationId = organizationId
    return this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  async logout() {
    return this.request('/api/auth/logout', {
      method: 'POST',
    })
  }

  async getMe() {
    return this.request('/api/auth/me')
  }

  async listUsers(organizationId = null) {
    const params = organizationId ? `?organizationId=${organizationId}` : ''
    return this.request(`/api/auth/users${params}`)
  }

  async getUsers(organizationId = null) {
    return this.listUsers(organizationId)
  }

  async updateUserRole(userId, role) {
    return this.request(`/api/auth/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    })
  }

  async deleteUser(userId) {
    return this.request(`/api/auth/users/${userId}`, {
      method: 'DELETE',
    })
  }

  async getUserActivity(userId, params = {}) {
    const query = new URLSearchParams(params).toString()
    return this.request(`/api/auth/users/${userId}/activity${query ? `?${query}` : ''}`)
  }

  // Organization endpoints
  async listOrganizations() {
    return this.request('/api/auth/organizations')
  }

  async getOrganization(id) {
    return this.request(`/api/auth/organizations/${id}`)
  }

  async updateOrganization(id, data) {
    return this.request(`/api/auth/organizations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async uploadOrganizationIcon(id, file) {
    const formData = new FormData()
    formData.append('icon', file)
    return this.request(`/api/auth/organizations/${id}/icon`, {
      method: 'POST',
      body: formData,
    })
  }

  // Invoice endpoints
  async uploadInvoice(file) {
    const formData = new FormData()
    formData.append('file', file)
    
    return this.request('/api/invoices/upload', {
      method: 'POST',
      body: formData,
    })
  }

  async importInvoicesCsv(file) {
    const formData = new FormData()
    formData.append('file', file)

    return this.request('/api/invoices/import-csv', {
      method: 'POST',
      body: formData,
    })
  }

  async exportInvoicesCsv(params = {}) {
    return this.download('/api/invoices/export-csv', params)
  }

  async getInvoices(params = {}) {
    const query = new URLSearchParams(params).toString()
    return this.request(`/api/invoices${query ? `?${query}` : ''}`)
  }

  async getInvoice(id) {
    return this.request(`/api/invoices/${id}`)
  }

  async updateInvoice(id, data) {
    return this.request(`/api/invoices/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  async approveInvoice(id) {
    return this.request(`/api/invoices/${id}/approve`, {
      method: 'POST',
    })
  }

  async rejectInvoice(id, note) {
    return this.request(`/api/invoices/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  }

  async postInvoice(id) {
    return this.request(`/api/invoices/${id}/post`, {
      method: 'POST',
    })
  }

  async lockInvoice(id) {
    return this.request(`/api/invoices/${id}/lock`, {
      method: 'POST',
    })
  }

  async acknowledgeAnomaly(invoiceId, anomalyId, note) {
    return this.request(`/api/invoices/${invoiceId}/ack-anomaly/${anomalyId}`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  }

  async deleteInvoice(id) {
    return this.request(`/api/invoices/${id}`, {
      method: 'DELETE',
    })
  }

  async retryExtraction(id) {
    return this.request(`/api/invoices/${id}/retry-extraction`, {
      method: 'POST',
    })
  }

  async confirmUpload(id) {
    return this.request(`/api/invoices/${id}/confirm-upload`, {
      method: 'POST',
    })
  }

  async cancelUpload(id) {
    return this.request(`/api/invoices/${id}/cancel-upload`, {
      method: 'POST',
    })
  }

  async getExchangeRates() {
    return this.request('/api/invoices/exchange-rates')
  }

  async getInvoiceAuditTrail(id) {
    return this.request(`/api/invoices/${id}/audit`)
  }

  // Invoice statistics (approved invoices only)
  async getInvoiceStats(params = {}) {
    const query = new URLSearchParams(params).toString()
    return this.request(`/api/invoices/stats${query ? `?${query}` : ''}`)
  }

  async getInvoiceStatsSuppliers(params = {}) {
    const query = new URLSearchParams(params).toString()
    return this.request(`/api/invoices/stats/suppliers${query ? `?${query}` : ''}`)
  }

  // Vendor endpoints
  async getVendors(params = {}) {
    const query = new URLSearchParams(params).toString()
    return this.request(`/api/vendors${query ? `?${query}` : ''}`)
  }

  async getVendor(id) {
    return this.request(`/api/vendors/${id}`)
  }

  async createVendor(data) {
    return this.request('/api/vendors', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async updateVendor(id, data) {
    return this.request(`/api/vendors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  // Audit endpoints
  async getAuditLogs(params = {}) {
    const query = new URLSearchParams(params).toString()
    return this.request(`/api/audit${query ? `?${query}` : ''}`)
  }
}

export const api = new ApiClient()
export default api
