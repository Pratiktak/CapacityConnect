import { create } from 'zustand'
import {
  changePassword as changePasswordRequest,
  getCurrentUser,
  loginUser,
  logoutAllSessions as logoutAllSessionsRequest,
  logoutUser,
} from '../api/auth.js'

let sessionInitializationPromise
let sessionRefreshPromise
let lastSessionRefreshAt = 0
const authHintKey = 'capacity-connect-authenticated'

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

  initializeSession: (force = false) => {
    if (!force && get().isInitialized) {
      return Promise.resolve(get().user)
    }

    if (sessionInitializationPromise) {
      return sessionInitializationPromise
    }

    set({ isLoading: true })
    sessionInitializationPromise = getCurrentUser({ skipSessionExpiry: true })
      .then((response) => {
        const user = response.data?.user ?? null
        window.localStorage.setItem(authHintKey, 'true')
        set({ user, status: 'authenticated', isInitialized: true, isLoading: false, error: null, sessionEndedMessage: null })
        return user
      })
      .catch((error) => {
        if (error.status === 401) {
          window.localStorage.removeItem(authHintKey)
          set({
            ...unauthenticatedState,
            isInitialized: true,
            isLoading: false,
            error: null,
          })
        } else {
          set({
            user: null,
            status: 'unreachable',
            isInitialized: true,
            isLoading: false,
            error,
            sessionEndedMessage: null,
          })
        }
        return null
      })
      .finally(() => {
        sessionInitializationPromise = null
      })

    return sessionInitializationPromise
  },

  login: async (payload) => {
    set({ isLoading: true, error: null })

    try {
      const response = await loginUser(payload)
      const user = response.data?.user ?? null
      window.localStorage.setItem(authHintKey, 'true')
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
      window.localStorage.removeItem(authHintKey)
      set({ ...unauthenticatedState, isInitialized: true, isLoading: false, error: null })
    } catch (error) {
      set({ isLoading: false, error })
      throw error
    }
  },

  logoutAllSessions: async () => {
    set({ isLoading: true, error: null })

    try {
      const response = await logoutAllSessionsRequest()
      window.localStorage.removeItem(authHintKey)
      set({ ...unauthenticatedState, isInitialized: true, isLoading: false, error: null })
      return response.data
    } catch (error) {
      set({ isLoading: false, error })
      throw error
    }
  },

  handleSessionExpired: () => {
    if (get().status !== 'authenticated' || get().sessionEndedMessage) return
    window.localStorage.removeItem(authHintKey)
    set({ ...unauthenticatedState, isInitialized: true, error: null, sessionEndedMessage })
  },

  dismissSessionEnded: () => set({ sessionEndedMessage: null }),

  refreshSession: (force = false) => {
    if (get().status !== 'authenticated') return Promise.resolve(null)

    const now = Date.now()
    if (sessionRefreshPromise || (!force && now - lastSessionRefreshAt < 30000)) return sessionRefreshPromise || Promise.resolve(null)

    lastSessionRefreshAt = now
    sessionRefreshPromise = getCurrentUser({ sessionCheck: true })
      .then((response) => {
        const user = response.data?.user ?? null
        if (get().status === 'authenticated') set({ user, error: null, sessionEndedMessage: null })
        return user
      })
      .catch((error) => {
        if (error.status === 401) get().handleSessionExpired()
        return null
      })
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
