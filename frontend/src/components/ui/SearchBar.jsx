const SearchBar = ({ id, label, value, onChange, onSubmit, placeholder, buttonLabel = 'Search' }) => (
  <form className="cc-course-search" onSubmit={onSubmit} role="search">
    <label className="cc-auth-field" htmlFor={id}>
      <span className="cc-type-body-sm cc-auth-label">{label}</span>
      <input id={id} className="cc-text-input cc-auth-input" type="search" value={value} onChange={onChange} placeholder={placeholder} maxLength="200" />
    </label>
    <button className="cc-button-primary cc-course-search-button" type="submit">{buttonLabel}</button>
  </form>
)

export default SearchBar
