import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import { getApiErrorMessage } from '../../api/client.js'
import { forgotPassword } from '../../api/auth.js'

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setIsSubmitting(true)

    try {
      const response = await forgotPassword(email)
      setSuccess(response.data?.message)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Forgot your password?" description="Enter your email and we’ll send a password reset link if an account exists.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback error={error} success={success} />
        <AuthField id="email" label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
        <SubmitButton isLoading={isSubmitting}>Send reset link</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-auth-link" to="/login">Back to sign in</Link></p>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
