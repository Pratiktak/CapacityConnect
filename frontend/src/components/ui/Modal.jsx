import { useEffect } from 'react'

const Modal = ({ title, isOpen, onClose, children }) => {
  useEffect(() => {
    if (!isOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="cc-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="cc-modal-card" role="dialog" aria-modal="true" aria-labelledby="cc-modal-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="cc-modal-header">
          <h2 id="cc-modal-title" className="cc-type-heading-3">{title}</h2>
          <button className="cc-button-icon cc-modal-close" type="button" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        {children}
      </section>
    </div>
  )
}

export default Modal
