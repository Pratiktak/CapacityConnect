const AuthField = ({ id, label, type = 'text', value, onChange, autoComplete, required = true, placeholder }) => {
  return (
    <label className="cc-auth-field" htmlFor={id}>
      <span className="cc-type-body-sm cc-auth-label">{label}</span>
      <input
        id={id}
        className="cc-text-input cc-auth-input"
        name={id}
        type={type}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required={required}
        placeholder={placeholder}
      />
    </label>
  )
}

export default AuthField
