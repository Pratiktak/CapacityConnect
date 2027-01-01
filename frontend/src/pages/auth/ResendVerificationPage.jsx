import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import { getApiErrorMessage } from '../../api/client.js'
import { resendVerification } from '../../api/auth.js'

const ResendVerificationPage = () => {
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
      const response = await resendVerification(email)
      setSuccess(response.data?.message)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Resend verification" description="Request another email verification link.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback error={error} success={success} />
        <AuthField id="email" label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" />
        <SubmitButton isLoading={isSubmitting}>Send verification email</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-auth-link" to="/login">Back to sign in</Link></p>
    </AuthLayout>
  )
}

export default ResendVerificationPage
