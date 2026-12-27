import { NavLink } from 'react-router-dom'

const NavigationItem = ({ to, label, icon, end = false }) => {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `cc-navigation-item ${isActive ? 'is-active' : ''}`
      }
    >
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <span>{label}</span>
    </NavLink>
  )
}

export default NavigationItem