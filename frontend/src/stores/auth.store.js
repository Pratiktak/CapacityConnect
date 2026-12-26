import { create } from 'zustand'
import {
  changePassword as changePasswordRequest,
  getCurrentUser,
  loginUser,
  logoutAllSessions as logoutAllSessionsRequest,
  logoutUser,
} from '../api/auth.js'

let sessionInitializationPromise

const unauthenticatedState = {
  user: null,
  status: 'unauthenticated',
}

export const useAuthStore = create((set, get) => ({
  user: null,
  status: 'loading',
  isLoading: false,
  isInitialized: false,
  error: null,

  initializeSession: () => {
    if (get().isInitialized) {
      return Promise.resolve(get().user)
    }

    if (sessionInitializationPromise) {
      return sessionInitializationPromise
    }

    sessionInitializationPromise = getCurrentUser()
      .then((response) => {
        const user = response.data?.user ?? null
        set({ user, status: 'authenticated', isInitialized: true, error: null })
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
      set({ user, status: 'authenticated', isInitialized: true, isLoading: false, error: null })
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
