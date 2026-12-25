const Button = ({ children, variant = 'primary', type = 'button', className = '', ...props }) => {
  const variantClass = {
    primary: 'cc-button-primary',
    secondary: 'cc-button-secondary',
    utility: 'cc-button-utility',
    icon: 'cc-button-icon',
  }[variant] || 'cc-button-primary'

  return (
    <button className={`${variantClass} ${className}`.trim()} type={type} {...props}>
      {children}
    </button>
  )
}

export default Button
