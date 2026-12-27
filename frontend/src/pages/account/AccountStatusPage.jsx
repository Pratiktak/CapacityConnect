import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useRef } from 'react'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'
import { useAuthStore } from '../../stores/auth.store.js'

const AccountStatusPage = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const isPending = location.pathname.endsWith('/pending-approval')
  const motionRef = useRef(null)

  usePageMotion({ rootRef: motionRef, isReady: true })

  if (
    user?.role !== 'trainer' ||
    (isPending && user.approvalStatus !== 'pending') ||
    (!isPending && user.approvalStatus !== 'rejected')
  ) {
    return <Navigate to="/account" replace />
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div ref={motionRef} className="cc-page-stack cc-account-page">
      <PageHeader title="Approval status" />

      <Card className="cc-account-section cc-account-status-card cc-page-reveal" role="status">
        <Badge tone={isPending ? 'warning' : 'danger'}>{isPending ? 'Pending' : 'Rejected'}</Badge>
        <h2 className="cc-type-heading-3">{isPending ? 'Approval pending' : 'Account not approved'}</h2>
        <p className="cc-type-body-md">{isPending ? 'Your trainer account is waiting for admin approval. Courses and requirements will be available once approved.' : 'Your trainer account was not approved. Please contact an administrator for next steps.'}</p>
      </Card>

      <div className="cc-account-actions">
        <Link className="cc-button-secondary" to="/account">Back to account</Link>
        <Link className="cc-button-secondary" to="/trainer/profile">Complete your profile</Link>
        <Button variant="utility" onClick={handleLogout}>Sign out</Button>
      </div>
    </div>
  )
}

export default AccountStatusPage
