import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'
import { apiBaseUrl } from '../../api/client.js'
import { startGoogleOAuth, startGitHubOAuth } from '../../api/auth.js'
import { getApiErrorMessage } from '../../api/client.js'
import { registerUser } from '../../api/auth.js'

const RegisterPage = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const requestedRole = searchParams.get('role')
  const initialRole = requestedRole === 'trainer' || requestedRole === 'trainee' ? requestedRole : 'trainee'
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: initialRole })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [success, setSuccess] = useState('')
  const [oauthLoading, setOauthLoading] = useState('')
  const errorTimerRef = useRef(null)

  const clearErrorTimer = () => {
    if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current)
  }

  const showError = (message) => {
    clearErrorTimer()
    setError(message)
    errorTimerRef.current = window.setTimeout(() => setError(''), 5000)
  }

  useEffect(() => {
    setForm((current) => ({ ...current, role: initialRole }))
  }, [initialRole])

  useEffect(() => {
    const resetOAuthLoading = () => setOauthLoading('')
    window.addEventListener('pageshow', resetOAuthLoading)
    return () => window.removeEventListener('pageshow', resetOAuthLoading)
  }, [])

  useEffect(() => () => clearErrorTimer(), [])

  const updateField = (event) => {
    clearErrorTimer()
    setError('')
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const startOAuth = (provider) => {
    if (oauthLoading) return
    setOauthLoading(provider)
    const path = provider === 'google'
      ? startGoogleOAuth(form.role)
      : startGitHubOAuth(form.role)
    window.location.assign(`${apiBaseUrl}${path}`)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setIsSubmitting(true)

    try {
      const response = await registerUser(form)
      setSuccess(response.data?.message || 'Registration successful. Check your email to verify your account.')
      setTimeout(() => navigate('/login'), 1200)
    } catch (requestError) {
      showError(getApiErrorMessage(requestError) === 'Network Error'
        ? "Can't reach the server. Check your connection."
        : getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Create your account" description="Join Capacity Connect as a trainee or trainer.">
      <div className="cc-auth-oauth-actions">
        <button className="cc-button-secondary cc-auth-oauth-button" type="button" disabled={Boolean(oauthLoading)} onClick={() => startOAuth('google')}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.23-.16-1.8H9v3.4h4.84a4.14 4.14 0 0 1-1.8 2.72v2.22h2.91c1.7-1.57 2.69-3.88 2.69-6.54Z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.22c-.81.54-1.84.86-3.05.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.29A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.95 10.75A5.4 5.4 0 0 1 3.65 9c0-.61.1-1.2.3-1.75V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.99-2.29Z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.34l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .96 4.96l2.99 2.29C4.66 5.16 6.65 3.58 9 3.58Z"/></svg>
          {oauthLoading === 'google' ? 'Connecting…' : 'Continue with Google'}
        </button>
        <button className="cc-button-secondary cc-auth-oauth-button" type="button" disabled={Boolean(oauthLoading)} onClick={() => startOAuth('github')}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 .5A12 12 0 0 0 8.2 23.9c.6.1.8-.3.8-.6v-2.2c-3.4.7-4.1-1.4-4.1-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z"/></svg>
          {oauthLoading === 'github' ? 'Connecting…' : 'Continue with GitHub'}
        </button>
      </div>
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback authPage error={error} success={success} />
        <AuthField id="fullName" label="Full name" value={form.fullName} onChange={updateField} autoComplete="name" placeholder="Enter your full name" />
        <AuthField id="email" label="Email address" type="email" value={form.email} onChange={updateField} autoComplete="email" placeholder="you@example.com" />
        <AuthField id="password" label="Password" type="password" value={form.password} onChange={updateField} autoComplete="new-password" placeholder="Create a password" />
        <AdminSelectField
          id="role"
          label="Account type"
          value={form.role}
          onChange={updateField}
          options={[
            { value: 'trainee', label: 'Trainee' },
            { value: 'trainer', label: 'Trainer' },
          ]}
        />
        <SubmitButton isLoading={isSubmitting}>Create account</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy">Already registered? <Link className="cc-auth-link" to="/login">Sign in</Link></p>
    </AuthLayout>
  )
}

export default RegisterPage
