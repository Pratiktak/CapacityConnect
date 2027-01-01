import Logo from '../ui/Logo.jsx'
import { useNavigate } from 'react-router-dom'
import ThemeToggle from '../ui/ThemeToggle.jsx'

const AuthLayout = ({ eyebrow = 'Capacity Connect', title, description, children, showTopActions = true }) => {
  const navigate = useNavigate()
  const handleBack = () => {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/')
  }
  return (
    <div className="cc-auth-page">
      {showTopActions ? <div className="cc-auth-top-actions">
        <ThemeToggle />
        <button className="cc-button-secondary" type="button" onClick={handleBack}>Back</button>
      </div> : null}
      <div className="cc-auth-panel">
        <Logo to="/" size={64} showWordmark={false} className="cc-auth-brand" ariaLabel="Capacity Connect home" />
        <div className="cc-auth-heading">
          {eyebrow && eyebrow !== 'Capacity Connect' ? <p className="cc-type-eyebrow cc-auth-eyebrow">{eyebrow}</p> : null}
          <h1 className="cc-type-heading-2">{title}</h1>
          {description ? <p className="cc-type-body-md cc-auth-description">{description}</p> : null}
        </div>
        {children}
      </div>
    </div>
  )
}

export default AuthLayout
