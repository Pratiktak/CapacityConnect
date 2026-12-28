const ErrorState = ({ message = 'Something went wrong.', onRetry }) => {
  return (
    <div className="cc-state cc-error-state" role="alert">
      <p className="cc-type-body-md">{message}</p>
      {onRetry ? <button className="cc-button-utility" type="button" onClick={onRetry}>Try again</button> : null}
    </div>
  )
}

export default ErrorState
