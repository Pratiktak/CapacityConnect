import { create } from 'zustand'
import {
  changePassword as changePasswordRequest,
  getCurrentUser,
  loginUser,
  logoutAllSessions as logoutAllSessionsRequest,
  logoutUser,
} from '../api/auth.js'
import { registerAuthSessionHandler } from '../api/client.js'

let sessionInitializationPromise
let sessionRefreshPromise
let lastSessionRefreshAt = 0

const unauthenticatedState = {
  user: null,
  status: 'unauthenticated',
  sessionEndedMessage: null,
}

const sessionEndedMessage = 'Your session has ended. Please log in again.'

export const useAuthStore = create((set, get) => ({
  user: null,
  status: 'loading',
  isLoading: false,
  isInitialized: false,
  error: null,
  sessionEndedMessage: null,

  initializeSession: () => {
    if (get().isInitialized) {
      return Promise.resolve(get().user)
    }

    if (sessionInitializationPromise) {
      return sessionInitializationPromise
    }

    sessionInitializationPromise = getCurrentUser({ skipSessionExpiry: true })
      .then((response) => {
        const user = response.data?.user ?? null
        set({ user, status: 'authenticated', isInitialized: true, error: null, sessionEndedMessage: null })
        return user
      })
      .catch((error) => {
        set({
          ...unauthenticatedState,
          isInitialized: true,
          error: error.status === 401 ? null : error,
        })
        return null
      })

    return sessionInitializationPromise
  },

  login: async (payload) => {
    set({ isLoading: true, error: null })

    try {
      const response = await loginUser(payload)
      const user = response.data?.user ?? null
      set({ user, status: 'authenticated', isInitialized: true, isLoading: false, error: null, sessionEndedMessage: null })
      return user
    } catch (error) {
      set({ isLoading: false, error })
      throw error
    }
  },

  logout: async () => {
    set({ isLoading: true, error: null })

    try {
      await logoutUser()
    } finally {
      set({ ...unauthenticatedState, isInitialized: true, isLoading: false, error: null })
    }
  },

  logoutAllSessions: async () => {
    set({ isLoading: true, error: null })

    try {
      const response = await logoutAllSessionsRequest()
      set({ ...unauthenticatedState, isInitialized: true, isLoading: false, error: null })
      return response.data
    } catch (error) {
      set({ isLoading: false, error })
      throw error
    }
  },

  handleSessionExpired: () => {
    if (get().status !== 'authenticated') return
    set({ ...unauthenticatedState, isInitialized: true, error: null, sessionEndedMessage })
  },

  refreshSession: () => {
    if (get().status !== 'authenticated') return Promise.resolve(null)

    const now = Date.now()
    if (sessionRefreshPromise || now - lastSessionRefreshAt < 30000) return sessionRefreshPromise || Promise.resolve(null)

    lastSessionRefreshAt = now
    sessionRefreshPromise = getCurrentUser({ sessionCheck: true })
      .then((response) => {
        const user = response.data?.user ?? null
        if (get().status === 'authenticated') set({ user, error: null })
        return user
      })
      .catch(() => null)
      .finally(() => {
        sessionRefreshPromise = null
      })

    return sessionRefreshPromise
  },

  changePassword: async (payload) => {
    set({ isLoading: true, error: null })

    try {
      const response = await changePasswordRequest(payload)
      set({ ...unauthenticatedState, isInitialized: true, isLoading: false, error: null })
      return response.data
    } catch (error) {
      set({ isLoading: false, error })
      throw error
    }
  },

  clearError: () => set({ error: null }),
  setProfileImage: (profileImage) => set((state) => ({
    user: state.user ? { ...state.user, profileImage: profileImage || '' } : state.user,
  })),
}))

registerAuthSessionHandler({
  getAuthStatus: () => useAuthStore.getState().status,
  onSessionExpired: () => useAuthStore.getState().handleSessionExpired(),
})
