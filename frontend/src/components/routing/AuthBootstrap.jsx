import { useEffect } from 'react'
import { useAuthStore } from '../../stores/auth.store.js'

const AuthBootstrap = ({ children }) => {
  const initializeSession = useAuthStore((state) => state.initializeSession)
  const isInitialized = useAuthStore((state) => state.isInitialized)

  useEffect(() => {
    initializeSession()
  }, [initializeSession])

  if (!isInitialized) {
    return (
      <div className="cc-auth-loading" role="status" aria-live="polite">
        <span className="cc-type-body-md">Checking your session…</span>
      </div>
    )
  }

  return children
}

export default AuthBootstrap
