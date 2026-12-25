const Card = ({ children, elevated = false, className = '' }) => {
  return <section className={`cc-surface-card ${elevated ? 'cc-surface-card-elevated' : ''} ${className}`.trim()}>{children}</section>
}

export default Card
