import NavigationItem from './NavigationItem.jsx'
import { Link } from 'react-router-dom'

const Sidebar = ({ role, navigation, isOpen, onClose }) => {
  return (
    <>
      {isOpen ? <button className="cc-sidebar-overlay" type="button" aria-label="Close navigation" onClick={onClose} /> : null}
      <aside className={`cc-sidebar ${isOpen ? 'is-open' : ''}`} aria-label={`${role} navigation`}>
        <Link className="cc-sidebar-brand" to={`/${role.toLowerCase()}`} aria-label={`${role} dashboard`}>
          <span className="cc-sidebar-mark" aria-hidden="true">C</span>
          <span>Capacity Connect</span>
        </Link>
        <p className="cc-type-eyebrow cc-sidebar-role">{role} workspace</p>
        <nav className="cc-sidebar-nav" data-lenis-prevent>
          {navigation.map((item) => <NavigationItem key={item.to} {...item} />)}
        </nav>
      </aside>
    </>
  )
}

export default Sidebar
