import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'
import Logo from '../ui/Logo.jsx'

const UnreachableSessionState = ({ requestedUrl }) => {
  const initializeSession = useAuthStore((state) => state.initializeSession)
  const isLoading = useAuthStore((state) => state.isLoading)

  const retry = () => initializeSession(true)

  return (
    <div className="cc-session-unreachable" role="status" aria-live="polite">
      <div className="cc-session-unreachable-logo">
        <Logo showWordmark={false} size={56} />
      </div>
      <h1>Can't reach the server</h1>
      <p>Check your connection, then try again.</p>
      <div className="cc-session-unreachable-actions">
        <button className="cc-button-primary" type="button" disabled={isLoading} onClick={retry}>{isLoading ? 'Retrying…' : 'Retry'}</button>
        <Link className="cc-button-secondary" to="/">Go to home</Link>
      </div>
      <span className="cc-visually-hidden">Requested URL: {requestedUrl}</span>
    </div>
  )
}

export const GuestOnlyRoute = () => {
  const { status } = useAuthStore()

  return status === 'authenticated' ? <Navigate to="/account" replace /> : <Outlet />
}

export const ProtectedRoute = () => {
  const status = useAuthStore((state) => state.status)
  const location = useLocation()

  if (status === 'unreachable') {
    return <UnreachableSessionState requestedUrl={`${location.pathname}${location.search}${location.hash}`} />
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}

export const RoleRoute = ({ role, requireApprovedTrainer = false }) => {
  const user = useAuthStore((state) => state.user)

  if (user?.role !== role) {
    return <Navigate to="/account" replace />
  }

  if (requireApprovedTrainer && user.approvalStatus === 'pending') {
    return <Navigate to="/account/pending-approval" replace />
  }

  if (requireApprovedTrainer && user.approvalStatus === 'rejected') {
    return <Navigate to="/account/rejected" replace />
  }

  return <Outlet />
}
