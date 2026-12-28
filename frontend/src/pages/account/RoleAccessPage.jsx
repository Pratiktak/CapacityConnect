import AuthLayout from '../../components/auth/AuthLayout.jsx'

const RoleAccessPage = ({ role }) => {
  return (
    <AuthLayout eyebrow={`${role} area`} title="Authentication complete" description={`Your ${role.toLowerCase()} access has been verified.`}>
      <div className="cc-status-card" role="status">
        <p className="cc-type-body-md">The {role.toLowerCase()} dashboard is not part of Phase 2. Your protected route is ready for the next phase.</p>
      </div>
    </AuthLayout>
  )
}

export default RoleAccessPage
