const Pagination = ({ page, totalPages, onPageChange }) => {
  if (totalPages <= 1) return null

  return (
    <nav className="cc-pagination" aria-label="Pagination">
      <button className="cc-button-utility" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</button>
      <span className="cc-type-body-sm">Page {page} of {totalPages}</span>
      <button className="cc-button-utility" type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>Next</button>
    </nav>
  )
}

export default Pagination
