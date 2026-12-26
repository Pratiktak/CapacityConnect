
import { Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'

const PublicFooter = () => {
  const isAuthenticated = useAuthStore(
    (state) => state.status === 'authenticated',
  )

  return (
    <footer className="cc-public-footer">
      <div className="cc-public-footer-inner">
        <div>
          <p className="cc-type-title cc-public-footer-title">
            Capacity Connect
          </p>

          <p className="cc-type-caption">
            A competency-based training use case for connecting requirements,
            learning, and outcomes.
          </p>
        </div>

        <nav
          className="cc-public-footer-nav"
          aria-label="Footer navigation"
        >
          <Link to="/#courses">Courses</Link>
          <Link to="/#announcements">Announcements</Link>
          <Link to="/#verify-certificate">Verify certificate</Link>
          <Link to="/achievements">Achievements</Link>

          {isAuthenticated ? (
            <Link to="/account">Account</Link>
          ) : (
            <Link to="/login">Log in</Link>
          )}
        </nav>
      </div>

      <p className="cc-public-footer-note">
        Student project — Capacity Connect is presented as a learning
        platform concept.
      </p>
    </footer>
  )
}

export default PublicFooter
