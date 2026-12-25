import { Link } from 'react-router-dom'

const AuthLayout = ({ eyebrow = 'Capacity Connect', title, description, children }) => {
  return (
    <div className="cc-auth-page">
      <div className="cc-auth-panel">
        <Link className="cc-auth-brand" to="/">Capacity Connect</Link>
        <div className="cc-auth-heading">
          <p className="cc-type-eyebrow cc-auth-eyebrow">{eyebrow}</p>
          <h1 className="cc-type-heading-1">{title}</h1>
          {description ? <p className="cc-type-body-md cc-auth-description">{description}</p> : null}
        </div>
        {children}
      </div>
    </div>
  )
}

export default AuthLayout
