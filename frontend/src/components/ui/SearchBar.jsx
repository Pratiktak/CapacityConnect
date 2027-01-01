import { useRef } from 'react'
import { Search, X } from 'lucide-react'

const SearchBar = ({
  id,
  label,
  value,
  onChange,
  onSubmit,
  onClear,
  placeholder,
  clearable = false,
  className = '',
}) => {
  const inputRef = useRef(null)

  const clear = () => {
    onClear()
    window.requestAnimationFrame(() => {
      inputRef.current?.focus()
      const length = inputRef.current?.value.length || 0
      inputRef.current?.setSelectionRange(length, length)
    })
  }

  return <form className={`cc-course-search ${className}`.trim()} onSubmit={onSubmit} role="search">
    <label className="cc-auth-field" htmlFor={id}>
      <span className="cc-type-body-sm cc-auth-label">{label}</span>
      <span className="cc-course-search-input-wrap">
        <Search className="cc-course-search-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
        <input ref={inputRef} id={id} className="cc-text-input cc-auth-input" type="search" value={value} onChange={onChange} placeholder={placeholder} maxLength="200" />
        {clearable && value ? <button className="cc-course-search-clear" type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={clear}><X size={16} aria-hidden="true" /></button> : null}
      </span>
    </label>
  </form>
}

export default SearchBar
