import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'
import { useAuthStore } from '../../stores/auth.store.js'

const titleCase = (value) => {
  if (!value) return 'null'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const displayText = (value) => value === null || value === undefined || value === '' ? 'null' : value

const statusTone = (status) => {
  if (status === 'active' || status === 'approved' || status === 'verified') return 'success'
  if (status === 'suspended' || status === 'rejected') return 'danger'
  if (status === 'pending' || status === 'unverified') return 'warning'
  return 'muted'
}

const AccountPage = () => {
  const motionRef = useRef(null)
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const logoutAllSessions = useAuthStore((state) => state.logoutAllSessions)
  const [isConfirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState('')

  const profilePath = user?.role === 'trainer'
    ? '/trainer/profile'
    : user?.role === 'trainee'
      ? '/trainee/profile'
      : null
  const accountStatus = user?.accountStatus || user?.approvalStatus
  const emailStatus = user?.emailStatus || 'unverified'

  usePageMotion({ rootRef: motionRef, isReady: true })

  const handleLogout = async () => {
    setError('')
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    }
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
    <div ref={motionRef} className="cc-page-stack cc-account-page">
      <PageHeader title="Account" description="Manage your sign-in and security." />

      <Card className="cc-admin-user-detail cc-page-reveal">
        <div className="cc-admin-detail-heading">
          <h3 className="cc-type-heading-3">Profile information</h3>
          {profilePath ? <Button variant="secondary" onClick={() => navigate(profilePath)}>Edit profile</Button> : null}
        </div>
        <div className="cc-admin-detail-table">
          <div className="cc-admin-detail-table-row"><span className="cc-admin-detail-table-label">Name</span><div className="cc-admin-detail-table-value">{displayText(user?.fullName)}</div></div>
          <div className="cc-admin-detail-table-row"><span className="cc-admin-detail-table-label">Email</span><div className="cc-admin-detail-table-value"><span>{displayText(user?.email)}</span> <Badge tone={statusTone(emailStatus)}>{titleCase(emailStatus)}</Badge></div></div>
          <div className="cc-admin-detail-table-row"><span className="cc-admin-detail-table-label">Role</span><div className="cc-admin-detail-table-value">{titleCase(user?.role)}</div></div>
          <div className="cc-admin-detail-table-row"><span className="cc-admin-detail-table-label">Account status</span><div className="cc-admin-detail-table-value"><Badge tone={statusTone(accountStatus)}>{titleCase(accountStatus)}</Badge></div></div>
          {user?.role === 'trainer' ? <div className="cc-admin-detail-table-row"><span className="cc-admin-detail-table-label">Approval status</span><div className="cc-admin-detail-table-value cc-account-approval-value"><Badge tone={statusTone(user.approvalStatus)}>{titleCase(user.approvalStatus)}</Badge>{user.approvalStatus === 'pending' || user.approvalStatus === 'rejected' ? <Button variant="utility" onClick={() => navigate(user.approvalStatus === 'pending' ? '/account/pending-approval' : '/account/rejected')}>View status</Button> : null}</div></div> : null}
        </div>
      </Card>

      <Card className="cc-account-section cc-page-reveal">
        <h2 className="cc-type-heading-3">Security</h2>
        <div className="cc-account-security-list">
          <div className="cc-account-security-row"><div><strong className="cc-type-body-md">Password</strong><p className="cc-type-body-sm cc-account-row-description">Update your password</p></div><Button variant="secondary" onClick={() => navigate('/account/change-password')}>Change</Button></div>
          <div className="cc-account-security-row"><div><strong className="cc-type-body-md">This device</strong><p className="cc-type-body-sm cc-account-row-description">End this session</p></div><Button variant="secondary" onClick={handleLogout}>Sign out</Button></div>
          <div className="cc-account-security-row"><div><strong className="cc-type-body-md">All devices</strong><p className="cc-type-body-sm cc-account-row-description">End every session, including this one</p></div><Button className="cc-button-danger-outline" onClick={() => setConfirmOpen(true)}>Sign out all</Button></div>
        </div>
        <FormFeedback error={error} />
      </Card>

      <ConfirmDialog isOpen={isConfirmOpen} title="Sign out all devices?" message="This will end all active Capacity Connect sessions, including this device." confirmLabel="Sign out all devices" onConfirm={handleLogoutAll} onCancel={() => setConfirmOpen(false)} />
    </div>
  )
}

export default AccountPage
