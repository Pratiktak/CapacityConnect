import { useAdminPageMotion } from '../admin/AdminPageMotionContext.js'

const Table = ({ columns, rows, getRowKey = (row, index) => row.id || index, className = '' }) => {
  const isAdminPage = useAdminPageMotion()
  return (
    <div className={`cc-table-wrapper ${isAdminPage ? 'cc-page-reveal' : ''} ${className}`.trim()}>
      <table className="cc-table">
        <thead>
          <tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={getRowKey(row, index)}>{columns.map((column) => <td key={column.key} data-label={column.label}>{column.render ? column.render(row) : row[column.key]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default Table
