import { ChevronDown } from 'lucide-react'

const AdminSelectField = ({ label, value, onChange, options, id, className = '', disabled = false }) => (
  <label className={`cc-admin-select-field ${className}`.trim()} htmlFor={id}>
    <span className="cc-type-body-sm cc-auth-label">{label}</span>
    <span className="cc-admin-select-wrap">
      <select id={id} className="cc-text-input cc-auth-input cc-admin-select" value={value} onChange={onChange} disabled={disabled}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown className="cc-admin-select-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
    </span>
  </label>
)

export default AdminSelectField
