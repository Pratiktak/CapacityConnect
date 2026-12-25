import { NavLink } from 'react-router-dom'

const NavigationItem = ({ to, label, icon }) => {
  return (
    <NavLink className={({ isActive }) => `cc-navigation-item ${isActive ? 'is-active' : ''}`} to={to}>
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </NavLink>
  )
}

export default NavigationItem
