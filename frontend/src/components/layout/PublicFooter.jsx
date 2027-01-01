
import { Link } from 'react-router-dom'
import Logo from '../ui/Logo.jsx'
import { useAuthStore } from '../../stores/auth.store.js'
import { scrollToTop } from '../../lib/locomotive.js'

const PublicFooter = () => {
  const isAuthenticated = useAuthStore(
    (state) => state.status === 'authenticated',
  )

  return (
    <footer className="cc-public-footer">
      <div className="cc-public-footer-inner">
        <div className="cc-public-footer-grid">
          <div className="cc-public-footer-brand">
            <Logo
              to="/"
              size={32}
              className="cc-public-footer-logo"
              wordmarkClassName="cc-type-title cc-public-footer-title"
              ariaLabel="Capacity Connect home"
              onClick={scrollToTop}
            />
            <p className="cc-type-caption cc-public-footer-description">
              Competency-based learning, connected.
            </p>
          </div>

          <nav className="cc-public-footer-column" aria-label="Platform footer navigation">
            <h2 className="cc-public-footer-heading">Platform</h2>
            <Link className="cc-public-footer-link" to="/#courses">Courses</Link>
            <Link className="cc-public-footer-link" to="/#announcements">Announcements</Link>
            <Link className="cc-public-footer-link" to="/achievements">Achievements</Link>
          </nav>

          <nav className="cc-public-footer-column" aria-label="Verification footer navigation">
            <h2 className="cc-public-footer-heading">Verify</h2>
            <Link className="cc-public-footer-link" to="/#verify-certificate">Verify certificate</Link>
          </nav>

          <nav className="cc-public-footer-column" aria-label="Account footer navigation">
            <h2 className="cc-public-footer-heading">Account</h2>
            {isAuthenticated ? (
              <Link className="cc-public-footer-link" to="/account">My account</Link>
            ) : (
              <>
                <Link className="cc-public-footer-link" to="/login">Log in</Link>
                <Link className="cc-public-footer-link" to="/register">Sign up</Link>
              </>
            )}
          </nav>
        </div>

        <div className="cc-public-footer-bottom">
          <p>© {new Date().getFullYear()} Capacity Connect · Student project</p>
          <div className="cc-public-footer-bottom-actions">
            <a
              className="cc-public-footer-link"
              href="https://github.com/Pratiktak/CapacityConnect"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default PublicFooter
