import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import { useAuthStore } from '../../stores/auth.store.js'

const AccountPage = () => {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const logoutAllSessions = useAuthStore((state) => state.logoutAllSessions)

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const handleLogoutAll = async () => {
    await logoutAllSessions()
    navigate('/login', { replace: true })
  }

  return (
    <AuthLayout eyebrow="Authenticated session" title={`Welcome, ${user?.fullName || 'there'}`} description="Your Capacity Connect session is active.">
      <div className="cc-account-summary">
        <p className="cc-type-body-md"><strong>Email:</strong> {user?.email}</p>
        <p className="cc-type-body-md"><strong>Role:</strong> {user?.role}</p>
        <p className="cc-type-body-md"><strong>Email status:</strong> {user?.emailStatus}</p>
        {user?.role === 'trainer' ? <p className="cc-type-body-md"><strong>Approval status:</strong> {user.approvalStatus}</p> : null}
      </div>
      {user?.role === 'trainer' && user.approvalStatus === 'pending' ? (
        <Link className="cc-button-secondary cc-auth-submit" to="/account/pending-approval">View approval status</Link>
      ) : null}
      {user?.role === 'trainer' && user.approvalStatus === 'rejected' ? (
        <Link className="cc-button-secondary cc-auth-submit" to="/account/rejected">View account status</Link>
      ) : null}
      <div className="cc-account-actions">
        <Link className="cc-button-secondary" to="/account/change-password">Change password</Link>
        <button className="cc-button-utility" type="button" onClick={handleLogout}>Sign out</button>
        <button className="cc-button-secondary" type="button" onClick={handleLogoutAll}>Sign out all devices</button>
      </div>
    </AuthLayout>
  )
}

export default AccountPage
