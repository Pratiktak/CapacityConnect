import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../stores/auth.store.js'
import AuthLayout from '../../components/auth/AuthLayout.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PublicHeader from '../../components/layout/PublicHeader.jsx'
import { apiBaseUrl } from '../../api/client.js'
import { startGoogleOAuth, startGitHubOAuth } from '../../api/auth.js'

const errors = {
  invalid_state: 'OAuth state was invalid or expired.',
  oauth_cancelled: 'OAuth authorization was cancelled.',
  provider_error: 'The OAuth provider could not complete authorization.',
  unverified_email: 'The provider email is missing or unverified.',
  account_email_unverified: 'Your existing account email must be verified before OAuth can be linked.',
  account_suspended: 'Your account has been suspended.',
  duplicate_identity: 'This OAuth identity is already linked to another account.',
  role_required: 'Choose how you want to use Capacity Connect.',
  invalid_role: 'The OAuth role was invalid.',
  missing_config: 'OAuth provider configuration is incomplete.',
}

const OAuthCallbackPage = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initializeSession = useAuthStore((state) => state.initializeSession)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [oauthLoading, setOauthLoading] = useState('')
  const provider = searchParams.get('provider')
  const errorCode = searchParams.get('error')
  const roleRequired = errorCode === 'role_required'
  const providerKnown = provider === 'google' || provider === 'github'

  useEffect(() => {
    const resetOAuthLoading = () => setOauthLoading('')
    window.addEventListener('pageshow', resetOAuthLoading)
    return () => window.removeEventListener('pageshow', resetOAuthLoading)
  }, [])

  const startOAuth = (role) => {
    if (oauthLoading || !providerKnown) return
    setOauthLoading(role)
    const path = provider === 'google'
      ? startGoogleOAuth(role)
      : startGitHubOAuth(role)
    window.location.assign(`${apiBaseUrl}${path}`)
  }

  useEffect(() => {
    if (errorCode) {
      setError(errors[errorCode] || 'OAuth authentication failed.')
      setLoading(false)
      return
    }
    if (searchParams.get('success') !== '1') {
      setError('OAuth callback was incomplete.')
      setLoading(false)
      return
    }
    window.localStorage.setItem('capacity-connect-authenticated', 'true')
    initializeSession(true).then((user) => {
      if (!user) {
        setError('OAuth authentication completed, but the session could not be loaded.')
        setLoading(false)
        return
      }
      const destination = user.role === 'admin'
        ? '/admin'
        : user.role === 'trainer'
          ? '/trainer'
          : '/trainee'
      navigate(destination, { replace: true })
    }).catch(() => {
      setError('OAuth authentication completed, but the session could not be loaded.')
      setLoading(false)
    })
  }, [errorCode, initializeSession, navigate, searchParams])

  const callbackLayout = (title, description, content) => (
    <div>
      <PublicHeader />
      <AuthLayout title={title} description={description} showTopActions={false}>
        {content}
      </AuthLayout>
    </div>
  )

  if (loading) return callbackLayout(
    'Completing OAuth authentication…',
    'Please wait while we finish signing you in.',
    <LoadingState label="Completing OAuth authentication…" />,
  )

  if (roleRequired) return callbackLayout(
    'Choose your role',
    'Choose how you want to use Capacity Connect.',
    <>
      {providerKnown ? <div className="cc-auth-oauth-actions">
        <button className="cc-button-primary cc-auth-oauth-button" type="button" disabled={Boolean(oauthLoading)} onClick={() => startOAuth('trainee')}>
          {oauthLoading === 'trainee' ? 'Connecting…' : 'Continue as trainee'}
        </button>
        <button className="cc-button-secondary cc-auth-oauth-button" type="button" disabled={Boolean(oauthLoading)} onClick={() => startOAuth('trainer')}>
          {oauthLoading === 'trainer' ? 'Connecting…' : 'Continue as trainer'}
        </button>
      </div> : null}
      <p className="cc-type-body-sm cc-auth-footer-copy">Trainer accounts need admin approval before they can use the trainer workspace.</p>
      {!providerKnown ? <p className="cc-type-body-sm cc-auth-footer-copy"><Link className="cc-button-secondary" to="/register">Go to Signup</Link></p> : null}
    </>,
  )

  return callbackLayout(
    'OAuth sign-in unavailable',
    "We couldn't complete the sign-in request.",
    <>
      <div className="cc-auth-form">
        <FormFeedback error={error} />
        <Link className="cc-button-secondary" to="/login">Back to login</Link>
      </div>
    </>,
  )
}

export default OAuthCallbackPage
