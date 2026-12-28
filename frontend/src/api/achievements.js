import { apiClient } from './client.js'

export const getPublicAchievements = ({ page = 1, limit = 9 } = {}) => (
  apiClient.get('/api/achievements', { params: { page, limit }, skipSessionExpiry: true })
)

export const getPublicAchievement = (achievementId) => apiClient.get(`/api/achievements/${achievementId}`, { skipSessionExpiry: true })
