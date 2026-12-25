import { Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'

const PublicFooter = () => {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated')

  return (
    <footer className="cc-public-footer">
      <div className="cc-public-footer-inner">
        <div>
          <p className="cc-type-title cc-public-footer-title">Capacity Connect</p>
          <p className="cc-type-caption">Competency-based learning and training management for the Capacity Connect platform.</p>
        </div>
        <nav className="cc-public-footer-nav" aria-label="Footer navigation">
          <Link to="/">Home</Link>
          <Link to="/achievements">Achievements</Link>
          {isAuthenticated ? <Link to="/account">Account</Link> : <Link to="/login">Log in</Link>}
        </nav>
      </div>
    </footer>
  )
}

export default PublicFooter
