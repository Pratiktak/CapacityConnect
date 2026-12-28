import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthField from '../../components/auth/AuthField.jsx'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import SubmitButton from '../../components/auth/SubmitButton.jsx'
import { getApiErrorMessage } from '../../api/client.js'
import { useAuthStore } from '../../stores/auth.store.js'

const ChangePasswordPage = () => {
  const navigate = useNavigate()
  const changePassword = useAuthStore((state) => state.changePassword)
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      const response = await changePassword(form)
      navigate('/login', { replace: true, state: { message: response.message } })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Change password" description="Changing your password signs out all existing sessions.">
      <form className="cc-auth-form" onSubmit={handleSubmit} noValidate>
        <FormFeedback error={error} />
        <AuthField id="currentPassword" label="Current password" type="password" value={form.currentPassword} onChange={updateField} autoComplete="current-password" />
        <AuthField id="newPassword" label="New password" type="password" value={form.newPassword} onChange={updateField} autoComplete="new-password" />
        <AuthField id="confirmPassword" label="Confirm new password" type="password" value={form.confirmPassword} onChange={updateField} autoComplete="new-password" />
        <SubmitButton isLoading={isSubmitting}>Change password</SubmitButton>
      </form>
      <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-auth-link" to="/account">Back to account</Link></p>
    </AuthLayout>
  )
}

export default ChangePasswordPage
