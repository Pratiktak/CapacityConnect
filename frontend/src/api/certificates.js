import { apiClient } from './client.js'

export const verifyCertificate = (certificateId) => apiClient.get(`/api/certificates/verify/${certificateId}`, { skipSessionExpiry: true })
