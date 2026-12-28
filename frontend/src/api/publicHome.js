import { apiClient } from './client.js'

export const getPublicHome = () => apiClient.get('/api/public/home', { skipSessionExpiry: true })
