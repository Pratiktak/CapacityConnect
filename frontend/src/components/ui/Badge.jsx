const Badge = ({ children, tone = 'default' }) => {
  return <span className={`cc-badge-pill cc-badge-${tone}`}>{children}</span>
}

export default Badge
