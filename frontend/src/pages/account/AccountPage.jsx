import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import { useAuthStore } from '../../stores/auth.store.js'

const AccountPage = () => {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const logoutAllSessions = useAuthStore((state) => state.logoutAllSessions)
  const [isConfirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState('')

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const handleLogoutAll = async () => {
    setError('')
    try {
      await logoutAllSessions()
      navigate('/login', { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setConfirmOpen(false)
    }
  }

  return (
    <AuthLayout eyebrow="Authenticated session" title={`Welcome, ${user?.fullName || 'there'}`} description="Your Capacity Connect session is active.">
      <div className="cc-account-summary">
        <p className="cc-type-body-md"><strong>Email:</strong> {user?.email}</p>
        <p className="cc-type-body-md"><strong>Role:</strong> {user?.role}</p>
        <p className="cc-type-body-md"><strong>Email status:</strong> {user?.emailStatus}</p>
        {user?.role === 'trainer' ? <p className="cc-type-body-md"><strong>Approval status:</strong> {user.approvalStatus}</p> : null}
      </div>
      <FormFeedback error={error} />
      {user?.role === 'trainer' && user.approvalStatus === 'pending' ? (
        <Link className="cc-button-secondary cc-auth-submit" to="/account/pending-approval">View approval status</Link>
      ) : null}
      {user?.role === 'trainer' && user.approvalStatus === 'rejected' ? (
        <Link className="cc-button-secondary cc-auth-submit" to="/account/rejected">View account status</Link>
      ) : null}
      <div className="cc-account-actions">
        <Link className="cc-button-secondary" to="/account/change-password">Change password</Link>
        <button className="cc-button-utility" type="button" onClick={handleLogout}>Sign out</button>
        <button className="cc-button-secondary" type="button" onClick={() => setConfirmOpen(true)}>Sign out all devices</button>
      </div>
      <ConfirmDialog isOpen={isConfirmOpen} title="Sign out all devices?" message="This will end all active Capacity Connect sessions, including this device." confirmLabel="Sign out all devices" onConfirm={handleLogoutAll} onCancel={() => setConfirmOpen(false)} />
    </AuthLayout>
  )
}

export default AccountPage
