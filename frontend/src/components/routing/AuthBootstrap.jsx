import { useEffect } from 'react'
import { useAuthStore } from '../../stores/auth.store.js'

const AuthBootstrap = ({ children }) => {
  const initializeSession = useAuthStore((state) => state.initializeSession)
  const refreshSession = useAuthStore((state) => state.refreshSession)
  const isInitialized = useAuthStore((state) => state.isInitialized)
  const sessionEndedMessage = useAuthStore((state) => state.sessionEndedMessage)

  useEffect(() => {
    initializeSession()
  }, [initializeSession])

  useEffect(() => {
    const checkSession = () => {
      if (document.visibilityState === 'visible') refreshSession()
    }

    window.addEventListener('focus', checkSession)
    document.addEventListener('visibilitychange', checkSession)
    return () => {
      window.removeEventListener('focus', checkSession)
      document.removeEventListener('visibilitychange', checkSession)
    }
  }, [refreshSession])

  if (!isInitialized) {
    return (
      <div className="cc-auth-loading" role="status" aria-live="polite">
        <span className="cc-type-body-md">Checking your session…</span>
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
