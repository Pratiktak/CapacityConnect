import { useEffect, useRef, useState } from 'react'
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
  const errorTimerRef = useRef(null)

  const clearErrorTimer = () => {
    if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current)
  }

  const showError = (message) => {
    clearErrorTimer()
    setError(message)
    errorTimerRef.current = window.setTimeout(() => setError(''), 5000)
  }

  useEffect(() => () => clearErrorTimer(), [])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setIsSubmitting(true)

    try {
      const response = await forgotPassword(email)
      setSuccess(response.data?.message)
    } catch (requestError) {
      showError(getApiErrorMessage(requestError) === 'Network Error'
        ? "Can't reach the server. Check your connection."
        : getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Forgot your password?" description="Enter your email and we’ll send a password reset link if an account exists.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback authPage error={error} success={success} />
        <AuthField id="email" label="Email address" type="email" value={email} onChange={(event) => { clearErrorTimer(); setError(''); setEmail(event.target.value) }} autoComplete="email" placeholder="you@example.com" />
        <SubmitButton isLoading={isSubmitting}>Send reset link</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-auth-link" to="/login">Back to sign in</Link></p>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
