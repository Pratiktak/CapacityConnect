import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import { getApiErrorMessage } from '../../api/client.js'
import { useAuthStore } from '../../stores/auth.store.js'

const LoginPage = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const login = useAuthStore((state) => state.login)
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const notice = location.state?.message

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      await login(form)
      navigate('/account', { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" description="Sign in to continue to Capacity Connect.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback error={error} success={notice} />
        <AuthField id="email" label="Email address" type="email" value={form.email} onChange={updateField} autoComplete="email" />
        <AuthField id="password" label="Password" type="password" value={form.password} onChange={updateField} autoComplete="current-password" />
        <div className="cc-auth-inline">
          <Link className="cc-auth-link" to="/forgot-password">Forgot password?</Link>
        </div>
        <SubmitButton isLoading={isSubmitting}>Sign in</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy">Need an account? <Link className="cc-auth-link" to="/register">Create one</Link></p>
    </AuthLayout>
  )
}

export default LoginPage
