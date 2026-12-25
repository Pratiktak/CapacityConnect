const Table = ({ columns, rows, getRowKey = (row, index) => row.id || index }) => {
  return (
    <div className="cc-table-wrapper">
      <table className="cc-table">
        <thead>
          <tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={getRowKey(row, index)}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default Table
