const Dropdown = ({ label, isOpen, onToggle, children, className = '' }) => {
  return (
    <div className={`cc-dropdown ${className}`.trim()}>
      <button className="cc-dropdown-trigger cc-touch-target" type="button" aria-expanded={isOpen} onClick={onToggle}>
        {label}
      </button>
      {isOpen ? <div className="cc-dropdown-menu" role="menu">{children}</div> : null}
    </div>
  )
}

export default Dropdown
