import NavigationItem from './NavigationItem.jsx'
import Logo from '../ui/Logo.jsx'

const Sidebar = ({ role, navigation, isOpen, onClose }) => {
  return (
    <>
      {isOpen ? <button className="cc-sidebar-overlay" type="button" aria-label="Close navigation" onClick={onClose} /> : null}
      <aside className={`cc-sidebar ${isOpen ? 'is-open' : ''}`} aria-label={`${role} navigation`}>
        <Logo
          to="/"
          className="cc-sidebar-brand"
          ariaLabel="Capacity Connect home"
        />
        <p className="cc-type-eyebrow cc-sidebar-role">{role} workspace</p>
        <nav className="cc-sidebar-nav" data-lenis-prevent>
          {navigation.map((item) => <NavigationItem key={item.to} {...item} />)}
        </nav>
      </aside>
    </>
  )
}

export default Sidebar
