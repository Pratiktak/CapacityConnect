const SubmitButton = ({ children, isLoading }) => {
  return (
    <button className="cc-button-primary cc-auth-submit" type="submit" disabled={isLoading}>
      {isLoading ? 'Please wait…' : children}
    </button>
  )
}

export default SubmitButton
