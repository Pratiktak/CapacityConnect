import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import { useAuthStore } from '../../stores/auth.store.js'

const AccountStatusPage = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const isPending = location.pathname.endsWith('/pending-approval')

  if (user?.role !== 'trainer') {
    return <Navigate to="/account" replace />
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <AuthLayout eyebrow="Trainer account" title={isPending ? 'Approval pending' : 'Account not approved'} description={isPending ? 'Your trainer account is waiting for administrator approval.' : 'Your trainer account was not approved. Please contact an administrator for next steps.'}>
      <div className="cc-status-card" role="status">
        <p className="cc-type-body-md">You can remain signed in to review your account, but trainer functionality is unavailable until approval is complete.</p>
      </div>
      <div className="cc-account-actions">
        <Link className="cc-button-secondary" to="/account">Back to account</Link>
        <button className="cc-button-utility" type="button" onClick={handleLogout}>Sign out</button>
      </div>
      {user?.role !== 'trainer' ? <p className="cc-type-caption cc-auth-description">This status screen is only available to trainer accounts.</p> : null}
    </AuthLayout>
  )
}

export default AccountStatusPage
