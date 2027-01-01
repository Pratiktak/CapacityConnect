import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import { getApiErrorMessage } from '../../api/client.js'
import { verifyEmail } from '../../api/auth.js'

const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams()
  const tokenFromUrl = searchParams.get('token') || ''
  const requestedToken = useRef('')
  const [token, setToken] = useState(tokenFromUrl)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submitVerification = useCallback(async (event) => {
    event?.preventDefault()
    setError('')
    setSuccess('')
    setIsSubmitting(true)

    try {
      const response = await verifyEmail(token.trim())
      setSuccess(response.data?.message || 'Email verified successfully.')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }, [token])

  useEffect(() => {
    if (tokenFromUrl && requestedToken.current !== tokenFromUrl) {
      requestedToken.current = tokenFromUrl
      submitVerification()
    }
  }, [submitVerification, tokenFromUrl])

  return (
    <AuthLayout title="Verify your email" description="Use the verification token from your Capacity Connect email.">
      <form className="cc-auth-form" onSubmit={submitVerification} noValidate>
        <FormFeedback error={error} success={success} />
        <AuthField id="token" label="Verification token" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" placeholder="Paste your verification token" />
        <SubmitButton isLoading={isSubmitting}>Verify email</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-auth-link" to="/resend-verification">Need a new verification email?</Link></p>
    </AuthLayout>
  )
}

export default VerifyEmailPage
