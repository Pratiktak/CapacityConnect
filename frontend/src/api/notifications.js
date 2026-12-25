import { apiClient } from './client.js'

export const getNotifications = () => apiClient.get('/api/notifications')

export const getUnreadNotificationCount = () => apiClient.get('/api/notifications/unread-count')

export const markNotificationAsRead = (notificationId) => apiClient.patch(`/api/notifications/${notificationId}/read`)

export const markAllNotificationsAsRead = () => apiClient.patch('/api/notifications/read-all')

export const deleteNotification = (notificationId) => apiClient.delete(`/api/notifications/${notificationId}`)
