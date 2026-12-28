import { useAdminPageMotion } from '../admin/AdminPageMotionContext.js'

const Card = ({ children, elevated = false, className = '' }) => {
  const isAdminPage = useAdminPageMotion()
  return <section className={`cc-surface-card ${elevated ? 'cc-surface-card-elevated' : ''} ${isAdminPage ? 'cc-page-reveal' : ''} ${className}`.trim()}>{children}</section>
}

export default Card
