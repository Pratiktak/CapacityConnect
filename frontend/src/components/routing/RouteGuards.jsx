import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'

export const GuestOnlyRoute = () => {
  const { status } = useAuthStore()

  return status === 'authenticated' ? <Navigate to="/account" replace /> : <Outlet />
}

export const ProtectedRoute = () => {
  const { status } = useAuthStore()
  const location = useLocation()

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
