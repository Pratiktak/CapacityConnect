import { useCallback, useEffect, useRef, useState } from 'react'
import { getApiErrorMessage } from '../../api/client.js'
import { getTraineeProfile, removeTraineeProfileImage, updateTraineeProfile, uploadTraineeProfileImage } from '../../api/trainee.js'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import ProfileImageControls from '../../components/account/ProfileImageControls.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'
import { useAuthStore } from '../../stores/auth.store.js'

const emptyForm = {
  phone: '',
  bio: '',
  interests: '',
  learningGoals: '',
  workExperience: '0',
  qualifications: [],
  skills: [],
}

const toList = (value) => Array.isArray(value) ? value.filter(Boolean).join(', ') : ''

const toForm = (profile) => ({
  phone: profile?.phone || '',
  bio: profile?.bio || '',
  interests: toList(profile?.interests),
  learningGoals: toList(profile?.learningGoals),
  workExperience: String(profile?.workExperience ?? 0),
  qualifications: Array.isArray(profile?.qualifications) ? profile.qualifications.map((item) => ({
    degree: item.degree || '',
    institution: item.institution || '',
    specialization: item.specialization || '',
    passingYear: item.passingYear ? String(item.passingYear) : '',
  })) : [],
  skills: Array.isArray(profile?.skills) ? profile.skills.map((item) => ({ name: item.name || '', proficiency: item.proficiency || 'beginner' })) : [],
})

const splitList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean)

const TraineeProfilePage = () => {
  const motionRef = useRef(null)
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState({ error: '', success: '' })
  const [imageBusy, setImageBusy] = useState(false)
  const [imageError, setImageError] = useState('')
  const setProfileImage = useAuthStore((state) => state.setProfileImage)
  const successTimerRef = useRef(null)

  useEffect(() => () => {
    if (successTimerRef.current) window.clearTimeout(successTimerRef.current)
  }, [])

  const loadProfile = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await getTraineeProfile()
      const nextProfile = response.data?.data || null
      setProfile(nextProfile)
      setForm(toForm(nextProfile))
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(profile) })

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  const handleImageUpload = async (file) => {
    setImageError('')
    setImageBusy(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await uploadTraineeProfileImage(body)
      const image = response.data?.data?.profileImage || ''
      setProfile((current) => ({ ...current, userId: { ...(current?.userId || {}), profileImage: image } }))
      setProfileImage(image)
    } catch (requestError) {
      setImageError(getApiErrorMessage(requestError))
    } finally {
      setImageBusy(false)
    }
  }

  const handleImageRemove = async () => {
    setImageError('')
    setImageBusy(true)
    try {
      await removeTraineeProfileImage()
      setProfile((current) => ({ ...current, userId: { ...(current?.userId || {}), profileImage: '' } }))
      setProfileImage('')
    } catch (requestError) {
      setImageError(getApiErrorMessage(requestError))
    } finally {
      setImageBusy(false)
    }
  }

  const updateCollection = (collection, index, field, value) => {
    setForm((current) => ({
      ...current,
      [collection]: current[collection].map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }))
  }

  const addCollectionItem = (collection, item) => setForm((current) => ({ ...current, [collection]: [...current[collection], item] }))

  const removeCollectionItem = (collection, index) => setForm((current) => ({ ...current, [collection]: current[collection].filter((_, itemIndex) => itemIndex !== index) }))

  const handleSubmit = async (event) => {
    event.preventDefault()
    setFeedback({ error: '', success: '' })
    setIsSaving(true)

    const payload = {
      phone: form.phone,
      bio: form.bio,
      interests: splitList(form.interests),
      learningGoals: splitList(form.learningGoals),
      workExperience: Number(form.workExperience || 0),
      qualifications: form.qualifications.map((item) => ({
        degree: item.degree,
        institution: item.institution,
        specialization: item.specialization,
        ...(item.passingYear ? { passingYear: Number(item.passingYear) } : {}),
      })),
      skills: form.skills.map((item) => ({ name: item.name, proficiency: item.proficiency })),
    }

    try {
      const response = await updateTraineeProfile(payload)
      const updatedProfile = response.data?.data
      setProfile((previous) => ({
        ...previous,
        ...updatedProfile,
        userId: typeof updatedProfile?.userId === 'object'
          ? updatedProfile.userId
          : previous?.userId,
      }))
      setForm(toForm(updatedProfile))
      setFeedback({ error: '', success: response.data?.message || 'Profile updated successfully.' })
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current)
      successTimerRef.current = window.setTimeout(() => {
        setFeedback((current) => ({ ...current, success: '' }))
      }, 4000)
    } catch (requestError) {
      setFeedback({ error: getApiErrorMessage(requestError), success: '' })
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) return <LoadingState label="Loading your profile…" />
  if (error) return <ErrorState message={error} onRetry={loadProfile} />

  const account = profile?.userId || {}

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader title="Profile" description="Manage the profile information used across your trainee experience." />
      <Card className="cc-page-reveal">
        <ProfileImageControls profileImage={account.profileImage} fullName={account.fullName} email={account.email} status={account.accountStatus || 'Not available'} statusTone={account.accountStatus === 'active' ? 'success' : 'danger'} isBusy={imageBusy} error={imageError} onUpload={handleImageUpload} onRemove={handleImageRemove} />
      </Card>

      <Card className="cc-page-reveal">
        <form className="cc-profile-form" onSubmit={handleSubmit} noValidate>
          <FormFeedback error={feedback.error} success={feedback.success} />
          <div className="cc-profile-form-grid">
            <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Phone</span><input className="cc-text-input cc-auth-input" name="phone" value={form.phone} onChange={updateField} maxLength="30" /></label>
            <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Work experience (years)</span><input className="cc-text-input cc-auth-input" name="workExperience" type="number" min="0" step="0.1" value={form.workExperience} onChange={updateField} /></label>
          </div>
          <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Bio</span><textarea className="cc-text-input cc-profile-textarea" name="bio" value={form.bio} onChange={updateField} maxLength="500" rows="4" /></label>
          <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Interests</span><input className="cc-text-input cc-auth-input" name="interests" value={form.interests} onChange={updateField} placeholder="Comma-separated interests" /></label>
          <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Learning goals</span><textarea className="cc-text-input cc-profile-textarea" name="learningGoals" value={form.learningGoals} onChange={updateField} placeholder="Comma-separated learning goals" rows="3" /></label>

          <section className="cc-profile-section" aria-labelledby="qualifications-title">
            <div className="cc-profile-section-heading"><div><h2 id="qualifications-title" className="cc-type-heading-3">Qualifications</h2><p className="cc-type-caption">Add degrees or other formal qualifications.</p></div><Button variant="utility" type="button" onClick={() => addCollectionItem('qualifications', { degree: '', institution: '', specialization: '', passingYear: '' })}>Add qualification</Button></div>
            {form.qualifications.map((item, index) => (
              <div className="cc-profile-repeatable" key={`qualification-${index}`}>
                <label className="cc-auth-field"><span className="cc-type-caption cc-auth-label">Degree *</span><input className="cc-text-input cc-auth-input" value={item.degree} onChange={(event) => updateCollection('qualifications', index, 'degree', event.target.value)} maxLength="200" required /></label>
                <label className="cc-auth-field"><span className="cc-type-caption cc-auth-label">Institution</span><input className="cc-text-input cc-auth-input" value={item.institution} onChange={(event) => updateCollection('qualifications', index, 'institution', event.target.value)} maxLength="200" /></label>
                <label className="cc-auth-field"><span className="cc-type-caption cc-auth-label">Specialization</span><input className="cc-text-input cc-auth-input" value={item.specialization} onChange={(event) => updateCollection('qualifications', index, 'specialization', event.target.value)} maxLength="200" /></label>
                <label className="cc-auth-field"><span className="cc-type-caption cc-auth-label">Passing year</span><input className="cc-text-input cc-auth-input" type="number" min="1900" max="2100" value={item.passingYear} onChange={(event) => updateCollection('qualifications', index, 'passingYear', event.target.value)} /></label>
                <Button variant="utility" type="button" onClick={() => removeCollectionItem('qualifications', index)}>Remove</Button>
              </div>
            ))}
          </section>

          <section className="cc-profile-section" aria-labelledby="skills-title">
            <div className="cc-profile-section-heading"><div><h2 id="skills-title" className="cc-type-heading-3">Skills</h2><p className="cc-type-caption">Describe your current skill areas.</p></div><Button variant="utility" type="button" onClick={() => addCollectionItem('skills', { name: '', proficiency: 'beginner' })}>Add skill</Button></div>
            {form.skills.map((item, index) => (
              <div className="cc-profile-repeatable cc-profile-skill-row" key={`skill-${index}`}>
                <label className="cc-auth-field"><span className="cc-type-caption cc-auth-label">Skill name *</span><input className="cc-text-input cc-auth-input" value={item.name} onChange={(event) => updateCollection('skills', index, 'name', event.target.value)} minLength="2" maxLength="80" required /></label>
                <label className="cc-auth-field"><span className="cc-type-caption cc-auth-label pr-2">Proficiency</span><select className="cc-text-input cc-auth-input" value={item.proficiency} onChange={(event) => updateCollection('skills', index, 'proficiency', event.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="expert">Expert</option></select></label>
                <Button variant="utility" type="button" onClick={() => removeCollectionItem('skills', index)}>Remove</Button>
              </div>
            ))}
          </section>

          <div className="cc-profile-submit"><Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save profile'}</Button></div>
        </form>
      </Card>
    </div>
  )
}

export default TraineeProfilePage
