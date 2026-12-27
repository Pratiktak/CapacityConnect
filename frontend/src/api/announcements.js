import { apiClient } from './client.js'

export const getAnnouncements = (params) => apiClient.get('/api/announcements', { params, skipSessionExpiry: true })
export const getAnnouncement = (announcementId) => apiClient.get(`/api/announcements/${announcementId}`, { skipSessionExpiry: true })
