const LoadingState = ({ label = 'Loading…' }) => {
  return <div className="cc-state cc-loading-state" role="status" aria-live="polite">{label}</div>
}

export default LoadingState
