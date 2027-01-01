import Button from '../ui/Button.jsx'

const AdminFilterBar = ({ children, onReset }) => (
  <div className="cc-admin-filter-bar cc-page-reveal">
    <div className="cc-admin-filter-fields">{children}</div>
    <Button variant="utility" onClick={onReset}>Reset filters</Button>
  </div>
)

export default AdminFilterBar
