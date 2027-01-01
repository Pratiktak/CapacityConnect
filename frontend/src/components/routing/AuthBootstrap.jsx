import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'
import Logo from '../ui/Logo.jsx'

const AuthBootstrap = ({ children }) => {
  const location = useLocation()
  const initializeSession = useAuthStore((state) => state.initializeSession)
  const refreshSession = useAuthStore((state) => state.refreshSession)
  const dismissSessionEnded = useAuthStore((state) => state.dismissSessionEnded)
  const isInitialized = useAuthStore((state) => state.isInitialized)
  const status = useAuthStore((state) => state.status)
  const sessionEndedMessage = useAuthStore((state) => state.sessionEndedMessage)
  const publicPaths = new Set([
    '/',
    '/achievements',
    '/login',
    '/register',
    '/verify-email',
    '/resend-verification',
    '/forgot-password',
    '/reset-password',
    '/oauth/callback',
  ])
  const isPublicPath = publicPaths.has(location.pathname)

  useEffect(() => {
    const hasAuthHint = window.localStorage.getItem('capacity-connect-authenticated') === 'true'
    if (isPublicPath && !hasAuthHint) {
      useAuthStore.setState({
        user: null,
        status: 'unauthenticated',
        isInitialized: true,
        isLoading: false,
        error: null,
        sessionEndedMessage: null,
      })
      return
    }
    initializeSession()
  }, [initializeSession, isPublicPath, location.pathname])

  useEffect(() => {
    const checkSession = () => {
      if (document.visibilityState !== 'visible') return
      const currentStatus = useAuthStore.getState().status
      if (currentStatus === 'unreachable') initializeSession(true)
      else if (currentStatus === 'authenticated') refreshSession()
    }

    window.addEventListener('focus', checkSession)
    document.addEventListener('visibilitychange', checkSession)
    return () => {
      window.removeEventListener('focus', checkSession)
      document.removeEventListener('visibilitychange', checkSession)
    }
  }, [initializeSession, refreshSession])

  useEffect(() => {
    if (isPublicPath) dismissSessionEnded()
  }, [dismissSessionEnded, isPublicPath, location.pathname])

  useEffect(() => {
    const handleOnline = () => {
      const currentStatus = useAuthStore.getState().status
      if (currentStatus === 'unreachable') initializeSession(true)
      else if (currentStatus === 'authenticated') refreshSession(true)
    }
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [initializeSession, refreshSession])

  if (isPublicPath) return <>{children}</>

  if (!isInitialized || status === 'loading') {
    return (
      <div className="cc-auth-loading" role="status" aria-live="polite">
        <div className="cc-auth-loading-logo">
          <Logo showWordmark={false} size={56} />
        </div>
        <span className="cc-visually-hidden">Checking your session</span>
      </div>
    )
  }

  return (
    <>
      {children}
      {sessionEndedMessage ? <div className="cc-session-ended-notice" role="alert">{sessionEndedMessage}</div> : null}
    </>
  )
}

export default AuthBootstrap
