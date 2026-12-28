import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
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

  useEffect(() => {
    setForm((current) => ({ ...current, role: initialRole }))
  }, [initialRole])

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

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
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Create your account" description="Join Capacity Connect as a trainee or trainer.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback error={error} success={success} />
        <AuthField id="fullName" label="Full name" value={form.fullName} onChange={updateField} autoComplete="name" />
        <AuthField id="email" label="Email address" type="email" value={form.email} onChange={updateField} autoComplete="email" />
        <AuthField id="password" label="Password" type="password" value={form.password} onChange={updateField} autoComplete="new-password" />
        <label className="cc-auth-field" htmlFor="role">
          <span className="cc-type-body-sm cc-auth-label">Account type</span>
          <select id="role" className="cc-text-input cc-auth-input" name="role" value={form.role} onChange={updateField}>
            <option value="trainee">Trainee</option>
            <option value="trainer">Trainer</option>
          </select>
        </label>
        <SubmitButton isLoading={isSubmitting}>Create account</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy">Already registered? <Link className="cc-auth-link" to="/login">Sign in</Link></p>
    </AuthLayout>
  )
}

export default RegisterPage
