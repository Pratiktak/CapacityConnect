import NavigationItem from './NavigationItem.jsx'

const Sidebar = ({ role, navigation, isOpen, onClose }) => {
  return (
    <>
      {isOpen ? <button className="cc-sidebar-overlay" type="button" aria-label="Close navigation" onClick={onClose} /> : null}
      <aside className={`cc-sidebar ${isOpen ? 'is-open' : ''}`} aria-label={`${role} navigation`}>
        <div className="cc-sidebar-brand">
          <span className="cc-sidebar-mark" aria-hidden="true">C</span>
          <span>Capacity Connect</span>
        </div>
        <p className="cc-type-eyebrow cc-sidebar-role">{role} workspace</p>
        <nav className="cc-sidebar-nav">
          {navigation.map((item) => <NavigationItem key={item.to} {...item} />)}
        </nav>
      </aside>
    </>
  )
}

export default Sidebar
