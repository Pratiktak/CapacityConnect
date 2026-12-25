import { Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'

const PublicHeader = () => {
  const status = useAuthStore((state) => state.status)
  const isAuthenticated = status === 'authenticated'

  return (
    <header className="cc-public-header">
      <div className="cc-public-header-inner">
        <Link className="cc-public-brand" to="/" aria-label="Capacity Connect home">
          <span className="cc-sidebar-mark" aria-hidden="true">C</span>
          <span>Capacity Connect</span>
        </Link>
        <nav className="cc-public-nav" aria-label="Public navigation">
          <Link to="/">Home</Link>
          <Link to="/achievements">Achievements</Link>
        </nav>
        <div className="cc-public-actions">
          {isAuthenticated ? <Link className="cc-button-primary cc-public-action" to="/account">Open workspace</Link> : <>
            <Link className="cc-public-login" to="/login">Log in</Link>
            <Link className="cc-button-primary cc-public-action" to="/register">Create account</Link>
          </>}
        </div>
      </div>
    </header>
  )
}

export default PublicHeader
