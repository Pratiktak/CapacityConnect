import { apiClient } from './client.js'

export const getCurrentUser = (config = {}) => apiClient.get('/api/auth/me', {
  ...config,
  timeout: config.timeout ?? 8000,
})
export const startGoogleOAuth = (role) => `/api/auth/oauth/google/start${role ? `?role=${encodeURIComponent(role)}` : ''}`
export const startGitHubOAuth = (role) => `/api/auth/oauth/github/start${role ? `?role=${encodeURIComponent(role)}` : ''}`

export const registerUser = (payload) => apiClient.post('/api/auth/register', payload, { skipSessionExpiry: true })

export const loginUser = (payload) => apiClient.post('/api/auth/login', payload, { skipSessionExpiry: true })

export const verifyEmail = (token) => apiClient.post('/api/auth/verify-email', { token }, { skipSessionExpiry: true })

export const resendVerification = (email) => apiClient.post('/api/auth/resend-verification', { email }, { skipSessionExpiry: true })

export const forgotPassword = (email) => apiClient.post('/api/auth/forgot-password', { email }, { skipSessionExpiry: true })

export const resetPassword = (payload) => apiClient.post('/api/auth/reset-password', payload, { skipSessionExpiry: true })

export const changePassword = (payload) => apiClient.patch('/api/auth/change-password', payload)

export const logoutUser = () => apiClient.post('/api/auth/logout')
export const logoutAllSessions = () => apiClient.post('/api/auth/logout-all')
