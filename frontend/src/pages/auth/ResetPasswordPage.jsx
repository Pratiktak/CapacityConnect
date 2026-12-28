import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import { getApiErrorMessage } from '../../api/client.js'
import { resetPassword } from '../../api/auth.js'

const ResetPasswordPage = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [form, setForm] = useState({ token: searchParams.get('token') || '', newPassword: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (form.newPassword !== form.confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await resetPassword(form)
      navigate('/login', { replace: true, state: { message: response.data?.message } })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Reset your password" description="Choose a new password for your account.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback error={error} />
        <AuthField id="token" label="Reset token" value={form.token} onChange={updateField} autoComplete="off" />
        <AuthField id="newPassword" label="New password" type="password" value={form.newPassword} onChange={updateField} autoComplete="new-password" />
        <AuthField id="confirmPassword" label="Confirm new password" type="password" value={form.confirmPassword} onChange={updateField} autoComplete="new-password" />
        <SubmitButton isLoading={isSubmitting}>Reset password</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-auth-link" to="/login">Back to sign in</Link></p>
    </AuthLayout>
  )
}

export default ResetPasswordPage
