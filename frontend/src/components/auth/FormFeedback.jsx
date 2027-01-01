const FormFeedback = ({ error, success, authPage = false }) => {
  const authClass = authPage ? ' cc-auth-form-feedback' : ''
  if (error) {
    return <p className={`cc-type-body-sm cc-form-feedback cc-form-feedback-error${authClass}`.trim()} role="alert">{error}</p>
  }

  if (success) {
    return <p className={`cc-type-body-sm cc-form-feedback cc-form-feedback-success${authClass}`.trim()} role="status">{success}</p>
  }

  return null
}

export default FormFeedback
