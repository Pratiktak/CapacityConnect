import { apiClient } from './client.js'

export const getAnnouncements = (params) => apiClient.get('/api/announcements', { params })
export const getAnnouncement = (announcementId) => apiClient.get(`/api/announcements/${announcementId}`)
