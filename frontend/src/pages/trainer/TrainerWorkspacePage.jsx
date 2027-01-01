import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  addTrainerCertificate, addTrainerExperience, addTrainerQualification, addTrainerSkill,
  createTrainerCourse, deleteTrainerCertificate, deleteTrainerCourse, deleteTrainerDocument, deleteTrainerExperience,
  deleteTrainerQualification, deleteTrainerSkill, getAssignedRequirements, getTrainerAnalytics,
  getTrainerAssessments, getTrainerAssessmentAttempts, getTrainerCourses, getTrainerDashboard,
  getTrainerDocumentUrl, getTrainerEnrollments, getTrainerModules, getTrainerProfile,
  getTrainerProgress, submitTrainerCourse, updateTrainerCourse,
  updateTrainerProfile, uploadTrainerDocument, uploadTrainerProfileImage,
  removeTrainerProfileImage, updateTrainerCertificate, updateTrainerExperience,
  updateTrainerQualification, updateTrainerSkill, updateTrainerDocument, replaceTrainerDocument,
} from '../../api/trainer.js'
import { getApiErrorMessage } from '../../api/client.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Table from '../../components/ui/Table.jsx'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import ProfileImageControls from '../../components/account/ProfileImageControls.jsx'
import TrainerDashboard from '../../components/trainer/dashboard/TrainerDashboard.jsx'
import TrainerCourseWorkspace from '../../components/trainer/TrainerCourseWorkspace.jsx'
import { ChevronDown, ChevronLeft, X } from 'lucide-react'
import usePageMotion from '../../hooks/usePageMotion.js'
import { useAuthStore } from '../../stores/auth.store.js'

const idOf = (value) => value?._id || value?.id || value
const listOf = (response) => response?.data?.data || response?.data || []
const statusTone = (value) => ({ published: 'success', approved: 'success', completed: 'success', active: 'success', submitted: 'warning', pending: 'warning', rejected: 'danger', archived: 'muted', enrolled: 'info' }[String(value).toLowerCase()] || 'default')
const Status = ({ value }) => <Badge tone={statusTone(value)}>{value || '—'}</Badge>
const saveTrainerCollection = (kind, id, payload) => {
  const updates = {
    qualifications: updateTrainerQualification,
    skills: updateTrainerSkill,
    certificates: updateTrainerCertificate,
    experience: updateTrainerExperience,
  }
  const creates = {
    qualifications: addTrainerQualification,
    skills: addTrainerSkill,
    certificates: addTrainerCertificate,
    experience: addTrainerExperience,
  }
  return id ? updates[kind](id, payload) : creates[kind](payload)
}
const deleteTrainerCollection = (kind, id) => {
  const deletes = {
    qualifications: deleteTrainerQualification,
    skills: deleteTrainerSkill,
    certificates: deleteTrainerCertificate,
    experience: deleteTrainerExperience,
  }
  return deletes[kind](id)
}

const TrainerWorkspacePage = ({ initialView }) => {
  const { view: routeView = 'dashboard', courseId } = useParams()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const view = initialView || routeView
  const initialRequirementId = searchParams.get('requirementId') || ''
  const viewKey = `${view}:${courseId || ''}`
  const currentViewKeyRef = useRef(viewKey)
  currentViewKeyRef.current = viewKey
  const requestIdRef = useRef(0)
  const profileInitializedKeyRef = useRef('')
  const [state, setState] = useState({ key: '', loading: true, error: '', data: null })
  const [action, setAction] = useState({ id: '', error: '', success: '' })
  const [profileForm, setProfileForm] = useState({ phone: '', bio: '', industryExperience: '', teachingExperience: '' })
  const [page, setPage] = useState(1)
  const [profileImage, setProfileImage] = useState('')
  const setAuthProfileImage = useAuthStore((state) => state.setProfileImage)
  const motionRef = useRef(null)

  const load = useCallback(async () => {
    const requestKey = `${view}:${courseId || ''}`
    const requestId = ++requestIdRef.current
    setState((current) => current.key === requestKey
      ? { ...current, loading: true, error: '' }
      : { key: requestKey, loading: true, error: '', data: null })
    try {
      let response
      if (view === 'dashboard') response = await getTrainerDashboard()
      else if (view === 'profile') response = await getTrainerProfile()
      else if (view === 'requirements') {
        const [requirementsResponse, coursesResponse] = await Promise.all([
          getAssignedRequirements(),
          getTrainerCourses(),
        ])
        response = {
          data: {
            requirements: listOf(requirementsResponse),
            courses: listOf(coursesResponse),
          },
        }
      }
      else if (view === 'courses') {
        const [coursesResponse, requirementsResponse] = await Promise.all([getTrainerCourses(), getAssignedRequirements()])
        response = { data: { courses: listOf(coursesResponse), requirements: listOf(requirementsResponse) } }
      }
      else if (view === 'course' && courseId) {
        const [modulesResponse, coursesResponse] = await Promise.all([
          getTrainerModules(courseId),
          getTrainerCourses(),
        ])
        const course = listOf(coursesResponse).find((item) => String(idOf(item)) === String(courseId))
        if (!course) throw new Error('Course not found in your trainer workspace.')
        response = { data: { modules: listOf(modulesResponse), course } }
      }
      else if (view === 'monitoring' && courseId) response = await getTrainerAnalytics(courseId)
      else response = await getTrainerCourses()
      if (requestId !== requestIdRef.current || currentViewKeyRef.current !== requestKey) return
      setState({ key: requestKey, loading: false, error: '', data: response.data })
      if (view === 'profile' && profileInitializedKeyRef.current !== requestKey) {
        const profile = response.data?.data || response.data || {}
        setProfileForm({ phone: profile.phone || '', bio: profile.bio || '', industryExperience: profile.industryExperience ?? '', teachingExperience: profile.teachingExperience ?? '' })
        setProfileImage(profile.userId?.profileImage || '')
        profileInitializedKeyRef.current = requestKey
      }
    } catch (error) {
      if (requestId !== requestIdRef.current || currentViewKeyRef.current !== requestKey) return
      setState((current) => ({
        key: requestKey,
        loading: false,
        error: getApiErrorMessage(error),
        data: current.key === requestKey ? current.data : null,
      }))
    }
  }, [courseId, view])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    setAction({ id: '', error: '', success: '' })
    setPage(1)
  }, [viewKey])

  useEffect(() => {
    const message = location.state?.assessmentSuccess
    if (!message || view !== 'course') return
    setAction({ id: '', error: '', success: message })
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate, view])

  useEffect(() => {
    if (!action.success) return undefined
    const timeoutId = window.setTimeout(() => {
      setAction((current) => ({ ...current, success: '' }))
    }, 4000)
    return () => window.clearTimeout(timeoutId)
  }, [action.success, viewKey])

  const title = ({ dashboard: 'Trainer dashboard', profile: 'Trainer profile', requirements: 'Assigned requirements', courses: 'My courses', course: 'Course workspace', monitoring: 'Learner monitoring' }[view] || 'Trainer workspace')
  const hasCurrentData = state.key === viewKey && state.data !== null

  usePageMotion({
    rootRef: motionRef,
    isReady: hasCurrentData,
    spotlightKey: view === 'dashboard' && hasCurrentData ? viewKey : '',
  })

  const run = async (id, fn, { refresh = true } = {}) => {
    const operationKey = currentViewKeyRef.current
    setAction({ id, error: '', success: '' })
    setState((current) => current.key === operationKey ? { ...current, error: '' } : current)
    try {
      await fn()
      if (operationKey !== currentViewKeyRef.current) return true
      if (refresh) await load()
      if (operationKey === currentViewKeyRef.current) setAction({ id: '', error: '', success: 'Changes saved successfully.' })
      return true
    } catch (error) {
      if (operationKey === currentViewKeyRef.current) setAction({ id: '', error: getApiErrorMessage(error), success: '' })
      return false
    } finally {
      setAction((current) => current.id === id ? { ...current, id: '' } : current)
    }
  }
  const storeCourse = (course) => {
    setState((current) => {
      if (current.key !== currentViewKeyRef.current || !current.key.startsWith('courses:')) return current
      const currentData = current.data?.data || current.data || {}
      if (!Array.isArray(currentData.courses)) return current
      const courses = [course, ...currentData.courses.filter((item) => idOf(item) !== idOf(course))]
      const nextData = { ...currentData, courses }
      return {
        ...current,
        data: current.data?.data ? { ...current.data, data: nextData } : nextData,
      }
    })
  }
  const runCourseAction = (id, operation) => run(id, async () => {
    const response = await operation()
    const course = response?.data?.data
    if (!course?._id) throw new Error('The updated course was not returned by the server.')
    storeCourse(course)
  }, { refresh: false })

  if (!hasCurrentData) return view === 'course'
    ? <div className="cc-page-stack cc-trainer-loading-stack">
      <div className="cc-trainer-course-workspace cc-trainer-course-workspace-loading" aria-busy={!state.error}>
        <header className="cc-trainer-course-workspace-header">
          <Link className="cc-trainer-course-back" to="/trainer/courses"><ChevronLeft size={18} aria-hidden="true" /> Back</Link>
          <div className="cc-trainer-course-workspace-title-row">
            <h1 className="cc-type-heading-2 cc-trainer-course-title-placeholder" aria-label="Loading course">
              <span aria-hidden="true" />
            </h1>
          </div>
        </header>
        {state.key === viewKey && state.error
          ? <ErrorState message={state.error} onRetry={load} />
          : <LoadingState label="Loading course…" />}
      </div>
    </div>
    : <div className="cc-page-stack cc-trainer-loading-stack"><PageHeader eyebrow={['requirements', 'courses'].includes(view) ? '' : 'Trainer workspace'} title={title} description="Manage your approved training work." />{state.key === viewKey && state.error ? <ErrorState message={state.error} onRetry={load} /> : <LoadingState label="Loading trainer workspace…" />}</div>
  const data = state.data?.data || state.data || {}
  return <div ref={motionRef} className={`cc-page-stack ${view === 'profile' ? 'cc-trainer-profile-stack' : 'cc-trainer-motion-root'}`}>
    {view !== 'course' ? <PageHeader eyebrow={['requirements', 'courses'].includes(view) ? '' : 'Trainer workspace'} title={title} description="Manage your approved training work." className={view === 'courses' ? '' : 'cc-page-reveal'} /> : null}
    {state.loading ? <div className="cc-trainer-refresh" role="status"><span aria-hidden="true" />Refreshing…</div> : null}
    {state.error ? <ErrorState message={state.error} onRetry={load} /> : null}
    {view !== 'profile' ? <FormFeedback error={view === 'course' ? '' : action.error} success={action.success} /> : null}
    {view === 'dashboard' ? <TrainerDashboard data={data} /> : null}
    {view === 'profile' ? <Profile
      data={data}
      profileImage={profileImage}
      form={profileForm}
      setForm={setProfileForm}
      onSave={(payload) => updateTrainerProfile(payload)}
      onProfileImageUpload={async (file) => {
        const body = new FormData()
        body.append('file', file)
        const response = await uploadTrainerProfileImage(body)
        const image = response.data?.data?.profileImage || ''
        setProfileImage(image)
        setAuthProfileImage(image)
      }}
      onProfileImageRemove={async () => {
        await removeTrainerProfileImage()
        setProfileImage('')
        setAuthProfileImage('')
      }}
      onDocumentUpload={(file, metadata, config) => {
        const body = new FormData()
        body.append('file', file)
        body.append('title', metadata.title)
        body.append('documentType', metadata.documentType)
        return uploadTrainerDocument(body, config)
      }}
      onDocumentUpdate={(id, payload) => updateTrainerDocument(id, payload)}
      onDocumentReplace={(id, file) => {
        const body = new FormData()
        body.append('file', file)
        return replaceTrainerDocument(id, body)
      }}
      onDocumentDelete={(id) => deleteTrainerDocument(id)}
      onDocumentView={async (id) => {
        const response = await getTrainerDocumentUrl(id)
        const url = response.data?.data?.url
        if (!url) throw new Error('A secure document link was not returned.')
        window.open(url, '_blank', 'noopener,noreferrer')
      }}
      onCollectionSave={saveTrainerCollection}
      onCollectionDelete={deleteTrainerCollection}
      onRefreshProfile={getTrainerProfile}
    /> : null}
    {view === 'requirements' ? <div className="cc-page-reveal"><Requirements data={data} /></div> : null}
    {view === 'courses' ? <div className="cc-page-reveal"><Courses
      data={data}
      initialRequirementId={initialRequirementId}
      actionId={action.id}
      onCreate={(requirementId, payload) => runCourseAction(requirementId, () => createTrainerCourse(requirementId, payload))}
      onUpdate={(id, payload) => runCourseAction(id, () => updateTrainerCourse(id, payload))}
      onSubmit={(id) => runCourseAction(id, () => submitTrainerCourse(id))}
      onDelete={(id) => run(id, () => deleteTrainerCourse(id), { refresh: true })}
    /></div> : null}
    {view === 'course' ? <div className="cc-page-reveal"><TrainerCourseWorkspace
      key={courseId}
      courseId={courseId}
      course={data.course}
      modules={Array.isArray(data.modules) ? data.modules : []}
      actionId={action.id}
      onAction={(id, operation) => run(id, operation, { refresh: false })}
    /></div> : null}
    {view === 'monitoring' ? <div className="cc-page-reveal"><Monitoring key={courseId} courseId={courseId} analytics={data} page={page} setPage={setPage} /></div> : null}
  </div>
}

const emptyCourseForm = {
  requirementId: '',
  title: '',
  description: '',
  duration: '',
  level: 'beginner',
  learningObjectives: [''],
  prerequisites: [''],
}
const coursePayload = (form, isPublished = false) => ({
  title: form.title.trim(),
  description: form.description.trim(),
  learningObjectives: form.learningObjectives.map((item) => item.trim()).filter(Boolean),
  ...(!isPublished ? {
    prerequisites: form.prerequisites.map((item) => item.trim()).filter(Boolean),
  } : {}),
  ...(!isPublished ? {
    duration: form.duration ? Number(form.duration) : undefined,
    level: form.level,
  } : {}),
})
const currentYear = new Date().getFullYear()
const trainerCollectionFields = {
  qualifications: [
    { key: 'degree', label: 'Degree', required: true, maxLength: 200 },
    { key: 'institution', label: 'Institution', required: true, maxLength: 200 },
    { key: 'specialization', label: 'Specialization', maxLength: 200 },
    { key: 'passingYear', label: 'Passing year', type: 'number', min: 1900, max: currentYear },
  ],
  skills: [
    { key: 'name', label: 'Skill name', required: true, minLength: 2, maxLength: 80 },
    { key: 'proficiency', label: 'Proficiency', type: 'select' },
  ],
  certificates: [
    { key: 'title', label: 'Title', required: true, maxLength: 200 },
    { key: 'issuingOrganization', label: 'Issuing organization', maxLength: 200 },
    { key: 'issueDate', label: 'Issue date', type: 'date', required: true },
    { key: 'expiryDate', label: 'Expiry date', type: 'date' },
  ],
  experience: [
    { key: 'title', label: 'Title', required: true, inputRequired: false, maxLength: 200 },
    { key: 'organization', label: 'Organization', maxLength: 200, required: true },
    { key: 'role', label: 'Role', required: true, inputRequired: false, maxLength: 200 },
    { key: 'startDate', label: 'Start date', type: 'date', required: true },
    { key: 'endDate', label: 'End date', type: 'date' },
    { key: 'description', label: 'Description', type: 'textarea', maxLength: 2000 },
  ],
}
const emptyTrainerCollectionItem = {
  qualifications: { degree: '', institution: '', specialization: '', passingYear: '' },
  skills: { name: '', proficiency: 'beginner' },
  certificates: { title: '', issuingOrganization: '', issueDate: '', expiryDate: '' },
  experience: { title: '', organization: '', role: '', startDate: '', endDate: '', description: '' },
}
const collectionLabels = {
  qualifications: { title: 'Qualifications', singular: 'qualification' },
  skills: { title: 'Skills', singular: 'skill' },
  certificates: { title: 'Certificates', singular: 'certificate' },
  experience: { title: 'Experience', singular: 'experience' },
}
const collectionReferenceFields = {
  qualifications: ['document'],
  skills: ['skill', 'competency', 'document'],
  certificates: ['document'],
  experience: [],
}
const normalizeCollectionItem = (kind, item) => kind === 'skills'
  ? { ...item, proficiency: item.proficiency || 'beginner' }
  : item
const documentAccept = '.pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png'
const documentExtensions = new Set(['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'])
const imageDocumentExtensions = new Set(['jpg', 'jpeg', 'png'])
const documentMaxBytes = (file) => {
  const extension = file.name.split('.').pop()?.toLowerCase() || ''
  return (file.type.startsWith('image/') || imageDocumentExtensions.has(extension) ? 10 : 50) * 1024 * 1024
}
const documentSizeMessage = (file) => imageDocumentExtensions.has(file.name.split('.').pop()?.toLowerCase() || '')
  ? 'JPG and PNG files have a 10 MB default per-file limit.'
  : 'PDF, DOC, and DOCX files have a 50 MB default per-file limit.'
const objectIdPattern = /^[a-f\d]{24}$/i
const isObjectId = (value) => typeof value === 'string' && objectIdPattern.test(value)
const dateInputValue = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}
const collectionItemKey = (item) => item._id || item._localId
const profileFromResponse = (response) => response?.data?.data || response?.data || {}
const collectionPayload = (kind, item) => {
  const payload = {}
  for (const field of trainerCollectionFields[kind]) {
    const value = item[field.key]
    if (field.key === 'passingYear') {
      if (value !== '' && value !== undefined && value !== null) payload[field.key] = Number(value)
    } else if (field.type === 'date') {
      payload[field.key] = value ? dateInputValue(value) || null : null
    } else if (typeof value === 'string') {
      payload[field.key] = value.trim()
    } else if (value !== undefined) {
      payload[field.key] = value
    }
  }
  for (const field of collectionReferenceFields[kind]) {
    if (!Object.prototype.hasOwnProperty.call(item, field)) continue
    const value = item[field]
    payload[field] = value && typeof value === 'object' ? value._id || null : value
  }
  if (kind === 'skills') payload.proficiency = item.proficiency || 'beginner'
  return payload
}
const validateCollectionItem = (kind, item) => {
  const dateFields = new Set(['issueDate', 'expiryDate', 'startDate', 'endDate'])
  const value = (field) => dateFields.has(field)
    ? dateInputValue(item[field])
    : String(item[field] || '').trim()
  const validDate = (field) => !item[field] || Boolean(dateInputValue(item[field]))
  if (kind === 'qualifications') {
    const errors = {}
    if (!value('degree')) errors.degree = 'Degree is required.'
    else if (value('degree').length > 200) errors.degree = 'Degree cannot exceed 200 characters.'
    if (!value('institution')) errors.institution = 'Institution is required.'
    else if (value('institution').length > 200) errors.institution = 'Institution cannot exceed 200 characters.'
    if (value('specialization').length > 200) errors.specialization = 'Specialization cannot exceed 200 characters.'
    if (value('passingYear') && (!/^\d{4}$/.test(value('passingYear')) || Number(item.passingYear) < 1900 || Number(item.passingYear) > currentYear)) {
      errors.passingYear = `Passing year must be a four-digit year from 1900 through ${currentYear}.`
    }
    return errors
  }
  if (kind === 'skills') {
    if (value('name').length < 2 || value('name').length > 80) return 'Skill name must be between 2 and 80 characters.'
    if (!['beginner', 'intermediate', 'advanced', 'expert'].includes(item.proficiency)) return 'Choose a valid proficiency level.'
  }
  if (kind === 'certificates') {
    const errors = {}
    if (!value('title')) errors.title = 'Certificate title is required.'
    else if (value('title').length > 200) errors.title = 'Certificate title cannot exceed 200 characters.'
    if (!item.issueDate) errors.issueDate = 'Issue date is required.'
    else if (!validDate('issueDate')) errors.issueDate = 'Enter a valid issue date.'
    if (value('issuingOrganization').length > 200) errors.issuingOrganization = 'Issuing organization cannot exceed 200 characters.'
    if (item.expiryDate && !validDate('expiryDate')) errors.expiryDate = 'Enter a valid expiry date.'
    if (validDate('issueDate') && validDate('expiryDate') && value('expiryDate') && value('expiryDate') < value('issueDate')) {
      errors.expiryDate = 'Expiry date cannot be before the issue date.'
    }
    return errors
  }
  if (kind === 'experience') {
    const errors = {}
    if (!value('title') && !value('role')) {
      errors.title = 'Enter a title or role.'
      errors.role = 'Enter a title or role.'
    }
    if (['title', 'role'].some((field) => value(field).length > 200)) {
      if (value('title').length > 200) errors.title = 'Title cannot exceed 200 characters.'
      if (value('role').length > 200) errors.role = 'Role cannot exceed 200 characters.'
    }
    if (!value('organization')) errors.organization = 'Organization is required.'
    else if (value('organization').length > 200) errors.organization = 'Organization cannot exceed 200 characters.'
    if (!item.startDate) errors.startDate = 'Start date is required.'
    else if (!validDate('startDate')) errors.startDate = 'Enter a valid start date.'
    if (value('description').length > 2000) errors.description = 'Description cannot exceed 2000 characters.'
    if (item.endDate && !validDate('endDate')) errors.endDate = 'Enter a valid end date.'
    if (validDate('startDate') && validDate('endDate') && value('endDate') && value('endDate') < value('startDate')) {
      errors.endDate = 'End date cannot be before the start date.'
    }
    return errors
  }
  return ''
}

const Profile = ({
  data,
  profileImage,
  form,
  setForm,
  onSave,
  onProfileImageUpload,
  onProfileImageRemove,
  onDocumentUpload,
  onDocumentUpdate,
  onDocumentReplace,
  onDocumentDelete,
  onDocumentView,
  onCollectionSave,
  onCollectionDelete,
  onRefreshProfile,
}) => {
  const [collections, setCollections] = useState(() => ({
    qualifications: [...(data.qualifications || [])],
    skills: (data.skills || []).map((item) => normalizeCollectionItem('skills', item)),
    certificates: [...(data.certificates || [])],
    experience: [...(data.experience || [])],
  }))
  const [documents, setDocuments] = useState(() => [...(data.documents || [])])
  const [documentQueue, setDocumentQueue] = useState([])
  const [documentEditForms, setDocumentEditForms] = useState({})
  const [sectionFeedback, setSectionFeedback] = useState({})
  const [collectionFieldErrors, setCollectionFieldErrors] = useState({})
  const [openSections, setOpenSections] = useState(() => new Set())
  const [openItems, setOpenItems] = useState(() => new Set())
  const [dirtyItems, setDirtyItems] = useState(() => new Set())
  const [uploadedExpanded, setUploadedExpanded] = useState(false)
  const [focusTarget, setFocusTarget] = useState('')
  const [busyKeys, setBusyKeys] = useState(() => new Set())
  const [documentUploading, setDocumentUploading] = useState(false)
  const feedbackTimers = useRef(new Map())
  const queueRemovalTimers = useRef(new Map())
  const busyKeysRef = useRef(new Set())
  const nextLocalId = useRef(0)
  const nextQueueId = useRef(0)
  const documentReplacementSequenceRef = useRef(0)
  const documentInputRef = useRef(null)
  const replacementInputRefs = useRef(new Map())
  const focusableRefs = useRef(new Map())

  useEffect(() => () => {
    feedbackTimers.current.forEach((timer) => window.clearTimeout(timer))
    feedbackTimers.current.clear()
    queueRemovalTimers.current.forEach((timer) => window.clearTimeout(timer))
    queueRemovalTimers.current.clear()
  }, [])

  useEffect(() => {
    if (!focusTarget) return
    const target = focusableRefs.current.get(focusTarget)
    if (!target) return
    target.focus()
    setFocusTarget('')
  }, [focusTarget, openSections, openItems, documentQueue])

  const clearFeedback = (section) => {
    const timer = feedbackTimers.current.get(section)
    if (timer) window.clearTimeout(timer)
    feedbackTimers.current.delete(section)
    setSectionFeedback((current) => ({ ...current, [section]: {} }))
  }
  const showError = (section, message) => {
    const timer = feedbackTimers.current.get(section)
    if (timer) window.clearTimeout(timer)
    feedbackTimers.current.delete(section)
    setSectionFeedback((current) => ({ ...current, [section]: { error: message, success: '' } }))
  }
  const showSuccess = (section, message) => {
    const timer = feedbackTimers.current.get(section)
    if (timer) window.clearTimeout(timer)
    if (!message) {
      feedbackTimers.current.delete(section)
      setSectionFeedback((current) => ({ ...current, [section]: {} }))
      return
    }
    setSectionFeedback((current) => ({ ...current, [section]: { error: '', success: message } }))
    feedbackTimers.current.set(section, window.setTimeout(() => {
      setSectionFeedback((current) => (
        current[section]?.success === message
          ? { ...current, [section]: {} }
          : current
      ))
      feedbackTimers.current.delete(section)
    }, 4000))
  }
  const setBusy = (key, isBusy) => {
    if (isBusy) busyKeysRef.current.add(key)
    else busyKeysRef.current.delete(key)
    setBusyKeys(new Set(busyKeysRef.current))
  }
  const isBusy = (key) => busyKeys.has(key)
  const runProfileAction = async (section, key, operation, successMessage) => {
    if (busyKeysRef.current.has(key)) return false
    clearFeedback(section)
    setBusy(key, true)
    try {
      const result = await operation()
      const message = typeof successMessage === 'function' ? successMessage(result) : successMessage
      showSuccess(section, message)
      return true
    } catch (error) {
      showError(section, getApiErrorMessage(error))
      if (collectionLabels[section]) {
        const rowKey = key.startsWith(`collection:${section}:`) ? key.slice(`collection:${section}:`.length) : ''
        const firstField = trainerCollectionFields[section][0].key
        if (rowKey) openItemAndFocus(section, rowKey, firstField)
      } else if (section === 'documents') {
        setOpenSections((current) => new Set(current).add('documents'))
        setFocusTarget('documents:uploaded-toggle')
      }
      return false
    } finally {
      setBusy(key, false)
    }
  }

  const updateCollection = (kind, rowKey, field, value) => {
    clearFeedback(kind)
    const fieldErrorKey = `${kind}:${rowKey}`
    setCollectionFieldErrors((current) => {
      if (!current[fieldErrorKey]) return current
      const next = { ...current }
      delete next[fieldErrorKey]
      return next
    })
    setCollections((current) => ({
      ...current,
      [kind]: current[kind].map((item) => collectionItemKey(item) === rowKey ? { ...item, [field]: value } : item),
    }))
    setDirtyItems((current) => new Set(current).add(`${kind}:${rowKey}`))
  }
  const addCollection = (kind) => {
    nextLocalId.current += 1
    const item = { ...emptyTrainerCollectionItem[kind], _localId: `${kind}-${nextLocalId.current}` }
    const rowKey = collectionItemKey(item)
    setOpenSections((current) => new Set(current).add(kind))
    setOpenItems((current) => new Set(current).add(`${kind}:${rowKey}`))
    setDirtyItems((current) => new Set(current).add(`${kind}:${rowKey}`))
    setFocusTarget(`${kind}:${rowKey}:${trainerCollectionFields[kind][0].key}`)
    setCollections((current) => ({
      ...current,
      [kind]: [...current[kind], item],
    }))
  }
  const toggleSection = (section) => setOpenSections((current) => {
    const next = new Set(current)
    if (next.has(section)) next.delete(section)
    else next.add(section)
    return next
  })
  const toggleItem = (kind, rowKey) => setOpenItems((current) => {
    const key = `${kind}:${rowKey}`
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })
  const openItemAndFocus = (kind, rowKey, fieldKey) => {
    setOpenSections((current) => new Set(current).add(kind))
    setOpenItems((current) => new Set(current).add(`${kind}:${rowKey}`))
    setFocusTarget(`${kind}:${rowKey}:${fieldKey}`)
  }
  const refreshCollection = async (kind) => {
    const refreshed = profileFromResponse(await onRefreshProfile())
    if (!Array.isArray(refreshed[kind])) throw new Error(`The ${collectionLabels[kind].title.toLowerCase()} list could not be refreshed.`)
    setCollections((current) => ({ ...current, [kind]: refreshed[kind].map((item) => normalizeCollectionItem(kind, item)) }))
  }
  const saveCollection = async (kind, item) => {
    const rowKey = collectionItemKey(item)
    const fieldErrorKey = `${kind}:${rowKey}`
    const validation = validateCollectionItem(kind, item)
    if (typeof validation === 'string' && validation) {
      showError(kind, validation)
      return
    }
    if (validation && Object.keys(validation).length) {
      setCollectionFieldErrors((current) => ({ ...current, [fieldErrorKey]: validation }))
      const visibleErrors = Object.entries(validation).filter(([field]) => (
        kind !== 'experience' || !['title', 'role'].includes(field)
      ))
      if (kind === 'qualifications' || !visibleErrors.length) clearFeedback(kind)
      else showError(kind, visibleErrors[0][1])
      openItemAndFocus(kind, rowKey, Object.keys(validation)[0])
      return
    }
    setCollectionFieldErrors((current) => {
      const next = { ...current }
      delete next[fieldErrorKey]
      return next
    })
    const id = item._id || ''
    if (id && !isObjectId(id)) {
      showError(kind, 'This saved item has an invalid ID and cannot be saved.')
      return
    }
    const payload = collectionPayload(kind, item)
    const savedSuccessfully = await runProfileAction(kind, `collection:${kind}:${rowKey}`, async () => {
      const response = await onCollectionSave(kind, id, payload)
      const saved = response?.data?.data
      if (!saved?._id || !isObjectId(saved._id)) throw new Error('The saved item was not returned by the server.')
      const normalizedSaved = normalizeCollectionItem(kind, saved)
      setDirtyItems((current) => {
        const next = new Set(current)
        next.delete(fieldErrorKey)
        next.delete(`${kind}:${saved._id}`)
        return next
      })
      setCollections((current) => ({
        ...current,
        [kind]: current[kind].map((entry) => (
          collectionItemKey(entry) === rowKey
            ? { ...entry, ...normalizedSaved, ...(entry._localId ? { _localId: entry._localId } : {}) }
            : entry
        )),
      }))
      return saved
    }, `${collectionLabels[kind].singular[0].toUpperCase()}${collectionLabels[kind].singular.slice(1)} saved.`)
    if (!savedSuccessfully) openItemAndFocus(kind, rowKey, trainerCollectionFields[kind][0].key)
  }
  const removeCollection = async (kind, item) => {
    const rowKey = collectionItemKey(item)
    if (!item._id) {
      setCollections((current) => ({ ...current, [kind]: current[kind].filter((entry) => collectionItemKey(entry) !== rowKey) }))
      setDirtyItems((current) => {
        const next = new Set(current)
        next.delete(`${kind}:${rowKey}`)
        return next
      })
      showSuccess(kind, `Unsaved ${collectionLabels[kind].singular} removed.`)
      return
    }
    if (!isObjectId(item._id)) {
      showError(kind, 'This saved item has an invalid ID and cannot be removed.')
      return
    }
    if (!window.confirm(`Remove this ${collectionLabels[kind].singular}?`)) return

    await runProfileAction(kind, `collection:${kind}:${rowKey}`, async () => {
      try {
        await onCollectionDelete(kind, item._id)
        setCollections((current) => ({ ...current, [kind]: current[kind].filter((entry) => collectionItemKey(entry) !== rowKey) }))
        setDirtyItems((current) => {
          const next = new Set(current)
          next.delete(`${kind}:${rowKey}`)
          return next
        })
        return 'removed'
      } catch (error) {
        if (error.status !== 404) throw error
        setCollections((current) => ({ ...current, [kind]: current[kind].filter((entry) => collectionItemKey(entry) !== rowKey) }))
        setDirtyItems((current) => {
          const next = new Set(current)
          next.delete(`${kind}:${rowKey}`)
          return next
        })
        try {
          await refreshCollection(kind)
        } catch (refreshError) {
          throw new Error(`This item was already removed, but the list could not be refreshed: ${getApiErrorMessage(refreshError)}`)
        }
        return 'already-removed'
      }
    }, (result) => result === 'already-removed' ? 'This item was already removed.' : `${collectionLabels[kind].singular[0].toUpperCase()}${collectionLabels[kind].singular.slice(1)} removed.`)
  }

  const saveProfileDetails = (event) => {
    event.preventDefault()
    const phone = form.phone.trim()
    const bio = form.bio.trim()
    const experienceFields = ['industryExperience', 'teachingExperience']
    const invalidExperience = experienceFields.some((field) => form[field] !== '' && (!Number.isFinite(Number(form[field])) || Number(form[field]) < 0))
    if (phone.length > 30) return showError('details', 'Phone cannot exceed 30 characters.')
    if (bio.length > 500) return showError('details', 'Bio cannot exceed 500 characters.')
    if (invalidExperience) return showError('details', 'Experience must be a valid non-negative number.')
    const payload = { phone, bio }
    experienceFields.forEach((field) => { payload[field] = Number(form[field] || 0) })
    runProfileAction('details', 'profile-details', () => onSave(payload), 'Profile details saved.')
  }

  const runProfileImageAction = (operation, successMessage) => runProfileAction(
    'image',
    'profile-image',
    operation,
    successMessage,
  )

  const setQueueItem = (id, update) => setDocumentQueue((current) => current.map((item) => (
    item.id === id ? { ...item, ...(typeof update === 'function' ? update(item) : update) } : item
  )))
  const removeQueueItem = (id) => {
    const timer = queueRemovalTimers.current.get(id)
    if (timer) window.clearTimeout(timer)
    queueRemovalTimers.current.delete(id)
    setDocumentQueue((current) => current.filter((item) => item.id !== id))
  }
  const scheduleQueueRemoval = (id) => {
    const previousTimer = queueRemovalTimers.current.get(id)
    if (previousTimer) window.clearTimeout(previousTimer)
    queueRemovalTimers.current.set(id, window.setTimeout(() => {
      setDocumentQueue((current) => current.filter((item) => item.id !== id))
      queueRemovalTimers.current.delete(id)
    }, 3000))
  }
  const addDocumentFiles = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return
    const queuedItems = files.map((file) => {
        nextQueueId.current += 1
        const extension = file.name.split('.').pop()?.toLowerCase() || ''
        const invalidType = !documentExtensions.has(extension)
        const tooLarge = file.size > documentMaxBytes(file)
        return {
          id: `document-${nextQueueId.current}`,
          file,
          title: file.name,
          documentType: 'Credential',
          progress: 0,
          status: invalidType || tooLarge ? 'failed' : 'ready',
          message: invalidType
            ? 'Choose a PDF, DOC, DOCX, JPG, or PNG file.'
            : tooLarge
              ? documentSizeMessage(file)
              : '',
        }
      })
    setOpenSections((current) => new Set(current).add('documents'))
    setDocumentQueue((current) => [...current, ...queuedItems])
    setFocusTarget(`document-queue:${queuedItems[0].id}:title`)
  }
  const uploadDocuments = async () => {
    const pending = documentQueue.filter((item) => ['ready', 'failed'].includes(item.status))
    if (!pending.length) return
    clearFeedback('documents')
    setDocumentUploading(true)
    let uploadedCount = 0
    for (const queuedFile of pending) {
      const extension = queuedFile.file.name.split('.').pop()?.toLowerCase() || ''
      if (!documentExtensions.has(extension)) {
        setQueueItem(queuedFile.id, { status: 'failed', message: 'Choose a PDF, DOC, DOCX, JPG, or PNG file.' })
        continue
      }
      if (queuedFile.file.size > documentMaxBytes(queuedFile.file)) {
        setQueueItem(queuedFile.id, { status: 'failed', message: documentSizeMessage(queuedFile.file) })
        continue
      }
      if (queuedFile.title.trim().length < 2 || queuedFile.title.trim().length > 200) {
        setQueueItem(queuedFile.id, { status: 'failed', message: 'Title must be between 2 and 200 characters.' })
        continue
      }
      if (queuedFile.documentType.trim().length < 2 || queuedFile.documentType.trim().length > 100) {
        setQueueItem(queuedFile.id, { status: 'failed', message: 'Document type must be between 2 and 100 characters.' })
        continue
      }
      setQueueItem(queuedFile.id, { status: 'uploading', progress: 0, message: '' })
      try {
        const response = await onDocumentUpload(
          queuedFile.file,
          { title: queuedFile.title.trim(), documentType: queuedFile.documentType.trim() },
          {
            onUploadProgress: (progressEvent) => {
              if (!progressEvent.total) return
              const progress = Math.round((progressEvent.loaded / progressEvent.total) * 100)
              setQueueItem(queuedFile.id, { progress })
            },
          },
        )
        const uploadedDocument = response?.data?.data
        if (!uploadedDocument?._id || !isObjectId(uploadedDocument._id)) throw new Error('The uploaded document was not returned by the server.')
        setDocuments((current) => [uploadedDocument, ...current.filter((document) => document._id !== uploadedDocument._id)])
        setQueueItem(queuedFile.id, { status: 'uploaded', progress: 100, message: 'Uploaded successfully.' })
        scheduleQueueRemoval(queuedFile.id)
        uploadedCount += 1
      } catch (error) {
        const message = error.status === 429
          ? getApiErrorMessage(error) || 'Upload limit reached. Please try again later.'
          : getApiErrorMessage(error)
        setQueueItem(queuedFile.id, { status: 'failed', message })
      }
    }
    setDocumentUploading(false)
    showSuccess('documents', uploadedCount ? `${uploadedCount} file${uploadedCount === 1 ? '' : 's'} uploaded.` : '')
  }
  const deleteDocument = async (document) => {
    if (!isObjectId(document._id)) {
      showError('documents', 'This document has an invalid ID and cannot be removed.')
      return
    }
    if (!window.confirm(`Delete "${document.title}"?`)) return
    await runProfileAction('documents', `document-delete:${document._id}`, async () => {
      try {
        await onDocumentDelete(document._id)
        setDocuments((current) => current.filter((entry) => entry._id !== document._id))
        return 'deleted'
      } catch (error) {
        if (error.status !== 404) throw error
        setDocuments((current) => current.filter((entry) => entry._id !== document._id))
        let refreshed
        try {
          refreshed = profileFromResponse(await onRefreshProfile())
        } catch (refreshError) {
          throw new Error(`This document was already removed, but the document list could not be refreshed: ${getApiErrorMessage(refreshError)}`)
        }
        if (!Array.isArray(refreshed.documents)) throw new Error('This document was already removed, but the document list could not be refreshed.')
        setDocuments(refreshed.documents)
        return 'already-removed'
      }
    }, (result) => result === 'already-removed' ? 'This document was already removed.' : 'Document deleted.')
  }
  const viewDocument = (document) => {
    if (!isObjectId(document._id)) {
      showError('documents', 'This document has an invalid ID and cannot be opened.')
      return
    }
    runProfileAction('documents', `document-view:${document._id}`, () => onDocumentView(document._id), '')
  }
  const saveDocumentEdit = async (document) => {
    const id = String(document._id)
    const form = documentEditForms[id]
    if (!form) return
    if (form.title.trim().length < 2 || form.title.trim().length > 200) {
      showError('documents', 'Document title must be between 2 and 200 characters.')
      return
    }
    if (form.documentType.trim().length < 2 || form.documentType.trim().length > 100) {
      showError('documents', 'Document type must be between 2 and 100 characters.')
      return
    }
    await runProfileAction('documents', `document-edit:${id}`, async () => {
      const response = await onDocumentUpdate(id, { title: form.title.trim(), documentType: form.documentType.trim() })
      const updated = response?.data?.data
      if (!updated?._id) throw new Error('The updated document was not returned by the server.')
      setDocuments((current) => current.map((entry) => entry._id === id ? updated : entry))
      setDocumentEditForms((current) => {
        const next = { ...current }
        delete next[id]
        return next
      })
    }, 'Document metadata updated.')
  }
  const replaceDocument = async (document, file) => {
    const id = String(document._id)
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase() || ''
    if (!documentExtensions.has(extension)) {
      showError('documents', 'Choose a PDF, DOC, DOCX, JPG, or PNG file.')
      return
    }
    if (file.size > documentMaxBytes(file)) {
      showError('documents', documentSizeMessage(file))
      return
    }
    if (!window.confirm(`Replace "${document.title}" with "${file.name}"?`)) return
    const replacementSequence = ++documentReplacementSequenceRef.current
    await runProfileAction('documents', `document-replace:${id}`, async () => {
      const response = await onDocumentReplace(id, file)
      let updated = response?.data?.data
      if (!updated?._id || !updated.originalName) {
        const refreshed = profileFromResponse(await onRefreshProfile())
        if (!Array.isArray(refreshed.documents)) throw new Error('The replacement document could not be refreshed.')
        updated = refreshed.documents.find((entry) => String(entry._id) === id)
      }
      if (!updated?._id || !updated.originalName) throw new Error('The replacement document was not returned by the server.')
      if (replacementSequence !== documentReplacementSequenceRef.current) return
      setDocuments((current) => current.map((entry) =>
        String(entry._id) === id
          ? { ...entry, ...updated, _id: entry._id }
          : entry,
      ))
    }, 'Document file replaced.')
  }
  const waitingDocumentCount = documentQueue.filter((item) => ['ready', 'failed'].includes(item.status)).length
  const formatSummaryDate = (value) => {
    if (!value) return ''
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' }).format(date)
  }
  const collectionSummary = (kind, item) => {
    if (kind === 'qualifications') return [item.degree, item.institution].filter(Boolean).join(' · ') || 'New qualification'
    if (kind === 'skills') return [item.name, item.proficiency].filter(Boolean).join(' · ') || 'New skill'
    if (kind === 'certificates') return [item.title, item.issuingOrganization].filter(Boolean).join(' · ') || 'New certificate'
    const position = item.title || item.role
    const dates = [formatSummaryDate(item.startDate), item.endDate ? formatSummaryDate(item.endDate) : item.startDate ? 'Present' : ''].filter(Boolean).join(' – ')
    return [position, item.organization, dates].filter(Boolean).join(' · ') || 'New experience'
  }

  return <>
    <Card className="cc-page-reveal cc-trainer-profile-card">
      <ProfileImageControls
        profileImage={profileImage}
        fullName={data.userId?.fullName}
        email={data.userId?.email}
        status={data.userId?.accountStatus || 'Not available'}
        statusTone={data.userId?.accountStatus === 'active' ? 'success' : 'danger'}
        secondaryStatus={data.userId?.approvalStatus ? `Approval: ${data.userId.approvalStatus}` : ''}
        secondaryStatusTone={data.userId?.approvalStatus === 'approved' ? 'success' : data.userId?.approvalStatus === 'rejected' ? 'danger' : 'warning'}
        isBusy={isBusy('profile-image')}
        error={sectionFeedback.image?.error}
        success={sectionFeedback.image?.success}
        onUpload={(file) => runProfileImageAction(() => onProfileImageUpload(file), 'Profile picture uploaded.')}
        onRemove={() => runProfileImageAction(onProfileImageRemove, 'Profile picture removed.')}
      />
    </Card>

    <Card className="cc-page-reveal cc-trainer-profile-card">
      <form className="cc-profile-form" onSubmit={saveProfileDetails}>
        <h2 className="cc-type-heading-3">Basic details</h2>
        <FormFeedback error={sectionFeedback.details?.error} success={sectionFeedback.details?.success} />
        <div className="cc-profile-form-grid">
          <label className="cc-auth-field">
            <span className="cc-type-body-sm cc-auth-label">Phone</span>
            <input className="cc-text-input cc-auth-input" name="phone" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} maxLength="30" />
          </label>
          <label className="cc-auth-field">
            <span className="cc-type-body-sm cc-auth-label">Industry experience</span>
            <input className="cc-text-input cc-auth-input" name="industryExperience" type="number" min="0" step="any" value={form.industryExperience} onChange={(event) => setForm((current) => ({ ...current, industryExperience: event.target.value }))} />
          </label>
          <label className="cc-auth-field">
            <span className="cc-type-body-sm cc-auth-label">Teaching experience</span>
            <input className="cc-text-input cc-auth-input" name="teachingExperience" type="number" min="0" step="any" value={form.teachingExperience} onChange={(event) => setForm((current) => ({ ...current, teachingExperience: event.target.value }))} />
          </label>
        </div>
        <label className="cc-auth-field">
          <span className="cc-type-body-sm cc-auth-label">Bio</span>
          <textarea className="cc-text-input cc-profile-textarea" name="bio" value={form.bio} onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))} maxLength="500" rows="4" />
        </label>
        <div className="cc-profile-submit">
          <Button type="submit" disabled={isBusy('profile-details')}>{isBusy('profile-details') ? 'Saving…' : 'Save profile'}</Button>
        </div>
      </form>
    </Card>

    {Object.entries(collectionLabels).map(([kind, labels]) => (
      <Card className="cc-page-reveal cc-trainer-profile-card" key={kind}>
        <section className="cc-trainer-profile-collection" aria-labelledby={`trainer-${kind}-title`}>
          <div className="cc-trainer-accordion-heading">
            <button
              id={`trainer-${kind}-title`}
              className="cc-trainer-accordion-toggle"
              type="button"
              aria-expanded={openSections.has(kind)}
              aria-controls={`trainer-${kind}-panel`}
              onClick={() => toggleSection(kind)}
            >
              <ChevronDown className="cc-trainer-accordion-chevron" size={18} aria-hidden="true" />
              <span className="cc-type-heading-3">{labels.title}</span>
              <span className="cc-trainer-accordion-count">({collections[kind].length})</span>
            </button>
            <Button variant="utility" type="button" onClick={() => addCollection(kind)}>Add {labels.singular}</Button>
          </div>
          <div id={`trainer-${kind}-panel`} className={`cc-trainer-accordion-panel${openSections.has(kind) ? ' is-open' : ''}`} aria-hidden={!openSections.has(kind)} inert={!openSections.has(kind)}>
            <div className="cc-trainer-accordion-panel-content">
          <FormFeedback error={sectionFeedback[kind]?.error} success={sectionFeedback[kind]?.success} />
          {collections[kind].length ? <div className="cc-trainer-profile-rows">
            {collections[kind].map((item) => {
              const rowKey = collectionItemKey(item)
              const operationKey = `collection:${kind}:${rowKey}`
              const itemKey = `${kind}:${rowKey}`
              const itemIsOpen = openItems.has(itemKey)
              const itemPanelId = `trainer-${kind}-item-${rowKey}-panel`
              const itemSummaryId = `trainer-${kind}-item-${rowKey}-toggle`
              const fields = trainerCollectionFields[kind]
              const rowErrors = collectionFieldErrors[`${kind}:${rowKey}`] || {}
              const experienceTitleRoleFields = kind === 'experience'
                ? fields.filter((field) => ['title', 'role'].includes(field.key))
                : []
              const otherFields = kind === 'experience'
                ? fields.filter((field) => !['title', 'role'].includes(field.key))
                : fields
              const titleRoleEmpty = kind === 'experience' && !String(item.title || '').trim() && !String(item.role || '').trim()
              const titleRoleError = titleRoleEmpty && Boolean(rowErrors.title || rowErrors.role)
              const renderField = (field) => {
                const value = field.type === 'date' ? dateInputValue(item[field.key]) : item[field.key] ?? ''
                const minDate = field.key === 'expiryDate' ? dateInputValue(item.issueDate) : field.key === 'endDate' ? dateInputValue(item.startDate) : undefined
                const isExperienceTitleRole = kind === 'experience' && ['title', 'role'].includes(field.key)
                const fieldError = titleRoleError && isExperienceTitleRole ? '' : rowErrors[field.key]
                const fieldErrorId = `${kind}:${rowKey}-${field.key}-error`
                const sharedTitleRoleMessageId = `experience-title-role-${rowKey}-message`
                const describedBy = isExperienceTitleRole
                  ? [titleRoleEmpty ? sharedTitleRoleMessageId : '', fieldError ? fieldErrorId : ''].filter(Boolean).join(' ')
                  : fieldError ? fieldErrorId : ''
                const validationProps = {
                  ...((titleRoleError && isExperienceTitleRole) || fieldError ? { 'aria-invalid': true } : {}),
                  ...(describedBy ? { 'aria-describedby': describedBy } : {}),
                }
                const fieldRef = (element) => {
                  const key = `${kind}:${rowKey}:${field.key}`
                  if (element) focusableRefs.current.set(key, element)
                  else focusableRefs.current.delete(key)
                }
                const fieldClassName = kind === 'experience' && field.key === 'description' ? 'cc-auth-field cc-trainer-profile-wide-field' : 'cc-auth-field'
                const showRequired = field.required && !isExperienceTitleRole
                return <label className={fieldClassName} key={field.key}>
                  <span className="cc-type-body-sm cc-auth-label">{field.label}{showRequired ? ' *' : ''}</span>
                  {field.type === 'select' ? <span className="cc-admin-select-wrap">
                    <select ref={fieldRef} className="cc-text-input cc-auth-input cc-admin-select" value={value || 'beginner'} onChange={(event) => updateCollection(kind, rowKey, field.key, event.target.value)} disabled={isBusy(operationKey)} {...validationProps}>
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                    <option value="expert">Expert</option>
                    </select>
                    <ChevronDown className="cc-admin-select-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
                  </span> : field.type === 'textarea' ? <textarea ref={fieldRef} className="cc-text-input cc-profile-textarea" value={value} maxLength={field.maxLength} onChange={(event) => updateCollection(kind, rowKey, field.key, event.target.value)} disabled={isBusy(operationKey)} {...validationProps} /> : <input
                    className="cc-text-input cc-auth-input"
                    type={field.type || 'text'}
                    value={value}
                    required={field.inputRequired ?? field.required}
                    min={field.min ?? minDate}
                    max={field.max}
                    minLength={field.minLength}
                    maxLength={field.maxLength}
                    step={field.type === 'number' ? '1' : undefined}
                    ref={fieldRef}
                    onChange={(event) => updateCollection(kind, rowKey, field.key, event.target.value)}
                    disabled={isBusy(operationKey)}
                    {...validationProps}
                  />}
                  {fieldError ? <span className="cc-type-caption cc-trainer-field-error" id={fieldErrorId} role="alert">{fieldError}</span> : null}
                </label>
              }
              return <div className="cc-trainer-profile-item" key={rowKey}>
                <div className="cc-trainer-profile-item-heading">
                  <button
                    id={itemSummaryId}
                    className="cc-trainer-profile-item-toggle"
                    type="button"
                    ref={(element) => {
                      const key = `${kind}:${rowKey}:toggle`
                      if (element) focusableRefs.current.set(key, element)
                      else focusableRefs.current.delete(key)
                    }}
                    aria-expanded={itemIsOpen}
                    aria-controls={itemPanelId}
                    onClick={() => toggleItem(kind, rowKey)}
                  >
                    <ChevronDown className="cc-trainer-accordion-chevron" size={16} aria-hidden="true" />
                    <span className="cc-trainer-profile-item-summary">{collectionSummary(kind, item)}</span>
                    {(!item._id || dirtyItems.has(itemKey)) ? <span className="cc-trainer-profile-unsaved">Unsaved</span> : null}
                  </button>
                  <Button variant="utility" type="button" disabled={isBusy(operationKey)} onClick={() => removeCollection(kind, item)}>{isBusy(operationKey) ? 'Working…' : 'Remove'}</Button>
                </div>
                <div id={itemPanelId} className={`cc-trainer-accordion-panel cc-trainer-profile-item-panel${itemIsOpen ? ' is-open' : ''}`} aria-hidden={!itemIsOpen} inert={!itemIsOpen}>
                  <div className="cc-trainer-accordion-panel-content">
              <div className="cc-profile-repeatable cc-trainer-profile-row">
                {kind === 'experience' ? <div className="cc-trainer-experience-title-role-fields">
                  {experienceTitleRoleFields.map(renderField)}
                  {titleRoleEmpty ? <p
                    className={`cc-type-caption cc-trainer-experience-title-role-message${titleRoleError ? ' is-error' : ''}`}
                    id={`experience-title-role-${rowKey}-message`}
                    {...(titleRoleError ? { role: 'alert' } : {})}
                  >
                    Enter a title or a role, or both.
                  </p> : null}
                </div> : null}
                {otherFields.map(renderField)}
                <div className="cc-admin-inline-actions cc-trainer-profile-row-actions">
                  <Button type="button" disabled={isBusy(operationKey)} onClick={() => saveCollection(kind, item)}>{isBusy(operationKey) ? 'Saving…' : `Save ${labels.singular}`}</Button>
                </div>
              </div>
                  </div>
                </div>
              </div>
            })}
          </div> : <EmptyState title={`No ${labels.title.toLowerCase()} added.`} description={`Add a ${labels.singular} to your trainer profile.`} />}
            </div>
          </div>
        </section>
      </Card>
    ))}

    <Card className="cc-page-reveal cc-trainer-profile-card">
      <section className="cc-trainer-profile-documents" aria-labelledby="trainer-documents-title">
        <div className="cc-trainer-accordion-heading">
          <button
            id="trainer-documents-title"
            className="cc-trainer-accordion-toggle"
            type="button"
            aria-expanded={openSections.has('documents')}
            aria-controls="trainer-documents-panel"
            onClick={() => toggleSection('documents')}
          >
            <ChevronDown className="cc-trainer-accordion-chevron" size={18} aria-hidden="true" />
            <span className="cc-type-heading-3">Credential documents</span>
            <span className="cc-trainer-accordion-count">({documents.length})</span>
          </button>
          <Button variant="utility" type="button" disabled={documentUploading} onClick={() => {
            setOpenSections((current) => new Set(current).add('documents'))
            documentInputRef.current?.click()
          }}>Choose files</Button>
          <input
            ref={documentInputRef}
            className="cc-visually-hidden"
            type="file"
            multiple
            accept={documentAccept}
            aria-label="Choose credential documents"
            onChange={addDocumentFiles}
          />
        </div>
        <div id="trainer-documents-panel" className={`cc-trainer-accordion-panel${openSections.has('documents') ? ' is-open' : ''}`} aria-hidden={!openSections.has('documents')} inert={!openSections.has('documents')}>
          <div className="cc-trainer-accordion-panel-content">
        <p className="cc-type-caption">Accepted: PDF, DOC, DOCX (50 MB) and JPG, PNG (10 MB).</p>
        <FormFeedback error={sectionFeedback.documents?.error} success={sectionFeedback.documents?.success} />
        {documentQueue.length ? <>
          {waitingDocumentCount ? <div className="cc-trainer-document-queue-heading"><h3 className="cc-trainer-document-subheading">Ready to upload <span className="cc-trainer-accordion-count">({waitingDocumentCount})</span></h3><Button type="button" disabled={documentUploading} onClick={uploadDocuments}>{documentUploading ? 'Uploading…' : 'Upload all'}</Button></div> : null}
          <div className="cc-trainer-document-queue">
            {documentQueue.map((item) => <div className="cc-trainer-document-queue-item" key={item.id}>
              <div className="cc-trainer-document-queue-item-heading">
                <strong className="cc-trainer-document-file-name">{item.file.name}</strong>
                <Button variant="utility" className="cc-trainer-document-remove" type="button" disabled={documentUploading} aria-label="Remove file" onClick={() => removeQueueItem(item.id)}><X size={16} aria-hidden="true" /></Button>
              </div>
              <div className="cc-trainer-document-queue-fields">
                <label className="cc-auth-field">
                  <span className="cc-type-body-sm cc-auth-label">Title</span>
                  <input
                    ref={(element) => {
                      const key = `document-queue:${item.id}:title`
                      if (element) focusableRefs.current.set(key, element)
                      else focusableRefs.current.delete(key)
                    }}
                    className="cc-text-input cc-auth-input"
                    value={item.title}
                    maxLength="200"
                    disabled={documentUploading || item.status === 'uploaded'}
                    onChange={(event) => setQueueItem(item.id, { title: event.target.value, ...(item.status === 'failed' ? { status: 'ready', message: '' } : {}) })}
                  />
                </label>
                <label className="cc-auth-field">
                  <span className="cc-type-body-sm cc-auth-label">Type</span>
                  <input className="cc-text-input cc-auth-input" value={item.documentType} maxLength="100" disabled={documentUploading || item.status === 'uploaded'} onChange={(event) => setQueueItem(item.id, { documentType: event.target.value, ...(item.status === 'failed' ? { status: 'ready', message: '' } : {}) })} />
                </label>
              </div>
              <div className="cc-trainer-document-upload-status">
                {item.status === 'uploading' || item.status === 'uploaded' ? <progress max="100" value={item.progress} aria-label={`Upload progress for ${item.file.name}`} /> : null}
                <span role={item.status === 'failed' ? 'alert' : 'status'}>{item.message || (item.status === 'ready' ? 'Ready to upload.' : item.status === 'uploading' ? `Uploading… ${item.progress}%` : 'Uploaded successfully.')}</span>
              </div>
            </div>)}
          </div>
        </> : null}
        <div className="cc-trainer-uploaded-accordion">
          <button
            id="trainer-documents-uploaded-toggle"
            className="cc-trainer-uploaded-toggle"
            type="button"
            ref={(element) => {
              const key = 'documents:uploaded-toggle'
              if (element) focusableRefs.current.set(key, element)
              else focusableRefs.current.delete(key)
            }}
            aria-expanded={uploadedExpanded}
            aria-controls="trainer-documents-uploaded-panel"
            onClick={() => setUploadedExpanded((current) => !current)}
          >
            <ChevronDown className="cc-trainer-accordion-chevron" size={16} aria-hidden="true" />
            <span className="cc-trainer-document-subheading">Uploaded <span className="cc-trainer-accordion-count">({documents.length})</span></span>
          </button>
          <div id="trainer-documents-uploaded-panel" className={`cc-trainer-accordion-panel${uploadedExpanded ? ' is-open' : ''}`} aria-hidden={!uploadedExpanded} inert={!uploadedExpanded}>
            <div className="cc-trainer-accordion-panel-content">
        {documents.length ? <div className="cc-trainer-document-list">
          {documents.map((document) => {
            const deleteKey = `document-delete:${document._id}`
            const viewKey = `document-view:${document._id}`
            const editKey = `document-edit:${document._id}`
            const replaceKey = `document-replace:${document._id}`
            const editForm = documentEditForms[String(document._id)]
            return <div className="cc-trainer-document-row" key={document._id}>
              {editForm ? <div className="cc-trainer-document-edit">
                <div className="cc-trainer-document-edit-fields">
                  <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Title</span><input className="cc-text-input cc-auth-input" value={editForm.title} maxLength="200" onChange={(event) => setDocumentEditForms((current) => ({ ...current, [document._id]: { ...current[document._id], title: event.target.value } }))} /></label>
                  <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Type</span><input className="cc-text-input cc-auth-input" value={editForm.documentType} maxLength="100" onChange={(event) => setDocumentEditForms((current) => ({ ...current, [document._id]: { ...current[document._id], documentType: event.target.value } }))} /></label>
                </div>
                <div className="cc-admin-inline-actions cc-trainer-document-edit-actions"><Button disabled={isBusy(editKey)} onClick={() => saveDocumentEdit(document)}>{isBusy(editKey) ? 'Saving…' : 'Save metadata'}</Button><Button variant="secondary" disabled={isBusy(editKey)} onClick={() => setDocumentEditForms((current) => { const next = { ...current }; delete next[document._id]; return next })}>Cancel</Button></div>
              </div> : <div className="cc-trainer-document-info">
                <strong>{document.originalName || document.title}</strong>
                {document.originalName && document.originalName !== document.title ? <span className="cc-type-caption">Title: {document.title}</span> : null}
                <span className="cc-type-caption">{document.documentType}</span>
                <span className="cc-type-caption">Verification: <Status value={document.verificationStatus} /></span>
              </div>}
              <div className="cc-admin-inline-actions cc-trainer-document-actions">
                <Button variant="secondary" type="button" disabled={isBusy(viewKey) || isBusy(deleteKey)} onClick={() => viewDocument(document)}>{isBusy(viewKey) ? 'Opening…' : 'View'}</Button>
                {!editForm ? <Button variant="secondary" type="button" disabled={isBusy(editKey) || isBusy(replaceKey)} onClick={() => setDocumentEditForms((current) => ({ ...current, [document._id]: { title: document.title || '', documentType: document.documentType || '' } }))}>Edit metadata</Button> : null}
                <Button variant="secondary" type="button" disabled={isBusy(replaceKey) || isBusy(editKey)} onClick={() => replacementInputRefs.current.get(String(document._id))?.click()}>{isBusy(replaceKey) ? 'Replacing…' : 'Replace file'}</Button>
                <input ref={(element) => { if (element) replacementInputRefs.current.set(String(document._id), element); else replacementInputRefs.current.delete(String(document._id)) }} className="cc-visually-hidden" type="file" accept={documentAccept} aria-label={`Replace ${document.title}`} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; replaceDocument(document, file) }} />
                <Button variant="secondary" type="button" disabled={isBusy(viewKey) || isBusy(deleteKey)} onClick={() => deleteDocument(document)}>{isBusy(deleteKey) ? 'Deleting…' : 'Delete'}</Button>
              </div>
            </div>
          })}
        </div> : <p className="cc-type-body-sm">No documents uploaded.</p>}
            </div>
          </div>
        </div>
          </div>
        </div>
      </section>
    </Card>
  </>
}
const RequirementDetailRow = ({ label, children }) => (
  <div className="cc-trainer-requirement-detail-row">
    <span className="cc-trainer-requirement-detail-key">{label}</span>
    <div className="cc-trainer-requirement-detail-value">{children}</div>
  </div>
)

const RequirementChips = ({ items, mandatoryItems = [] }) => (
  <div className="cc-trainer-requirement-chips">
    {items.map((item, index) => {
      const name = typeof item === 'string' ? item : item.name
      if (!name) return null
      const mandatory = typeof item === 'object' && item.isMandatory || mandatoryItems.includes(name)
      return <span className="cc-trainer-requirement-chip" key={`${name}-${index}`}>
        {name}
        {mandatory ? <span className="cc-trainer-requirement-mandatory">Mandatory</span> : null}
      </span>
    })}
  </div>
)

const Requirements = ({ data }) => {
  const [courseFilter, setCourseFilter] = useState('all')
  const requirements = Array.isArray(data.requirements) ? data.requirements : []
  const courses = Array.isArray(data.courses) ? data.courses : []
  const requirementsWithCourses = requirements.map((requirement) => ({
    requirement,
    course: courses.find((course) => idOf(course.trainingRequirement) === idOf(requirement)),
  }))
  const filteredRequirements = requirementsWithCourses.filter(({ course }) => (
    courseFilter === 'all' ||
    (courseFilter === 'not-created' && !course) ||
    (courseFilter === 'created' && Boolean(course))
  ))
  const emptyMessage = courseFilter === 'not-created'
    ? requirements.length ? 'No requirements without a course.' : 'No assigned requirements to filter.'
    : courseFilter === 'created'
      ? requirements.length ? 'No requirements with a course yet.' : 'No assigned requirements to filter.'
      : 'No assigned requirements.'

  return <>
    <div className="cc-admin-filter-bar cc-trainer-requirements-filter">
      <div className="cc-admin-filter-fields">
        <AdminSelectField
          id="trainer-requirements-course-filter"
          label="Course"
          value={courseFilter}
          onChange={(event) => setCourseFilter(event.target.value)}
          options={[
            { value: 'all', label: 'All requirements' },
            { value: 'not-created', label: 'Course not created' },
            { value: 'created', label: 'Course created' },
          ]}
        />
        <span className="cc-type-caption cc-trainer-requirements-count">
          {filteredRequirements.length} {filteredRequirements.length === 1 ? 'requirement' : 'requirements'}
        </span>
      </div>
    </div>
    {filteredRequirements.length ? <div className="cc-trainer-requirements-list">
    {filteredRequirements.map(({ requirement, course: relatedCourse }) => {
      const requirementId = idOf(requirement)
      const skills = Array.isArray(requirement.requiredSkills) ? requirement.requiredSkills : []
      const qualifications = Array.isArray(requirement.requiredQualifications) ? requirement.requiredQualifications : []
      const mandatoryQualifications = Array.isArray(requirement.mandatoryQualifications) ? requirement.mandatoryQualifications : []
      const certifications = Array.isArray(requirement.requiredCertifications) ? requirement.requiredCertifications : []
      const mandatoryCertifications = Array.isArray(requirement.mandatoryCertifications) ? requirement.mandatoryCertifications : []
      const minimumCompetency = requirement.minimumCompetencyLevel
      const experience = [
        Number(requirement.minimumIndustryExperience) > 0
          ? `Industry: ${requirement.minimumIndustryExperience} years`
          : '',
        Number(requirement.minimumTeachingExperience) > 0
          ? `Teaching: ${requirement.minimumTeachingExperience} years`
          : '',
      ].filter(Boolean)

      return <Card className="cc-trainer-requirement-card" key={requirementId}>
        <div className="cc-trainer-requirement-heading">
          <h2 className="cc-type-heading-3">{requirement.title}</h2>
          <Status value={requirement.status} />
        </div>
        {requirement.description ? <p className="cc-type-body-sm cc-trainer-requirement-description">{requirement.description}</p> : null}
        <div className="cc-trainer-requirement-details">
          {requirement.department ? <RequirementDetailRow label="Department">{requirement.department}</RequirementDetailRow> : null}
          {skills.length ? <RequirementDetailRow label="Required skills"><RequirementChips items={skills} /></RequirementDetailRow> : null}
          {qualifications.length ? <RequirementDetailRow label="Qualifications"><RequirementChips items={qualifications} mandatoryItems={mandatoryQualifications} /></RequirementDetailRow> : null}
          {certifications.length ? <RequirementDetailRow label="Certifications"><RequirementChips items={certifications} mandatoryItems={mandatoryCertifications} /></RequirementDetailRow> : null}
          {minimumCompetency?.level ? <RequirementDetailRow label="Minimum competency">
            {minimumCompetency.level}
            {minimumCompetency.isMandatory ? <span className="cc-trainer-requirement-mandatory">Mandatory</span> : null}
          </RequirementDetailRow> : null}
          {experience.length ? <RequirementDetailRow label="Minimum experience">{experience.join(' · ')}</RequirementDetailRow> : null}
        </div>
        <div className="cc-trainer-requirement-actions">
          {relatedCourse ? <>
            <span className="cc-type-body-sm">Course status: <Status value={relatedCourse.status} /></span>
            <Link className="cc-button-secondary cc-trainer-requirement-button" to={`/trainer/course/${idOf(relatedCourse)}`}>Open course</Link>
          </> : requirement.status !== 'closed' ? <Link
            className="cc-button-primary cc-trainer-requirement-button"
            to={`/trainer/courses?requirementId=${encodeURIComponent(requirementId)}`}
          >
            Create course
          </Link> : null}
        </div>
      </Card>
    })}
    </div> : <EmptyState title={emptyMessage} description={courseFilter === 'all' ? 'Assigned training requirements will appear here.' : undefined} />}
  </>
}

const courseStatuses = ['draft', 'submitted', 'approved', 'published', 'rejected', 'archived']
const editableCourseStatuses = ['draft', 'rejected', 'published']

const courseFormErrors = (form, isCreating, availableRequirements) => {
  const errors = {}
  if (form.title.trim().length < 3 || form.title.trim().length > 150) errors.title = 'Enter a title between 3 and 150 characters.'
  if (!form.description.trim()) errors.description = 'Description is required.'
  else if (form.description.trim().length > 3000) errors.description = 'Description cannot exceed 3000 characters.'
  if (form.duration && (!/^\d+$/.test(form.duration) || Number(form.duration) < 1 || Number(form.duration) > 10000)) {
    errors.duration = 'Duration must be a whole number from 1 to 10000.'
  }
  if (!['beginner', 'intermediate', 'advanced'].includes(form.level)) errors.level = 'Choose a valid course level.'
  if (form.learningObjectives.some((item) => item.trim().length > 300)) errors.learningObjectives = 'Each learning objective cannot exceed 300 characters.'
  if (form.prerequisites.some((item) => item.trim().length > 300)) errors.prerequisites = 'Each prerequisite cannot exceed 300 characters.'
  if (isCreating && !availableRequirements.some((item) => idOf(item) === form.requirementId)) {
    errors.requirementId = 'Choose an assigned requirement without a course.'
  }
  return errors
}

const Courses = ({ data, initialRequirementId, actionId, onCreate, onUpdate, onSubmit, onDelete }) => {
  const courses = Array.isArray(data.courses) ? data.courses : []
  const requirements = Array.isArray(data.requirements) ? data.requirements : []
  const [courseForm, setCourseForm] = useState(emptyCourseForm)
  const [formOpen, setFormOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formLoadError, setFormLoadError] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false)
  const [pendingFormAction, setPendingFormAction] = useState(null)
  const [courseToSubmit, setCourseToSubmit] = useState(null)
  const [courseToDelete, setCourseToDelete] = useState(null)
  const titleInputRef = useRef(null)
  const openerRef = useRef(null)
  const baselineRef = useRef(emptyCourseForm)

  const availableRequirements = requirements.filter((requirement) => (
    !courses.some((course) => String(idOf(course.trainingRequirement)) === String(idOf(requirement)))
  ))
  const isDirty = JSON.stringify(courseForm) !== JSON.stringify(baselineRef.current)
  const editingId = editingCourse ? idOf(editingCourse) : ''
  const isPublished = editingCourse?.status === 'published'
  const filteredCourses = statusFilter === 'all'
    ? courses
    : courses.filter((course) => course.status === statusFilter)

  useEffect(() => {
    if (!formOpen) return undefined
    const frameId = window.requestAnimationFrame(() => titleInputRef.current?.focus())
    return () => window.cancelAnimationFrame(frameId)
  }, [editingId, formOpen])

  const openCreateForm = (opener) => {
    if (opener) openerRef.current = opener
    setFormLoadError('')
    const selectedRequirement = availableRequirements.some((item) => idOf(item) === initialRequirementId)
      ? initialRequirementId
      : ''
    const initialForm = { ...emptyCourseForm, requirementId: selectedRequirement }
    baselineRef.current = initialForm
    setCourseForm(initialForm)
    setEditingCourse(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditForm = (courseId, opener) => {
    const course = courses.find((item) => String(idOf(item)) === String(courseId))
    if (!course) {
      setFormLoadError('This course is no longer available. Refresh the course list before editing.')
      return
    }
    if (opener) openerRef.current = opener
    setFormLoadError('')
    const initialForm = {
      requirementId: '',
      title: course.title || '',
      description: course.description || '',
      duration: course.duration ?? '',
      level: course.level || 'beginner',
      learningObjectives: course.learningObjectives?.length ? [...course.learningObjectives] : [''],
      prerequisites: course.prerequisites?.length ? [...course.prerequisites] : [''],
    }
    baselineRef.current = initialForm
    setCourseForm(initialForm)
    setEditingCourse(course)
    setFieldErrors({})
    setFormOpen(true)
  }

  const requestFormMode = (mode, course, event) => {
    const target = { mode, courseId: mode === 'edit' ? idOf(course) : '', opener: event.currentTarget }
    if (formOpen && isDirty) {
      setPendingFormAction(target)
      setConfirmDiscardOpen(true)
      return
    }
    if (mode === 'create') openCreateForm(target.opener)
    else openEditForm(target.courseId, target.opener)
  }

  const closeForm = () => {
    setFormOpen(false)
    setEditingCourse(null)
    setCourseForm(emptyCourseForm)
    baselineRef.current = emptyCourseForm
    setFieldErrors({})
    setFormLoadError('')
    window.requestAnimationFrame(() => openerRef.current?.focus())
  }

  const requestCloseForm = () => {
    if (isDirty) {
      setPendingFormAction({ mode: 'close' })
      setConfirmDiscardOpen(true)
      return
    }
    closeForm()
  }

  const confirmDiscard = () => {
    const nextAction = pendingFormAction
    setConfirmDiscardOpen(false)
    setPendingFormAction(null)
    if (nextAction?.mode === 'create') openCreateForm(nextAction.opener)
    else if (nextAction?.mode === 'edit') openEditForm(nextAction.courseId, nextAction.opener)
    else closeForm()
  }

  const submitForm = async (event) => {
    event.preventDefault()
    const errors = courseFormErrors(courseForm, !editingCourse, availableRequirements)
    setFieldErrors(errors)
    if (Object.keys(errors).length) return

    const saved = editingCourse
      ? await onUpdate(editingId, coursePayload(courseForm, isPublished))
      : await onCreate(courseForm.requirementId, coursePayload(courseForm))
    if (saved) closeForm()
  }

  const updateListItem = (kind, index, value) => {
    setCourseForm((current) => ({
      ...current,
      [kind]: current[kind].map((item, itemIndex) => itemIndex === index ? value : item),
    }))
  }

  const addListItem = (kind) => {
    setCourseForm((current) => ({ ...current, [kind]: [...current[kind], ''] }))
  }

  const removeListItem = (kind, index) => {
    setCourseForm((current) => ({
      ...current,
      [kind]: current[kind].length > 1
        ? current[kind].filter((_, itemIndex) => itemIndex !== index)
        : [''],
    }))
  }

  const submitForReview = async () => {
    if (!courseToSubmit) return
    await onSubmit(idOf(courseToSubmit))
    setCourseToSubmit(null)
  }

  const formActionId = editingCourse ? editingId : courseForm.requirementId
  const isSaving = Boolean(formActionId && actionId === formActionId)
  const statusOptions = [
    { value: 'all', label: 'All statuses' },
    ...courseStatuses.map((status) => ({ value: status, label: status[0].toUpperCase() + status.slice(1) })),
  ]

  return <div className="cc-trainer-courses-layout">
    <section className="cc-trainer-courses-section" aria-labelledby="trainer-courses-heading">
      <div className="cc-trainer-courses-toolbar">
        <h2 id="trainer-courses-heading" className="cc-type-heading-3">Your courses ({filteredCourses.length})</h2>
        <div className="cc-trainer-courses-controls">
          <AdminSelectField
            id="trainer-course-status-filter"
            label="Filter by status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            options={statusOptions}
          />
          <Button onClick={(event) => requestFormMode('create', null, event)}>Create course</Button>
        </div>
        {formLoadError ? <FormFeedback error={formLoadError} /> : null}
      </div>

      {formOpen ? <Card className="cc-trainer-course-form-card">
        <div className="cc-trainer-course-form-heading">
          <h2 className="cc-type-heading-3">{editingCourse ? 'Edit course' : 'Create course'}</h2>
          {isPublished ? <p className="cc-type-body-sm">Published courses allow changes only to title, description, and learning objectives. Level and duration are read-only.</p> : null}
        </div>
        <form className="cc-trainer-course-form" onSubmit={submitForm} noValidate>
          {!editingCourse ? <div className="cc-trainer-course-field cc-admin-form-wide">
            <AdminSelectField
              id="trainer-course-requirement"
              label="Assigned requirement"
              value={courseForm.requirementId}
              onChange={(event) => setCourseForm((current) => ({ ...current, requirementId: event.target.value }))}
              options={[
                { value: '', label: 'Choose an assigned requirement' },
                ...availableRequirements.map((requirement) => ({ value: idOf(requirement), label: requirement.title })),
              ]}
            />
            {fieldErrors.requirementId ? <p className="cc-trainer-course-field-error">{fieldErrors.requirementId}</p> : null}
            {!availableRequirements.length ? <p className="cc-trainer-course-hint">No assigned requirements without a course are available.</p> : null}
          </div> : null}
          <label className="cc-trainer-course-field">
            <span className="cc-type-body-sm cc-auth-label">Title</span>
            <input
              ref={titleInputRef}
              className={`cc-text-input cc-auth-input ${fieldErrors.title ? 'is-invalid' : ''}`}
              value={courseForm.title}
              maxLength={150}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'trainer-course-title-error' : undefined}
              onChange={(event) => setCourseForm((current) => ({ ...current, title: event.target.value }))}
            />
            {fieldErrors.title ? <p id="trainer-course-title-error" className="cc-trainer-course-field-error">{fieldErrors.title}</p> : null}
          </label>
          <div className="cc-trainer-course-field">
            <AdminSelectField
              id="trainer-course-level"
              label="Level"
              value={courseForm.level}
              disabled={isPublished}
              onChange={(event) => setCourseForm((current) => ({ ...current, level: event.target.value }))}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
            {isPublished ? <span className="cc-trainer-course-hint">Locked for published courses.</span> : null}
            {fieldErrors.level ? <p className="cc-trainer-course-field-error">{fieldErrors.level}</p> : null}
          </div>
          <label className="cc-trainer-course-field">
            <span className="cc-type-body-sm cc-auth-label">Duration</span>
            <input
              className={`cc-text-input cc-auth-input ${fieldErrors.duration ? 'is-invalid' : ''}`}
              type="number"
              min="1"
              max="10000"
              step="1"
              value={courseForm.duration}
              disabled={isPublished}
              aria-invalid={Boolean(fieldErrors.duration)}
              aria-describedby={fieldErrors.duration ? 'trainer-course-duration-error' : undefined}
              onChange={(event) => setCourseForm((current) => ({ ...current, duration: event.target.value }))}
            />
            {isPublished ? <span className="cc-trainer-course-hint">Locked for published courses.</span> : null}
            {fieldErrors.duration ? <p id="trainer-course-duration-error" className="cc-trainer-course-field-error">{fieldErrors.duration}</p> : null}
          </label>
          <label className="cc-trainer-course-field cc-admin-form-wide">
            <span className="cc-type-body-sm cc-auth-label">Description</span>
            <textarea
              className={`cc-text-input cc-auth-input ${fieldErrors.description ? 'is-invalid' : ''}`}
              rows="5"
              maxLength={3000}
              value={courseForm.description}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? 'trainer-course-description-error' : undefined}
              onChange={(event) => setCourseForm((current) => ({ ...current, description: event.target.value }))}
            />
            {fieldErrors.description ? <p id="trainer-course-description-error" className="cc-trainer-course-field-error">{fieldErrors.description}</p> : null}
          </label>
          <section className="cc-trainer-course-field cc-admin-form-wide">
            <h3 className="cc-type-heading-3">Learning objectives</h3>
            {courseForm.learningObjectives.map((item, index) => (
              <div className="cc-trainer-course-list-row" key={`objective-${index}`}>
                <input className="cc-text-input cc-auth-input" value={item} maxLength={300} onChange={(event) => updateListItem('learningObjectives', index, event.target.value)} />
                <Button variant="secondary" type="button" onClick={() => removeListItem('learningObjectives', index)}>Remove</Button>
              </div>
            ))}
            <Button variant="utility" type="button" onClick={() => addListItem('learningObjectives')}>Add objective</Button>
            {fieldErrors.learningObjectives ? <p className="cc-trainer-course-field-error">{fieldErrors.learningObjectives}</p> : null}
          </section>
          <section className="cc-trainer-course-field cc-admin-form-wide">
            <h3 className="cc-type-heading-3">Prerequisites</h3>
            {courseForm.prerequisites.map((item, index) => (
              <div className="cc-trainer-course-list-row" key={`prerequisite-${index}`}>
                <input className="cc-text-input cc-auth-input" value={item} maxLength={300} disabled={isPublished} onChange={(event) => updateListItem('prerequisites', index, event.target.value)} />
                <Button variant="secondary" type="button" disabled={isPublished} onClick={() => removeListItem('prerequisites', index)}>Remove</Button>
              </div>
            ))}
            <Button variant="utility" type="button" disabled={isPublished} onClick={() => addListItem('prerequisites')}>Add prerequisite</Button>
            {isPublished ? <p className="cc-trainer-course-hint">Prerequisites are locked for published courses.</p> : null}
            {fieldErrors.prerequisites ? <p className="cc-trainer-course-field-error">{fieldErrors.prerequisites}</p> : null}
          </section>
          <div className="cc-trainer-course-form-actions">
            <Button variant="secondary" onClick={requestCloseForm} disabled={isSaving}>Cancel</Button>
            <Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingCourse ? 'Save changes' : 'Create course'}</Button>
          </div>
        </form>
      </Card> : null}

      {filteredCourses.length ? <div className="cc-trainer-course-list">
        {filteredCourses.map((course) => {
          const courseId = idOf(course)
          const requirement = typeof course.trainingRequirement === 'object'
            ? course.trainingRequirement
            : requirements.find((item) => String(idOf(item)) === String(course.trainingRequirement))
          const canEdit = editableCourseStatuses.includes(course.status)
          const canSubmit = ['draft', 'rejected'].includes(course.status)
          const busy = actionId === courseId
          return <Card className="cc-trainer-course-card" key={courseId}>
            <div className="cc-trainer-course-card-heading">
              <div>
                <h3 className="cc-type-heading-3">{course.title}</h3>
                {requirement?.title ? <p className="cc-type-body-sm">{requirement.title}</p> : null}
              </div>
              <Status value={course.status} />
            </div>
            {course.description ? <p className="cc-trainer-course-description">{course.description}</p> : null}
            {course.status === 'rejected' && course.rejectionReason ? <p className="cc-trainer-course-rejection"><strong>Review feedback:</strong> {course.rejectionReason}</p> : null}
            <div className="cc-trainer-course-actions">
              <Link className="cc-button-secondary cc-trainer-course-action-link" to={`/trainer/course/${courseId}`}>Open course</Link>
              {canEdit ? <Button variant="utility" disabled={busy} onClick={(event) => requestFormMode('edit', courseId, event)}>Edit</Button> : null}
              {canSubmit ? <Button variant="primary" disabled={busy} onClick={() => setCourseToSubmit(course)}>{busy ? 'Submitting…' : 'Submit for review'}</Button> : null}
              {['draft', 'rejected'].includes(course.status) ? <Button variant="secondary" disabled={busy} onClick={() => setCourseToDelete(course)}>Delete</Button> : null}
            </div>
          </Card>
        })}
      </div> : <EmptyState title={statusFilter === 'all' ? 'No courses yet.' : `No ${statusFilter} courses.`} />}
    </section>

    <ConfirmDialog
      isOpen={confirmDiscardOpen}
      title="Discard unsaved changes?"
      message="Your course changes will be lost."
      confirmLabel="Discard changes"
      onConfirm={confirmDiscard}
      onCancel={() => {
        setConfirmDiscardOpen(false)
        setPendingFormAction(null)
        window.requestAnimationFrame(() => titleInputRef.current?.focus())
      }}
    />
    <ConfirmDialog
      isOpen={Boolean(courseToDelete)}
      title="Delete course?"
      message={`Delete "${courseToDelete?.title || 'this course'}"? This action cannot be undone.`}
      confirmLabel="Delete course"
      submitting={Boolean(courseToDelete && actionId === idOf(courseToDelete))}
      onConfirm={async () => {
        const deletedId = idOf(courseToDelete)
        await onDelete(deletedId)
        setCourseToDelete(null)
      }}
      onCancel={() => setCourseToDelete(null)}
    />
    <ConfirmDialog
      isOpen={Boolean(courseToSubmit)}
      title="Submit course for review?"
      message={`Submit "${courseToSubmit?.title || 'this course'}" for admin review?`}
      confirmLabel="Submit for review"
      submitting={Boolean(courseToSubmit && actionId === idOf(courseToSubmit))}
      onConfirm={submitForReview}
      onCancel={() => setCourseToSubmit(null)}
    />
  </div>
}
const Monitoring = ({ courseId, analytics, page, setPage }) => {
  const [state, setState] = useState({ courseId: '', loading: true, error: '', enrollments: [], progress: [], attempts: [], totalPages: 1 })

  useEffect(() => {
    let cancelled = false
    setState((current) => current.courseId === courseId
      ? { ...current, loading: true, error: '' }
      : { courseId, loading: true, error: '', enrollments: [], progress: [], attempts: [], totalPages: 1 })

    const loadMonitoring = async () => {
      try {
        const [enrollmentResponse, progressResponse, assessmentResponse] = await Promise.all([
          getTrainerEnrollments(courseId, { page, limit: 20 }),
          getTrainerProgress(courseId, { page, limit: 20 }),
          getTrainerAssessments(courseId),
        ])
        const assessments = listOf(assessmentResponse)
        const attemptResponses = await Promise.all(
          assessments.map((assessment) => getTrainerAssessmentAttempts(courseId, idOf(assessment), { page, limit: 20 })),
        )
        if (cancelled) return
        const enrollmentRows = listOf(enrollmentResponse)
        const progressRows = listOf(progressResponse)
        const attemptRows = attemptResponses.flatMap(listOf)
        const totalPages = Math.max(
          1,
          enrollmentResponse.data?.totalPages || 1,
          progressResponse.data?.totalPages || 1,
          ...attemptResponses.map((response) => response.data?.totalPages || 1),
        )
        setState({
          courseId,
          loading: false,
          error: '',
          enrollments: enrollmentRows,
          progress: progressRows,
          attempts: attemptRows,
          totalPages,
        })
      } catch (error) {
        if (cancelled) return
        setState((current) => ({
          ...current,
          courseId,
          loading: false,
          error: getApiErrorMessage(error),
        }))
      }
    }

    loadMonitoring()
    return () => { cancelled = true }
  }, [courseId, page])

  if (state.courseId !== courseId) return <LoadingState label="Loading learner monitoring…" />
  const traineeName = (traineeId) => state.enrollments.find(
    (enrollment) => String(idOf(enrollment.trainee)) === String(traineeId),
  )?.trainee?.fullName || '—'

  return <>
    {state.loading ? <div className="cc-trainer-refresh" role="status"><span aria-hidden="true" />Refreshing learner data…</div> : null}
    {state.error ? <ErrorState message={state.error} /> : null}
    <div className="cc-admin-stat-grid">{Object.entries(analytics || {}).map(([key, value]) => <Card key={key}><p className="cc-type-caption">{key}</p><p className="cc-admin-stat-value" data-motion-count={typeof value === 'number' ? value : undefined}>{typeof value === 'number' ? Number(value.toFixed(2)) : value}</p></Card>)}</div>
    <Card><h2 className="cc-type-heading-3">Enrollments</h2>{state.enrollments.length ? <Table rows={state.enrollments} columns={[{ key: 'trainee', label: 'Trainee', render: (row) => row.trainee?.fullName || '—' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }]} /> : <EmptyState title="No enrolled trainees." />}</Card>
    <Card><h2 className="cc-type-heading-3">Progress</h2>{state.progress.length ? <Table rows={state.progress} columns={[{ key: 'trainee', label: 'Trainee', render: (row) => traineeName(row.trainee) }, { key: 'enrollmentStatus', label: 'Enrollment', render: (row) => <Status value={row.enrollmentStatus} /> }, { key: 'progress', label: 'Completion', render: (row) => `${row.progress?.completionPercentage ?? 0}%` }]} /> : <EmptyState title="No progress records." />}</Card>
    <Card><h2 className="cc-type-heading-3">Assessment attempts</h2>{state.attempts.length ? <Table rows={state.attempts} columns={[{ key: 'trainee', label: 'Trainee', render: (row) => row.trainee?.fullName || '—' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'percentage', label: 'Score', render: (row) => row.percentage ?? '—' }, { key: 'isPassed', label: 'Result', render: (row) => row.isPassed === undefined ? '—' : row.isPassed ? 'Passed' : 'Not passed' }]} /> : <EmptyState title="No assessment attempts." />}</Card>
    <Pagination page={page} totalPages={state.totalPages} onPageChange={setPage} />
  </>
}

export default TrainerWorkspacePage
