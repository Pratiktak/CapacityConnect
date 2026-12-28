const EmptyState = ({ title = 'Nothing here yet.', description }) => {
  return (
    <div className="cc-state cc-empty-state">
      <p className="cc-type-title">{title}</p>
      {description ? <p className="cc-type-body-sm">{description}</p> : null}
    </div>
  )
}

export default EmptyState
