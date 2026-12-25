import { apiClient } from './client.js'

export const getCurrentUser = () => apiClient.get('/api/auth/me')

export const registerUser = (payload) => apiClient.post('/api/auth/register', payload)

export const loginUser = (payload) => apiClient.post('/api/auth/login', payload)

export const verifyEmail = (token) => apiClient.post('/api/auth/verify-email', { token })

export const resendVerification = (email) => apiClient.post('/api/auth/resend-verification', { email })

export const forgotPassword = (email) => apiClient.post('/api/auth/forgot-password', { email })

export const resetPassword = (payload) => apiClient.post('/api/auth/reset-password', payload)

export const changePassword = (payload) => apiClient.patch('/api/auth/change-password', payload)

export const logoutUser = () => apiClient.post('/api/auth/logout')
export const logoutAllSessions = () => apiClient.post('/api/auth/logout-all')
