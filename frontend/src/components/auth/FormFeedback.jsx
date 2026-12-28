const FormFeedback = ({ error, success }) => {
  if (error) {
    return <p className="cc-type-body-sm cc-form-feedback cc-form-feedback-error" role="alert">{error}</p>
  }

  if (success) {
    return <p className="cc-type-body-sm cc-form-feedback cc-form-feedback-success" role="status">{success}</p>
  }

  return null
}

export default FormFeedback
