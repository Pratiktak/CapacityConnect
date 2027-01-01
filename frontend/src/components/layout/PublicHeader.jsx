import { Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'
import { scrollToTop } from '../../lib/locomotive.js'
import ThemeToggle from '../ui/ThemeToggle.jsx'
import Logo from '../ui/Logo.jsx'

const PublicHeader = () => {
  const status = useAuthStore((state) => state.status)
  const isAuthenticated = status === 'authenticated'

  return (
    <header className="cc-app-header">
      <div className="cc-public-header-inner">
        <Logo
          to="/"
          className="cc-public-brand"
          ariaLabel="Capacity Connect home"
          onClick={scrollToTop}
        />

        <nav className="cc-public-nav" aria-label="Public navigation">
          <Link to="/#courses">Courses</Link>
          <Link to="/#announcements">Announcements</Link>
          <Link to="/#verify-certificate">Verify certificate</Link>
          <Link to="/achievements">Achievements</Link>
        </nav>

        <div className="cc-public-actions">
          <ThemeToggle />
          {isAuthenticated ? (
            <Link className="cc-button-primary cc-public-action" to="/account">
              Open workspace
            </Link>
          ) : (
            <>
              <Link className="cc-public-login" to="/login">Log in</Link>
              <Link className="cc-button-primary cc-public-action" to="/register">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export default PublicHeader
