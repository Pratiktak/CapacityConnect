import { useRef } from 'react'
import Button from '../ui/Button.jsx'
import Badge from '../ui/Badge.jsx'
import FormFeedback from '../auth/FormFeedback.jsx'

const ProfileImageControls = ({
  profileImage = '',
  fullName = '',
  email = '',
  status = '',
  statusTone = 'default',
  secondaryStatus = '',
  secondaryStatusTone = 'default',
  isBusy = false,
  error = '',
  success = '',
  onUpload,
  onRemove,
}) => {
  const inputRef = useRef(null)
  const initials = fullName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'

  return (
    <section className="cc-profile-image-card" aria-label="Profile picture">
      <div className="cc-profile-image-controls">
        <div className="cc-profile-avatar" role="img" aria-label={profileImage ? `${fullName || 'Profile'} profile picture` : `${fullName || 'Profile'} initials`}>
          {profileImage ? <img src={profileImage} alt="" /> : <span aria-hidden="true">{initials}</span>}
        </div>
        <div className="cc-profile-image-identity gap-2">
          <strong className="cc-type-heading-3">{fullName || 'Profile'}</strong>
          {email ? <span className="cc-type-body-sm">{email}</span> : null}
          {status ? <span className="cc-profile-image-status"><Badge tone={statusTone}>{status}</Badge>{secondaryStatus ? <Badge tone={secondaryStatusTone}>{secondaryStatus}</Badge> : null}</span> : null}
        </div>
        <div className="cc-profile-image-actions">
          <div className="cc-admin-inline-actions align-center">
            <input ref={inputRef} className="cc-visually-hidden" type="file" accept="image/jpeg,image/png" disabled={isBusy} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.target.value = '' }} />
            <Button type="button" disabled={isBusy} onClick={() => inputRef.current?.click()}>{isBusy ? 'Uploading…' : profileImage ? 'Change picture' : 'Upload picture'}</Button>
            {profileImage ? <Button type="button" variant="secondary" disabled={isBusy} onClick={onRemove}>Remove</Button> : null}
          </div>
          <span className="cc-type-caption">JPEG or PNG, up to 2 MB.</span>
        </div>
      </div>
      {error || success ? <div className="cc-profile-image-message"><FormFeedback error={error} success={success} /></div> : null}
    </section>
  )
}

export default ProfileImageControls
