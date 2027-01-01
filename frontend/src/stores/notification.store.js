import { create } from 'zustand'
import {
  getNotifications,
  getUnreadNotificationCount,
  deleteNotification,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../api/notifications.js'

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  isInitialized: false,
  error: null,
  pendingReadIds: {},
  pendingDeleteIds: {},
  isMarkingAll: false,

  fetchUnreadCount: async () => {
    try {
      const response = await getUnreadNotificationCount()
      const serverCount = response.data?.data?.unreadCount ?? 0
      const unreadCount = get().isInitialized
        ? get().notifications.filter((notification) => !notification.isRead).length
        : serverCount
      set({ unreadCount })
      return unreadCount
    } catch (error) {
      set({ error })
      throw error
    }
  },

  fetchNotifications: async () => {
    if (get().isLoading) return

    set({ isLoading: true, error: null })
    try {
      const response = await getNotifications()
      const notifications = response.data?.data ?? []
      set({ notifications, unreadCount: notifications.filter((notification) => !notification.isRead).length, isInitialized: true, isLoading: false, error: null })
      return notifications
    } catch (error) {
      set({ error, isInitialized: true, isLoading: false })
      throw error
    }
  },

  markAsRead: async (notificationId) => {
    const current = get()
    const notification = current.notifications.find((item) => item._id === notificationId)
    if (!notification || notification.isRead || current.pendingReadIds[notificationId] || current.isMarkingAll) return null

    set((state) => ({ pendingReadIds: { ...state.pendingReadIds, [notificationId]: true }, error: null }))
    try {
      const response = await markNotificationAsRead(notificationId)
      set((state) => ({
        notifications: state.notifications.map((item) => item._id === notificationId
          ? { ...item, isRead: true, readAt: response.data?.data?.readAt ?? item.readAt }
          : item),
        unreadCount: state.notifications.filter((item) => !item.isRead && item._id !== notificationId).length,
        pendingReadIds: Object.fromEntries(Object.entries(state.pendingReadIds).filter(([id]) => id !== notificationId)),
      }))
      return response.data
    } catch (error) {
      set((state) => ({ error, pendingReadIds: Object.fromEntries(Object.entries(state.pendingReadIds).filter(([id]) => id !== notificationId)) }))
      throw error
    }
  },

  markAllAsRead: async () => {
    const current = get()
    if (current.isMarkingAll || Object.keys(current.pendingReadIds).length > 0 || !current.notifications.some((notification) => !notification.isRead)) return null

    set({ isMarkingAll: true, error: null })
    try {
      const response = await markAllNotificationsAsRead()
      set((state) => ({
        notifications: state.notifications.map((notification) => ({ ...notification, isRead: true })),
        unreadCount: 0,
        isMarkingAll: false,
      }))
      return response.data
    } catch (error) {
      set({ isMarkingAll: false, error })
      throw error
    }
  },

  deleteNotification: async (notificationId) => {
    const current = get()
    if (!current.notifications.some((notification) => notification._id === notificationId) || current.pendingDeleteIds[notificationId]) return null

    set((state) => ({ pendingDeleteIds: { ...state.pendingDeleteIds, [notificationId]: true }, error: null }))
    try {
      const response = await deleteNotification(notificationId)
      set((state) => {
        const deletedNotification = state.notifications.find((notification) => notification._id === notificationId)
        const notifications = state.notifications.filter((notification) => notification._id !== notificationId)
        return {
          notifications,
          unreadCount: deletedNotification?.isRead
            ? state.unreadCount
            : notifications.filter((notification) => !notification.isRead).length,
          pendingDeleteIds: Object.fromEntries(Object.entries(state.pendingDeleteIds).filter(([id]) => id !== notificationId)),
        }
      })
      return response.data
    } catch (error) {
      set((state) => ({
        error,
        pendingDeleteIds: Object.fromEntries(Object.entries(state.pendingDeleteIds).filter(([id]) => id !== notificationId)),
      }))
      throw error
    }
  },

  reset: () => set({ notifications: [], unreadCount: 0, isLoading: false, isInitialized: false, error: null, pendingReadIds: {}, pendingDeleteIds: {}, isMarkingAll: false }),
}))
