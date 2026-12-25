import Modal from './Modal.jsx'

const ConfirmDialog = ({ isOpen, title = 'Confirm action', message, confirmLabel = 'Confirm', onConfirm, onCancel }) => {
  return (
    <Modal title={title} isOpen={isOpen} onClose={onCancel}>
      <p className="cc-type-body-md cc-dialog-message">{message}</p>
      <div className="cc-dialog-actions">
        <button className="cc-button-secondary" type="button" onClick={onCancel}>Cancel</button>
        <button className="cc-button-primary" type="button" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
