import { useRef } from 'react'
import Button from '../ui/Button.jsx'

const ProfileImageControls = ({
  profileImage = '',
  fullName = '',
  isBusy = false,
  error = '',
  onUpload,
  onRemove,
}) => {
  const inputRef = useRef(null)
  const initials = fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'

  return (
    <section className="cc-profile-image-controls" aria-labelledby="profile-image-title">
      <div className="cc-profile-avatar" role="img" aria-label={profileImage ? `${fullName || 'Profile'} profile picture` : `${fullName || 'Profile'} initials`}>
        {profileImage ? <img src={profileImage} alt="" /> : <span aria-hidden="true">{initials}</span>}
      </div>
      <div className="cc-profile-image-actions">
        <div>
          <h2 id="profile-image-title" className="cc-type-heading-3">Profile picture</h2>
          <p className="cc-type-body-sm">JPEG or PNG, up to 2 MB.</p>
        </div>
        <div className="cc-admin-inline-actions">
          <input ref={inputRef} className="cc-visually-hidden" type="file" accept="image/jpeg,image/png" disabled={isBusy} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.target.value = '' }} />
          <Button type="button" disabled={isBusy} onClick={() => inputRef.current?.click()}>{isBusy ? 'Uploading…' : 'Upload picture'}</Button>
          {profileImage ? <Button type="button" variant="secondary" disabled={isBusy} onClick={onRemove}>Remove</Button> : null}
        </div>
        {error ? <p className="cc-form-feedback-error" role="alert">{error}</p> : null}
      </div>
    </section>
  )
}

export default ProfileImageControls
