import Modal from './Modal.jsx'

const ConfirmDialog = ({ isOpen, title = 'Confirm action', message, confirmLabel = 'Confirm', onConfirm, onCancel, submitting = false }) => {
  return (
    <Modal title={title} isOpen={isOpen} onClose={onCancel}>
      <p className="cc-type-body-md cc-dialog-message">{message}</p>
      <div className="cc-dialog-actions">
        <button className="cc-button-secondary" type="button" onClick={onCancel} disabled={submitting}>Cancel</button>
        <button className="cc-button-primary" type="button" onClick={onConfirm} disabled={submitting}>{submitting ? 'Working…' : confirmLabel}</button>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
