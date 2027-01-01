
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'
import AdminFilterBar from '../../components/admin/AdminFilterBar.jsx'

import {
  archiveAdminCourse,
  closeTrainingRequirement,
  createMasterItem,
  createTrainingRequirement,
  deleteMasterItem,
  getAdminCertificates,
  getAdminCourse,
  getAdminCourses,
  getAdminDashboard,
  getAdminEnrollment,
  getAdminEnrollments,
  getAdminFeedback,
  getAdminTrainerDocumentUrl,
  getAdminTrainerDocuments,
  getAdminTrainerProfile,
  getAdminUser,
  getAdminUsers,
  getAdminTrainers,
  getMasterItems,
  getMasterItem,
  getPendingAdminCourses,
  getPendingAdminEnrollments,
  getTrainingRequirements,
  publishAdminCourse,
  revokeAdminCertificate,
  unpublishAdminCourse,
  updateAdminFeedbackStatus,
  updateAdminUserStatus,
  updateCourseApproval,
  updateEnrollmentStatus,
  updateMasterItem,
  updateTrainingRequirement,
  updateTrainerApproval,
  verifyAdminTrainerDocument,
} from '../../api/admin.js'

import { getApiErrorMessage } from '../../api/client.js'

import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import Modal from '../../components/ui/Modal.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import SearchBar from '../../components/ui/SearchBar.jsx'
import Table from '../../components/ui/Table.jsx'

import AdminPageShell from '../../components/admin/AdminPageShell.jsx'

import {
  DetailPanel,
  MasterItemDetailPanel,
  OverviewSections,
  RequirementForm,
  TrainerProfilePanel,
  UserDetailPanel,
} from '../../components/admin/dashboard/AdminDashboardSections.jsx'

const sections = [
  ['overview', 'Overview'],
  ['users', 'Users'],
  ['trainers', 'Trainers'],
  ['courses', 'Courses'],
  ['enrollments', 'Enrollments'],
  ['requirements', 'Requirements'],
  ['master-data', 'Master data'],
  ['certificates', 'Certificates'],
  ['feedback', 'Feedback'],
]

const idOf = (value) => value?._id || value?.id || value

const nameOf = (value) => value?.fullName || value?.name || '—'

const listOf = (payload, keys = ['data']) =>
  keys
    .map((key) => payload?.data?.[key] || payload?.[key])
    .find(Array.isArray) || []

const pageOf = (payload) => payload?.data || payload || {}

const toneFor = (value) =>
  ({
    active: 'success',
    approved: 'success',
    published: 'success',
    completed: 'success',
    issued: 'success',
    draft: 'muted',
    open: 'info',
    assigned: 'success',
    closed: 'muted',
    pending: 'warning',
    submitted: 'warning',
    enrolled: 'info',
    rejected: 'danger',
    suspended: 'danger',
    archived: 'muted',
    revoked: 'danger',
  })[String(value).toLowerCase()] || 'default'

const Status = ({ value }) => {
  const isOpened = String(value).toLowerCase() === 'open'
  return <span className={isOpened ? 'cc-admin-requirement-status-open' : undefined}>
    <Badge tone={toneFor(value)}>{isOpened ? 'Opened' : value || '—'}</Badge>
  </span>
}

const formatAdminCount = (value) => Number(value).toLocaleString()
const statusLabel = (value) => String(value || '').replace(/[-_]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

const searchableSections = new Set([
  'users',
  'trainers',
  'courses',
  'enrollments',
])

const emptyListFilters = {
  users: { role: '', accountStatus: '', approvalStatus: '', emailStatus: '' },
  trainers: { approvalStatus: '' },
  courses: { status: '', trainer: '', requirement: '' },
  enrollments: { status: '', course: '', trainee: '' },
  certificates: { status: '', course: '', trainee: '', from: '', to: '' },
  feedback: { status: '', course: '', trainer: '', rating: '', from: '', to: '' },
}

const filterParams = (filters) => Object.fromEntries(
  Object.entries(filters).map(([key, value]) => [key, value || undefined]),
)

const createRequirementFormDefaults = () => ({
  title: '',
  description: '',
  department: '',
  skills: [{ name: '', minimumProficiency: 'intermediate', isMandatory: false, skill: '', competency: '' }],
  qualifications: [],
  certifications: [],
  minimumCompetencyLevel: { level: 'beginner', isMandatory: false },
  minimumIndustryExperience: 0,
  minimumIndustryExperienceMandatory: false,
  minimumTeachingExperience: 0,
  minimumTeachingExperienceMandatory: false,
})

const cleanRequirementNames = (entries) => entries.map((entry) => ({ ...entry, name: entry.name.trim() })).filter((entry) => entry.name)

const duplicateName = (entries) => {
  const names = entries.map((entry) => entry.name.toLowerCase())
  return names.find((name, index) => names.indexOf(name) !== index)
}

const AdminDashboardPage = () => {
  const { section: routeSection } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const section = routeSection || 'overview'
  const requestedQueue = searchParams.get('queue')
  const requestedRequirementFilter = searchParams.get('status') === 'closed' ? 'closed' : 'active'
  const requestedRequirementPage = Math.max(1, Number(searchParams.get('page') || 1))

  const [state, setState] = useState({
    loading: true,
    error: '',
    data: null,
    section: null,
  })

  const [action, setAction] = useState({
    id: '',
    error: '',
    success: '',
  })

  const [requirementForm, setRequirementForm] = useState(createRequirementFormDefaults)
  const [requirementMasterOptions, setRequirementMasterOptions] = useState([])
  const [requirementMasterDataError, setRequirementMasterDataError] = useState('')
  const [requirementMasterDataLoading, setRequirementMasterDataLoading] = useState(false)

  const [search, setSearch] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(requestedRequirementPage)
  const [kind, setKind] = useState('competencies')
  const [detail, setDetail] = useState(null)
  const [userDetail, setUserDetail] = useState(null)
  const [trainerDetail, setTrainerDetail] = useState(null)
  const [rejectTrainer, setRejectTrainer] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [certificateToRevoke, setCertificateToRevoke] = useState(null)
  const [certificateRevokeReason, setCertificateRevokeReason] = useState('')
  const [certificateRevokeError, setCertificateRevokeError] = useState('')
  const [certificateRevokeSubmitting, setCertificateRevokeSubmitting] = useState(false)
  const [masterDetail, setMasterDetail] = useState(null)
  const [masterName, setMasterName] = useState('')
  const [requirementFilter, setRequirementFilter] = useState(requestedRequirementFilter)
  const [queueMode, setQueueMode] = useState(requestedQueue === 'pending' ? 'pending' : 'all')
  const [requirementToClose, setRequirementToClose] = useState(null)
  const [listFilters, setListFilters] = useState(emptyListFilters)
  const [filterOptions, setFilterOptions] = useState({ courses: [], trainees: [], trainers: [], requirements: [] })
  const filterOptionsLoaded = useRef(new Set())

  const requestSequence = useRef(0)
  const masterKindRef = useRef(kind)
  const trainerApprovalRequests = useRef(new Set())
  const courseApprovalRequests = useRef(new Set())
  const coursePublicationRequests = useRef(new Set())

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current

    setState((current) =>
      current.section === section
        ? {
          ...current,
          loading: true,
          error: '',
        }
        : {
          loading: true,
          error: '',
          data: null,
          section: null,
        },
    )

    try {
      let response

      if (section === 'overview') {
        response = await getAdminDashboard()
      } else if (section === 'users') {
        response = await getAdminUsers({
          search: searchQuery || undefined,
          page,
          limit: 20,
          ...filterParams(listFilters.users),
        })
      } else if (section === 'trainers') {
        response = await getAdminUsers({
          role: 'trainer',
          search: searchQuery || undefined,
          page,
          limit: 20,
          ...filterParams(listFilters.trainers),
          ...(queueMode === 'pending' ? { approvalStatus: 'pending', emailStatus: 'verified' } : {}),
        })
      } else if (section === 'courses') {
        response = queueMode === 'pending'
          ? await getPendingAdminCourses({ page, limit: 20 })
          : await getAdminCourses({ search: searchQuery || undefined, page, limit: 20, ...filterParams(listFilters.courses) })
      } else if (section === 'enrollments') {
        response = queueMode === 'pending'
          ? await getPendingAdminEnrollments({ page, limit: 20 })
          : await getAdminEnrollments({ search: searchQuery || undefined, page, limit: 20, ...filterParams(listFilters.enrollments) })
      } else if (section === 'requirements') {
        response = await getTrainingRequirements({
          page,
          limit: 20,
        })
      } else if (section === 'master-data') {
        response = await getMasterItems(kind, {
          search: searchQuery || undefined,
          page,
          limit: 20,
        })
      } else if (section === 'certificates') {
        response = await getAdminCertificates({
          page,
          limit: 20,
          ...filterParams(listFilters.certificates),
        })
      } else {
        response = await getAdminFeedback({
          page,
          limit: 20,
          ...filterParams(listFilters.feedback),
        })
      }

      if (requestId === requestSequence.current) {
        setState({
          loading: false,
          error: '',
          data: response.data,
          section,
        })
      }
    } catch (error) {
      if (requestId === requestSequence.current) {
        setState((current) => ({
          ...current,
          loading: false,
          error: getApiErrorMessage(error),
          data: current.section === section ? current.data : null,
        }))
      }
    }
  }, [kind, listFilters, page, queueMode, searchQuery, section])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setSearch('')
    setSearchQuery('')
    setState({
      loading: true,
      error: '',
      data: null,
      section: null,
    })
    setDetail(null)
    setUserDetail(null)
    setTrainerDetail(null)
    setMasterDetail(null)
    setRequirementToClose(null)
    if (section !== 'requirements') {
      setPage(1)
      setRequirementFilter('active')
    } else {
      setPage(requestedRequirementPage)
      setRequirementFilter(requestedRequirementFilter)
    }

    setQueueMode(section === 'trainers' || (section === 'courses' && requestedQueue === 'pending') ? 'pending' : 'all')
  }, [requestedQueue, requestedRequirementFilter, requestedRequirementPage, section])

  useEffect(() => {
    const needsCourses = ['enrollments', 'certificates', 'feedback'].includes(section)
    const needsTrainees = ['enrollments', 'certificates', 'feedback'].includes(section)
    const needsTrainers = ['courses', 'feedback'].includes(section)
    const needsRequirements = section === 'courses'
    if (!needsCourses && !needsTrainees && !needsTrainers && !needsRequirements) return undefined
    if (filterOptionsLoaded.current.has(section)) return undefined
    filterOptionsLoaded.current.add(section)

    const loadOptions = async () => {
      const requests = []
      if (needsCourses && !filterOptions.courses.length) requests.push(getAdminCourses({ page: 1, limit: 100 }).then((response) => ['courses', listOf(response, ['data'])]))
      if (needsTrainees && !filterOptions.trainees.length) requests.push(getAdminUsers({ role: 'trainee', page: 1, limit: 100 }).then((response) => ['trainees', listOf(response, ['data'])]))
      if (needsTrainers && !filterOptions.trainers.length) requests.push(getAdminTrainers({ page: 1, limit: 100 }).then((response) => ['trainers', listOf(response, ['trainers', 'data'])]))
      if (needsRequirements && !filterOptions.requirements.length) requests.push(getTrainingRequirements({ page: 1, limit: 100 }).then((response) => ['requirements', listOf(response, ['trainingRequirements', 'data'])]))
      if (!requests.length) return
      const results = await Promise.allSettled(requests)
      setFilterOptions((current) => results.reduce((next, result) => {
        if (result.status === 'fulfilled') {
          const [key, values] = result.value
          next[key] = values
        }
        return next
      }, { ...current }))
    }

    loadOptions()
    return undefined
  }, [filterOptions, section])

  useEffect(() => {
    if (section !== 'master-data') return

    masterKindRef.current = kind
    setMasterDetail(null)
    setMasterName('')
    setPage(1)
    setState((current) => ({
      ...current,
      loading: true,
      error: '',
      data: null,
      section,
    }))
  }, [kind, section])

  useEffect(() => {
    if (section !== 'requirements') return undefined
    let active = true
    setRequirementMasterDataError('')
    setRequirementMasterDataLoading(true)
    getMasterItems('skills', { page: 1, limit: 100 }).then((skillsResponse) => {
      if (!active) return
      const skills = listOf(skillsResponse, ['data']).filter((item) => item.status === 'active')
      setRequirementMasterOptions(skills.map((item) => ({ value: `skill:${idOf(item)}`, label: item.name, name: item.name, skill: idOf(item) })))
      setRequirementMasterDataLoading(false)
    }).catch((error) => {
      if (!active) return
      setRequirementMasterOptions([])
      setRequirementMasterDataError(getApiErrorMessage(error) || 'Active skills could not be loaded. You can still enter a custom skill name.')
      setRequirementMasterDataLoading(false)
    })
    return () => { active = false }
  }, [section])

  useEffect(() => {
    if (!searchableSections.has(section)) return undefined

    const nextSearch = search.trim()

    if (nextSearch === searchQuery) return undefined

    const timeout = window.setTimeout(() => {
      setPage(1)
      setSearchQuery(nextSearch)
    }, 400)

    return () => window.clearTimeout(timeout)
  }, [search, searchQuery, section])

  useEffect(() => {
    setAction({
      id: '',
      error: '',
      success: '',
    })
  }, [section])

  useEffect(() => {
    if (!action.success && !action.error) return undefined

    const timeout = window.setTimeout(
      () =>
        setAction((current) => ({
          ...current,
          error: '',
          success: '',
        })),
      action.success ? 3500 : 5000,
    )

    return () => window.clearTimeout(timeout)
  }, [action.error, action.success])

  const runAction = async (id, operation) => {
    setAction({
      id,
      error: '',
      success: '',
    })

    try {
      await operation()
      await load()

      setAction({
        id: '',
        error: '',
        success: 'Operation completed successfully.',
      })

      return true
    } catch (error) {
      setAction({
        id: '',
        error: getApiErrorMessage(error),
        success: '',
      })

      return false
    }
  }

  const runCourseApproval = async (courseId) => {
    const courseKey = String(courseId)
    if (courseApprovalRequests.current.has(courseKey)) return false

    courseApprovalRequests.current.add(courseKey)
    setAction({
      id: courseKey,
      error: '',
      success: '',
    })

    let approvalRequested = false
    try {
      const currentResponse = await getAdminCourse(courseKey)
      const currentDetail = currentResponse.data?.data
      if (
        !currentDetail?.course ||
        String(idOf(currentDetail.course)) !== courseKey
      ) {
        throw new Error('Unable to verify the current course status.')
      }

      setDetail((current) =>
        String(idOf(current?.course)) === courseKey ? currentDetail : current,
      )
      if (currentDetail.course.status !== 'submitted') {
        await load()
        setAction({
          id: '',
          error: '',
          success: '',
        })
        return false
      }

      approvalRequested = true
      const response = await updateCourseApproval(courseKey, {
        approvalStatus: 'approved',
      })
      const approvedCourse = response.data?.data
      if (
        !approvedCourse ||
        String(idOf(approvedCourse)) !== courseKey ||
        approvedCourse.status !== 'approved'
      ) {
        throw new Error('The approval response did not confirm the course status.')
      }

      setDetail((current) => {
        if (String(idOf(current?.course)) !== courseKey) return current

        return {
          ...current,
          course: {
            ...current.course,
            ...approvedCourse,
            trainer: current.course.trainer,
            trainingRequirement: current.course.trainingRequirement,
          },
        }
      })
      await load()

      setAction({
        id: '',
        error: '',
        success: 'Course approved successfully.',
      })
      return true
    } catch (error) {
      let errorMessage = getApiErrorMessage(error)

      if (approvalRequested) {
        try {
          const currentResponse = await getAdminCourse(courseKey)
          const currentDetail = currentResponse.data?.data
          if (
            currentDetail?.course &&
            String(idOf(currentDetail.course)) === courseKey
          ) {
            setDetail((current) =>
              String(idOf(current?.course)) === courseKey ? currentDetail : current,
            )
          }
        } catch (refreshError) {
          errorMessage = `${errorMessage} Course details could not be refreshed: ${getApiErrorMessage(refreshError)}`
        }

        await load()
      }

      setAction({
        id: '',
        error: errorMessage,
        success: '',
      })
      return false
    } finally {
      courseApprovalRequests.current.delete(courseKey)
    }
  }

  const runCoursePublication = async (courseId) => {
    const courseKey = String(courseId)
    if (coursePublicationRequests.current.has(courseKey)) return false

    coursePublicationRequests.current.add(courseKey)
    setAction({
      id: courseKey,
      error: '',
      success: '',
    })

    let publicationRequested = false
    try {
      const currentResponse = await getAdminCourse(courseKey)
      const currentDetail = currentResponse.data?.data
      if (
        !currentDetail?.course ||
        String(idOf(currentDetail.course)) !== courseKey
      ) {
        throw new Error('Unable to verify the current course status.')
      }

      setDetail((current) =>
        String(idOf(current?.course)) === courseKey ? currentDetail : current,
      )
      if (currentDetail.course.status !== 'approved') {
        await load()
        setAction({
          id: '',
          error: '',
          success: '',
        })
        return false
      }

      publicationRequested = true
      const response = await publishAdminCourse(courseKey)
      const publishedCourse = response.data?.data
      if (
        !publishedCourse ||
        String(idOf(publishedCourse)) !== courseKey ||
        publishedCourse.status !== 'published'
      ) {
        throw new Error('The publish response did not confirm the course status.')
      }

      setDetail((current) => {
        if (String(idOf(current?.course)) !== courseKey) return current

        return {
          ...current,
          course: {
            ...current.course,
            ...publishedCourse,
            trainer: current.course.trainer,
            trainingRequirement: current.course.trainingRequirement,
          },
        }
      })
      await load()

      setAction({
        id: '',
        error: '',
        success: 'Course published successfully.',
      })
      return true
    } catch (error) {
      let errorMessage = getApiErrorMessage(error)

      if (publicationRequested) {
        try {
          const currentResponse = await getAdminCourse(courseKey)
          const currentDetail = currentResponse.data?.data
          if (
            currentDetail?.course &&
            String(idOf(currentDetail.course)) === courseKey
          ) {
            setDetail((current) =>
              String(idOf(current?.course)) === courseKey ? currentDetail : current,
            )
          }
        } catch (refreshError) {
          errorMessage = `${errorMessage} Course details could not be refreshed: ${getApiErrorMessage(refreshError)}`
        }

        await load()
      }

      setAction({
        id: '',
        error: errorMessage,
        success: '',
      })
      return false
    } finally {
      coursePublicationRequests.current.delete(courseKey)
    }
  }

  const runTrainerApproval = async (trainerId, payload) => {
    const trainerKey = String(trainerId)
    if (trainerApprovalRequests.current.has(trainerKey)) return false

    trainerApprovalRequests.current.add(trainerKey)
    try {
      return await runAction(trainerKey, async () => {
        let response
        try {
          response = await updateTrainerApproval(trainerKey, payload)
        } catch (error) {
          if (error?.response?.status === 409) {
            await load()
            if (String(trainerDetail?.trainerId) === trainerKey) {
              await viewTrainerProfile(trainerKey)
            }
            setRejectTrainer((current) => (
              String(idOf(current)) === trainerKey ? null : current
            ))
          }
          throw error
        }

        const trainer = response.data?.trainer
        if (
          !trainer ||
          String(trainer._id) !== trainerKey ||
          !['approved', 'rejected'].includes(trainer.approvalStatus)
        ) {
          throw new Error('The updated trainer was not returned by the server.')
        }

        setTrainerDetail((current) => {
          if (String(current?.trainerId) !== trainerKey || !current.profile) {
            return current
          }

          const currentUser = current.profile.userId
          return {
            ...current,
            profile: {
              ...current.profile,
              userId: currentUser && typeof currentUser === 'object'
                ? { ...currentUser, ...trainer }
                : trainer,
            },
            rejectionReason: trainer.rejectionReason || '',
          }
        })
      })
    } finally {
      trainerApprovalRequests.current.delete(trainerKey)
    }
  }

  const submitRequirement = async () => {
    const skills = requirementForm.skills.map((entry) => ({
      ...entry,
      name: entry.name.trim(),
    }))
    const qualifications = cleanRequirementNames(requirementForm.qualifications)
    const certifications = cleanRequirementNames(requirementForm.certifications)
    const invalidSkill = skills.find((entry) => entry.name.length < 2 || entry.name.length > 80)
    const invalidQualification = qualifications.find((entry) => entry.name.length < 2 || entry.name.length > 100)
    const invalidCertification = certifications.find((entry) => entry.name.length < 2 || entry.name.length > 150)
    const duplicateSkill = duplicateName(skills)
    const duplicateQualification = duplicateName(qualifications)
    const duplicateCertification = duplicateName(certifications)
    const experienceValuesValid = [requirementForm.minimumIndustryExperience, requirementForm.minimumTeachingExperience].every((value) => Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 50)

    if (requirementForm.title.trim().length < 3 || requirementForm.title.trim().length > 150) return setAction({ id: '', error: 'Title must be between 3 and 150 characters.', success: '' })
    if (!requirementForm.description.trim() || requirementForm.description.trim().length > 2000) return setAction({ id: '', error: 'Description is required and cannot exceed 2000 characters.', success: '' })
    if (!skills.length || skills.some((entry) => !entry.name)) return setAction({ id: '', error: 'At least one required skill is needed.', success: '' })
    if (invalidSkill) return setAction({ id: '', error: 'Each skill must be between 2 and 80 characters.', success: '' })
    if (duplicateSkill) return setAction({ id: '', error: 'Required skill names must be unique.', success: '' })
    if (invalidQualification) return setAction({ id: '', error: 'Each qualification must be between 2 and 100 characters.', success: '' })
    if (duplicateQualification) return setAction({ id: '', error: 'Qualification names must be unique.', success: '' })
    if (invalidCertification) return setAction({ id: '', error: 'Each certification must be between 2 and 150 characters.', success: '' })
    if (duplicateCertification) return setAction({ id: '', error: 'Certification names must be unique.', success: '' })
    if (!experienceValuesValid) return setAction({ id: '', error: 'Experience must be between 0 and 50 years.', success: '' })

    const payload = {
      title: requirementForm.title.trim(),
      description: requirementForm.description.trim(),
      department: requirementForm.department.trim() || undefined,
      requiredSkills: skills.map(({ name, minimumProficiency, isMandatory, skill, competency }) => ({
        name,
        minimumProficiency,
        isMandatory: Boolean(isMandatory),
        ...(skill ? { skill } : {}),
        ...(competency ? { competency } : {}),
      })),
      requiredQualifications: qualifications.map((entry) => entry.name),
      mandatoryQualifications: qualifications.filter((entry) => entry.isMandatory).map((entry) => entry.name),
      requiredCertifications: certifications.map((entry) => entry.name),
      mandatoryCertifications: certifications.filter((entry) => entry.isMandatory).map((entry) => entry.name),
      minimumCompetencyLevel: {
        level: requirementForm.minimumCompetencyLevel.level,
        isMandatory: Boolean(requirementForm.minimumCompetencyLevel.isMandatory),
      },
      minimumIndustryExperience: Number(requirementForm.minimumIndustryExperience),
      minimumIndustryExperienceMandatory: Number(requirementForm.minimumIndustryExperience) > 0 && Boolean(requirementForm.minimumIndustryExperienceMandatory),
      minimumTeachingExperience: Number(requirementForm.minimumTeachingExperience),
      minimumTeachingExperienceMandatory: Number(requirementForm.minimumTeachingExperience) > 0 && Boolean(requirementForm.minimumTeachingExperienceMandatory),
    }

    await runAction('new-requirement', async () => {
      await createTrainingRequirement(payload)
      setRequirementForm(createRequirementFormDefaults())
    })
  }

  const confirmCloseRequirement = async () => {
    if (!requirementToClose) return
    const requirementId = idOf(requirementToClose)
    const succeeded = await runAction(requirementId, () => closeTrainingRequirement(requirementId))
    if (succeeded) setRequirementToClose(null)
  }

  const certificateRevokeButtonRefs = useRef(new Map())

  const restoreCertificateRevokeFocus = (certificateId) => {
    window.setTimeout(() => certificateRevokeButtonRefs.current.get(certificateId)?.focus(), 0)
  }

  const openCertificateRevoke = (row) => {
    setCertificateToRevoke(row)
    setCertificateRevokeReason('')
    setCertificateRevokeError('')
  }

  const closeCertificateRevoke = () => {
    if (certificateRevokeSubmitting) return
    const certificateId = certificateToRevoke ? idOf(certificateToRevoke) : ''
    setCertificateToRevoke(null)
    setCertificateRevokeReason('')
    setCertificateRevokeError('')
    if (certificateId) restoreCertificateRevokeFocus(certificateId)
  }

  const updateCertificateInState = (certificateId, updates) => {
    setState((current) => {
      const payload = current.data
      const currentRows = Array.isArray(payload) ? payload : payload?.data
      if (!Array.isArray(currentRows)) return current

      const nextRows = currentRows.map((row) => idOf(row) === certificateId ? { ...row, ...updates } : row)
      return {
        ...current,
        data: Array.isArray(payload) ? nextRows : { ...payload, data: nextRows },
      }
    })
  }

  const submitCertificateRevoke = async () => {
    if (!certificateToRevoke || certificateRevokeSubmitting) return
    const reason = certificateRevokeReason.trim()
    if (!reason) {
      setCertificateRevokeError('A revocation reason is required.')
      return
    }

    const certificateId = idOf(certificateToRevoke)
    setCertificateRevokeSubmitting(true)
    setCertificateRevokeError('')

    try {
      await revokeAdminCertificate(certificateId, reason)
      updateCertificateInState(certificateId, {
        status: 'revoked',
        revokeReason: reason,
        revokedAt: new Date().toISOString(),
      })
      setCertificateRevokeSubmitting(false)
      setCertificateToRevoke(null)
      setCertificateRevokeReason('')
      setCertificateRevokeError('')
      restoreCertificateRevokeFocus(certificateId)
    } catch (error) {
      setCertificateRevokeSubmitting(false)
      setCertificateRevokeError(getApiErrorMessage(error))
    }
  }

  const viewUser = async (userId) => {
    setUserDetail({ loading: true, error: '', data: null })
    try {
      const response = await getAdminUser(userId)
      setUserDetail({ loading: false, error: '', data: response.data?.data || response.data })
    } catch (error) {
      setUserDetail({ loading: false, error: getApiErrorMessage(error), data: null })
    }
  }

  const viewTrainerProfile = async (trainerId, trainerRecord = null) => {
    setTrainerDetail({ loading: true, error: '', profile: null, documents: [], rejectionReason: trainerRecord?.rejectionReason || '' })
    try {
      const [profileResponse, documentsResponse] = await Promise.all([
        getAdminTrainerProfile(trainerId),
        getAdminTrainerDocuments(trainerId),
      ])
      setTrainerDetail({
        loading: false,
        error: '',
        profile: profileResponse.data?.trainerProfile || profileResponse.data?.data,
        documents: documentsResponse.data?.data || [],
        trainerId,
        rejectionReason: trainerRecord?.rejectionReason || '',
      })
    } catch (error) {
      setTrainerDetail({ loading: false, error: getApiErrorMessage(error), profile: null, documents: [], trainerId, rejectionReason: trainerRecord?.rejectionReason || '' })
    }
  }

  const openTrainerRejection = (trainer) => {
    setRejectTrainer(trainer)
    setRejectionReason('')
  }

  const submitTrainerRejection = async () => {
    const reason = rejectionReason.trim()
    if (!reason) {
      setAction({ id: '', error: 'A rejection reason is required.', success: '' })
      return
    }

    const succeeded = await runTrainerApproval(
      idOf(rejectTrainer),
      { approvalStatus: 'rejected', rejectionReason: reason },
    )
    if (succeeded) {
      setRejectTrainer(null)
      setRejectionReason('')
    }
  }

  const openTrainerDocument = async (document) => {
    try {
      const response = await getAdminTrainerDocumentUrl(trainerDetail.trainerId, document._id)
      const url = response.data?.data?.url
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      setAction({ id: '', error: getApiErrorMessage(error), success: '' })
    }
  }

  const verifyTrainerDocument = async (document, status) => {
    let remarks = ''
    if (status === 'rejected') {
      remarks = window.prompt('Rejection remarks') || ''
      if (!remarks.trim()) {
        setAction({
          id: '',
          error: 'Rejection remarks are required.',
          success: '',
        })
        return
      }
    }
    try {
      await verifyAdminTrainerDocument(trainerDetail.trainerId, document._id, {
        status,
        ...(status === 'rejected' ? { remarks: remarks.trim() } : {}),
      })
      await viewTrainerProfile(trainerDetail.trainerId)
    } catch (error) {
      setAction({ id: '', error: getApiErrorMessage(error), success: '' })
    }
  }

  const viewMasterItem = async (itemId) => {
    const selectedKind = kind

    try {
      const response = await getMasterItem(selectedKind, itemId)

      if (masterKindRef.current === selectedKind) {
        setMasterDetail({ kind: selectedKind, data: response.data?.data || response.data })
      }
    } catch (error) {
      setAction({ id: '', error: getApiErrorMessage(error), success: '' })
    }
  }

  const deleteMasterRecord = async (itemId) => {
    const deleted = await runAction(itemId, () => deleteMasterItem(kind, itemId))

    if (deleted) {
      setMasterDetail(null)
    }
  }

  const updateMasterRecord = async (itemId, payload) => {
    let updateResponse
    const updated = await runAction(itemId, async () => {
      updateResponse = await updateMasterItem(kind, itemId, payload)
    })

    if (!updated || !masterDetail || masterDetail.kind !== kind || String(idOf(masterDetail.data)) !== String(itemId)) return

    const updatedItem = updateResponse?.data?.data || updateResponse?.data
    if (updatedItem) setMasterDetail({ kind, data: updatedItem })
  }

  const title =
    sections.find(([key]) => key === section)?.[1] || 'Admin'

  const hasCurrentData =
    state.section === section && Boolean(state.data)

  const data = pageOf(hasCurrentData ? state.data : null)

  const rows = listOf(
    state.data,
    section === 'trainers'
      ? ['data']
      : ['courses', 'enrollments'].includes(section) && queueMode === 'pending'
        ? [section]
        : section === 'requirements'
          ? ['trainingRequirements']
          : ['data'],
  )

  const requirementRows = rows.filter((row) =>
    requirementFilter === 'closed'
      ? row.status === 'closed'
      : row.status !== 'closed',
  )

  const table = (columns, empty) =>
    rows.length ? (
      <Table
        className="cc-page-reveal"
        rows={rows}
        columns={columns}
      />
    ) : (
      <EmptyState title={empty} />
    )

  const filters = (
    <SearchBar
      className="cc-page-reveal"
      id={`admin-${section}-search`}
      label={`Search ${title.toLowerCase()}`}
      value={search}
      onChange={(event) => setSearch(event.target.value)}
      onClear={() => {
        setSearch('')
        setSearchQuery('')
        setPage(1)
      }}
      clearable
      onSubmit={(event) => {
        event.preventDefault()

        const nextSearch = search.trim()

        setPage(1)
        setSearchQuery(nextSearch)
      }}
      placeholder={
        ['users', 'trainers'].includes(section)
          ? 'Search by name or email'
          : section === 'courses'
            ? 'Search by title or description'
            : 'Search by course or trainee'
      }
    />
  )

  const updateListFilter = (key, value) => {
    setListFilters((current) => {
      if (current[section]?.[key] === value) return current
      return {
        ...current,
        [section]: { ...current[section], [key]: value },
      }
    })
    setPage(1)
  }

  const resetListFilters = () => {
    setListFilters((current) => {
      if (JSON.stringify(current[section]) === JSON.stringify(emptyListFilters[section])) return current
      return { ...current, [section]: { ...emptyListFilters[section] } }
    })
    setPage(1)
  }

  const dateFilter = (key, label) => (
    <label className="cc-admin-select-field" htmlFor={`admin-${section}-${key}`} key={key}>
      <span className="cc-type-body-sm cc-auth-label">{label}</span>
      <input
        id={`admin-${section}-${key}`}
        className="cc-text-input cc-auth-input"
        type="date"
        value={listFilters[section]?.[key] || ''}
        onChange={(event) => updateListFilter(key, event.target.value)}
      />
    </label>
  )

  const listFilterBar = (() => {
    const current = listFilters[section] || {}
    if (section === 'users') return (
      <AdminFilterBar onReset={resetListFilters}>
        <AdminSelectField id="admin-users-role" label="Role" value={current.role} onChange={(event) => { const value = event.target.value; updateListFilter('role', value); if (value !== 'trainer') updateListFilter('approvalStatus', '') }} options={[{ value: '', label: 'All roles' }, { value: 'trainee', label: 'Trainees' }, { value: 'trainer', label: 'Trainers' }, { value: 'admin', label: 'Admins' }]} />
        <AdminSelectField id="admin-users-account-status" label="Account status" value={current.accountStatus} onChange={(event) => updateListFilter('accountStatus', event.target.value)} options={[{ value: '', label: 'All account statuses' }, { value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} />
        {current.role === 'trainer' ? <AdminSelectField id="admin-users-approval-status" label="Trainer approval" value={current.approvalStatus} onChange={(event) => updateListFilter('approvalStatus', event.target.value)} options={[{ value: '', label: 'All approval statuses' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} /> : null}
        <AdminSelectField id="admin-users-email-status" label="Email verification" value={current.emailStatus} onChange={(event) => updateListFilter('emailStatus', event.target.value)} options={[{ value: '', label: 'All email statuses' }, { value: 'verified', label: 'Verified' }, { value: 'unverified', label: 'Unverified' }]} />
      </AdminFilterBar>
    )
    if (section === 'trainers' && queueMode === 'all') return (
      <AdminFilterBar onReset={resetListFilters}>
        <AdminSelectField id="admin-trainers-approval-status" label="Trainer approval" value={current.approvalStatus} onChange={(event) => updateListFilter('approvalStatus', event.target.value)} options={[{ value: '', label: 'All approval statuses' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} />
      </AdminFilterBar>
    )
    if (section === 'courses' && queueMode !== 'pending') return (
      <AdminFilterBar onReset={resetListFilters}>
        <AdminSelectField id="admin-courses-status" label="Course status" value={current.status} onChange={(event) => updateListFilter('status', event.target.value)} options={[{ value: '', label: 'All course statuses' }, ...['draft', 'submitted', 'approved', 'published', 'rejected', 'archived'].map((value) => ({ value, label: statusLabel(value) }))]} />
        <AdminSelectField id="admin-courses-trainer" label="Trainer" value={current.trainer} onChange={(event) => updateListFilter('trainer', event.target.value)} options={[{ value: '', label: 'All trainers' }, ...filterOptions.trainers.map((item) => ({ value: idOf(item), label: nameOf(item) }))]} />
        <AdminSelectField id="admin-courses-requirement" label="Training requirement" value={current.requirement} onChange={(event) => updateListFilter('requirement', event.target.value)} options={[{ value: '', label: 'All requirements' }, ...filterOptions.requirements.map((item) => ({ value: idOf(item), label: item.title || item.name || 'Untitled requirement' }))]} />
      </AdminFilterBar>
    )
    if (section === 'enrollments' && queueMode !== 'pending') return (
      <AdminFilterBar onReset={resetListFilters}>
        <AdminSelectField id="admin-enrollments-status" label="Enrollment status" value={current.status} onChange={(event) => updateListFilter('status', event.target.value)} options={[{ value: '', label: 'All enrollment statuses' }, ...['pending', 'enrolled', 'completed', 'rejected', 'cancelled'].map((value) => ({ value, label: statusLabel(value) }))]} />
        <AdminSelectField id="admin-enrollments-course" label="Course" value={current.course} onChange={(event) => updateListFilter('course', event.target.value)} options={[{ value: '', label: 'All courses' }, ...filterOptions.courses.map((item) => ({ value: idOf(item), label: item.title || 'Untitled course' }))]} />
        <AdminSelectField id="admin-enrollments-trainee" label="Trainee" value={current.trainee} onChange={(event) => updateListFilter('trainee', event.target.value)} options={[{ value: '', label: 'All trainees' }, ...filterOptions.trainees.map((item) => ({ value: idOf(item), label: nameOf(item) }))]} />
      </AdminFilterBar>
    )
    if (section === 'certificates') return (
      <Card className="cc-admin-report-filters cc-admin-certificate-filters">
        <div className="cc-admin-report-filter-grid cc-admin-filter-grid">
          <AdminSelectField id="admin-certificates-status" label="Certificate status" value={current.status} onChange={(event) => updateListFilter('status', event.target.value)} options={[{ value: '', label: 'All certificate statuses' }, { value: 'issued', label: 'Issued' }, { value: 'revoked', label: 'Revoked' }]} />
          <AdminSelectField id="admin-certificates-course" label="Course" value={current.course} onChange={(event) => updateListFilter('course', event.target.value)} options={[{ value: '', label: 'All courses' }, ...filterOptions.courses.map((item) => ({ value: idOf(item), label: item.title || 'Untitled course' }))]} />
          <AdminSelectField id="admin-certificates-trainee" label="Trainee" value={current.trainee} onChange={(event) => updateListFilter('trainee', event.target.value)} options={[{ value: '', label: 'All trainees' }, ...filterOptions.trainees.map((item) => ({ value: idOf(item), label: nameOf(item) }))]} />
        </div>
        <div className="cc-admin-report-filter-grid cc-admin-filter-grid cc-admin-certificate-date-row">
          {dateFilter('from', 'From')}
          {dateFilter('to', 'To')}
          <Button className="cc-admin-certificate-reset" variant="utility" onClick={resetListFilters}>Reset filters</Button>
        </div>
      </Card>
    )
    if (section === 'feedback') return (
      <AdminFilterBar onReset={resetListFilters}>
        <AdminSelectField id="admin-feedback-status" label="Feedback status" value={current.status} onChange={(event) => updateListFilter('status', event.target.value)} options={[{ value: '', label: 'All feedback statuses' }, { value: 'visible', label: 'Visible' }, { value: 'hidden', label: 'Hidden' }]} />
        <AdminSelectField id="admin-feedback-course" label="Course" value={current.course} onChange={(event) => updateListFilter('course', event.target.value)} options={[{ value: '', label: 'All courses' }, ...filterOptions.courses.map((item) => ({ value: idOf(item), label: item.title || 'Untitled course' }))]} />
        <AdminSelectField id="admin-feedback-trainer" label="Trainer" value={current.trainer} onChange={(event) => updateListFilter('trainer', event.target.value)} options={[{ value: '', label: 'All trainers' }, ...filterOptions.trainers.map((item) => ({ value: idOf(item), label: nameOf(item) }))]} />
        <AdminSelectField id="admin-feedback-rating" label="Rating" value={current.rating} onChange={(event) => updateListFilter('rating', event.target.value)} options={[{ value: '', label: 'All ratings' }, ...[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: `${value} stars` }))]} />
        {dateFilter('from', 'From')}{dateFilter('to', 'To')}
      </AdminFilterBar>
    )
    return null
  })()

  const queueToolbar = ['trainers', 'courses', 'enrollments'].includes(section) ? (
    <div className="cc-admin-toolbar cc-page-reveal">
      <AdminSelectField
        id={`admin-${section}-queue`}
        label={section === 'trainers' ? 'Trainer queue' : section === 'courses' ? 'Course queue' : 'Enrollment queue'}
        value={queueMode}
        onChange={(event) => { setQueueMode(event.target.value); setPage(1) }}
        options={[{ value: 'all', label: 'All records' }, { value: 'pending', label: 'Pending review' }]}
      />
    </div>
  ) : null

  const results = (content, loadingLabel = `Loading ${title.toLowerCase()}…`) => {
    const resultLoading =
      state.loading || (!hasCurrentData && !state.error)

    return (
      <div
        className={`cc-admin-results ${resultLoading ? 'is-loading' : ''
          }`}
        aria-busy={resultLoading}
      >
        {resultLoading ? (
          <LoadingState label={loadingLabel} />
        ) : null}

        {state.error ? (
          <ErrorState
            message={state.error}
            onRetry={load}
          />
        ) : null}

        {hasCurrentData ? (
          <div className="cc-admin-results-content">
            {content}
          </div>
        ) : null}
      </div>
    )
  }

  const pagination = (
    <Pagination
      page={data.page || 1}
      totalPages={data.totalPages || 1}
      onPageChange={setPage}
    />
  )

  const courseDetailActions = detail?.course ? (() => {
    const courseId = String(idOf(detail.course))
    const isBusy = action.id === courseId

    return <>
      {detail.course.status === 'submitted' ? <Button variant="utility" disabled={isBusy} onClick={() => runCourseApproval(courseId)}>Approve</Button> : null}
      {detail.course.status === 'approved' ? <Button variant="utility" disabled={isBusy} onClick={() => runCoursePublication(courseId)}>Publish</Button> : null}
      {detail.course.status === 'published' ? <Button variant="utility" disabled={isBusy} onClick={() => runAction(courseId, () => unpublishAdminCourse(courseId))}>Unpublish</Button> : null}
      {detail.course.status !== 'archived' ? <Button variant="secondary" disabled={isBusy} onClick={() => runAction(courseId, () => archiveAdminCourse(courseId))}>Archive</Button> : null}
    </>
  })() : null

  const render = {
    overview: () => <OverviewSections data={data} />,

    users: () => userDetail ? (
      <UserDetailPanel detail={userDetail} onClose={() => setUserDetail(null)} />
    ) : (
      <>
        {filters}
        {listFilterBar}

        {results(
          <>
            {table(
              [
                {
                  key: 'fullName',
                  label: 'User',
                },
                {
                  key: 'email',
                  label: 'Email',
                },
                {
                  key: 'role',
                  label: 'Role',
                  render: (row) => <Status value={row.role} />,
                },
                {
                  key: 'accountStatus',
                  label: 'Account',
                  render: (row) => (
                    <Status value={row.accountStatus} />
                  ),
                },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (row) => (
                    <span className="cc-admin-inline-actions">
                      <Button variant="utility" onClick={() => viewUser(idOf(row))}>Inspect</Button>
                      <Button
                        variant="utility"
                        disabled={action.id === idOf(row)}
                        onClick={() =>
                          runAction(idOf(row), () =>
                            updateAdminUserStatus(
                              idOf(row),
                              row.accountStatus === 'active'
                                ? 'suspended'
                                : 'active',
                            ),
                          )
                        }
                      >
                        {row.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    </span>
                  ),
                },
              ],
              'No users found.',
            )}

            {pagination}
          </>,
        )}
      </>
    ),

    trainers: () => trainerDetail ? (
      <TrainerProfilePanel detail={trainerDetail} isApprovalBusy={action.id === String(trainerDetail.trainerId)} onClose={() => setTrainerDetail(null)} onDocumentUrl={openTrainerDocument} onVerify={verifyTrainerDocument} onApprove={(trainerId) => runTrainerApproval(trainerId, { approvalStatus: 'approved' })} onReject={openTrainerRejection} />
    ) : (
      <>
        {queueToolbar}
        {filters}
        {queueMode === 'all' ? listFilterBar : null}
        {table(
          [
            {
              key: 'fullName',
              label: 'Trainer',
            },
            {
              key: 'email',
              label: 'Email',
            },
            {
              key: 'emailStatus',
              label: 'Email verification',
              render: (row) => (
                <Status value={row.emailStatus} />
              ),
            },
            {
              key: 'approvalStatus',
              label: 'Approval status',
              render: (row) => <Status value={row.approvalStatus} />,
            },
            {
              key: 'rejectionReason',
              label: 'Rejection reason',
              render: (row) => row.rejectionReason || '—',
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (row) => (
                <span className="cc-admin-inline-actions">
                  <Button variant="utility" onClick={() => viewTrainerProfile(idOf(row), row)}>Inspect</Button>
                  {row.approvalStatus === 'pending' ? <><Button variant="utility" disabled={action.id === String(idOf(row))} onClick={() => runTrainerApproval(idOf(row), { approvalStatus: 'approved' })}>Approve</Button><Button variant="secondary" disabled={action.id === String(idOf(row))} onClick={() => openTrainerRejection(row)}>Reject</Button></> : null}
                </span>
              ),
            },
          ],
          'No pending trainer applications.',
        )}

        {pagination}
      </>
    ),

    courses: () => detail?.course ? (
      <DetailPanel detail={detail} onClose={() => setDetail(null)} actions={courseDetailActions} />
    ) : (
      <>
        {queueToolbar}
        {filters}
        {listFilterBar}

        {results(
          <>
            {table(
              [
                {
                  key: 'title',
                  label: 'Course',
                },
                {
                  key: 'trainer',
                  label: 'Trainer',
                  render: (row) => nameOf(row.trainer),
                },
                {
                  key: 'status',
                  label: 'Status',
                  render: (row) => <Status value={row.status} />,
                },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (row) => (
                    <span className="cc-admin-inline-actions">
                      <Button
                        variant="utility"
                        onClick={() =>
                          getAdminCourse(idOf(row))
                            .then((response) =>
                              setDetail(response.data?.data),
                            )
                            .catch((error) =>
                              setAction({
                                id: '',
                                error: getApiErrorMessage(error),
                              }),
                            )
                        }
                      >
                        Inspect
                      </Button>

                      {row.status === 'submitted' ? (
                        <Button
                          variant="utility"
                          disabled={action.id === String(idOf(row))}
                          onClick={() => runCourseApproval(idOf(row))}
                        >
                          Approve
                        </Button>
                      ) : null}

                      {row.status === 'approved' ? (
                        <Button
                          variant="utility"
                          disabled={action.id === String(idOf(row))}
                          onClick={() => runCoursePublication(idOf(row))}
                        >
                          Publish
                        </Button>
                      ) : null}

                      {row.status === 'published' ? (
                        <Button
                          variant="utility"
                          disabled={action.id === String(idOf(row))}
                          onClick={() =>
                            runAction(idOf(row), () =>
                              unpublishAdminCourse(idOf(row)),
                            )
                          }
                        >
                          Unpublish
                        </Button>
                      ) : null}

                      {row.status !== 'archived' ? (
                        <Button
                          variant="secondary"
                          disabled={action.id === String(idOf(row))}
                          onClick={() =>
                            runAction(idOf(row), () =>
                              archiveAdminCourse(idOf(row)),
                            )
                          }
                        >
                          Archive
                        </Button>
                      ) : null}
                    </span>
                  ),
                },
              ],
              'No courses found.',
            )}

            {pagination}
          </>,
        )}
      </>
    ),

    enrollments: () => detail?.enrollment ? (
      <DetailPanel detail={detail} onClose={() => setDetail(null)} />
    ) : (
      <>
        {queueToolbar}
        {filters}
        {listFilterBar}

        {results(
          <>
            {table(
              [
                {
                  key: 'course',
                  label: 'Course',
                  render: (row) => row.course?.title || '—',
                },
                {
                  key: 'trainee',
                  label: 'Trainee',
                  render: (row) => nameOf(row.trainee),
                },
                {
                  key: 'status',
                  label: 'Status',
                  render: (row) => <Status value={row.status} />,
                },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (row) => (
                    <span className="cc-admin-inline-actions">
                      <Button
                        variant="utility"
                        onClick={() =>
                          Promise.all([
                            getAdminEnrollment(idOf(row)),
                            getAdminCourse(idOf(row.course)),
                          ]).then(([enrollmentResponse, courseResponse]) => setDetail({
                            ...enrollmentResponse.data?.data,
                            courseCatalog: courseResponse.data?.data,
                          }))
                            .catch((error) =>
                              setAction({
                                id: '',
                                error: getApiErrorMessage(error),
                              }),
                            )
                        }
                      >
                        Inspect
                      </Button>

                      {row.status === 'pending' ? (
                        <>
                          <Button
                            variant="utility"
                            onClick={() =>
                              runAction(idOf(row), () =>
                                updateEnrollmentStatus(
                                  idOf(row),
                                  'enrolled',
                                ),
                              )
                            }
                          >
                            Approve
                          </Button>

                          <Button
                            variant="secondary"
                            onClick={() =>
                              runAction(idOf(row), () =>
                                updateEnrollmentStatus(
                                  idOf(row),
                                  'rejected',
                                ),
                              )
                            }
                          >
                            Reject
                          </Button>
                        </>
                      ) : null}
                    </span>
                  ),
                },
              ],
              'No enrollment records found.',
            )}

            {pagination}
          </>,
        )}
      </>
    ),

    requirements: () => (
      <>
        <RequirementForm
          form={requirementForm}
          setForm={setRequirementForm}
          disabled={action.id === 'new-requirement'}
          masterOptions={requirementMasterOptions}
          masterDataError={requirementMasterDataError}
          masterDataLoading={requirementMasterDataLoading}
          onSubmit={submitRequirement}
        />

        <div className="cc-requirement-filter">
          <AdminSelectField
            id="admin-requirement-status"
            label="Requirement status"
            value={requirementFilter}
            onChange={(event) => setRequirementFilter(event.target.value)}
            options={[{ value: 'active', label: 'Active requirements' }, { value: 'closed', label: 'Closed requirements' }]}
          />

          <span className="cc-type-caption">
            {data.count ?? requirementRows.length} total
          </span>
        </div>

        {requirementRows.length ? (
          <Table
            rows={requirementRows}
            columns={[
              {
                key: 'title',
                label: 'Requirement',
              },
              {
                key: 'department',
                label: 'Department',
              },
              {
                key: 'assignedTrainer',
                label: 'Assigned trainer',
                render: (row) =>
                  row.assignedTrainer ? (
                    <span>
                      {nameOf(row.assignedTrainer)}
                      <br />
                      <span className="cc-type-caption">
                        {row.assignedTrainer.email || '—'}
                      </span>
                    </span>
                  ) : row.status === 'assigned' ? (
                    'No trainer recorded'
                  ) : (
                    '—'
                  ),
              },
              {
                key: 'status',
                label: 'Status',
                render: (row) => <Status value={row.status} />,
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (row) => (
                  <span className="cc-admin-inline-actions">
                    <Button variant="utility" onClick={() => navigate(`/admin/requirements/${idOf(row)}?status=${requirementFilter}&page=${page}`)}>View</Button>

                    {row.status === 'draft' ? (
                      <Button
                        variant="utility"
                        disabled={action.id === idOf(row)}
                        onClick={() =>
                          runAction(idOf(row), () =>
                            updateTrainingRequirement(idOf(row), {
                              status: 'open',
                            }),
                          )
                        }
                      >
                        Open
                      </Button>
                    ) : null}

                    {row.status !== 'closed' ? (
                      <Button
                        variant="secondary"
                        disabled={action.id === idOf(row)}
                        onClick={() => setRequirementToClose(row)}
                      >
                        Close
                      </Button>
                    ) : null}
                  </span>
                ),
              },
            ]}
          />
        ) : (
          <EmptyState
            title={
              requirementFilter === 'closed'
                ? 'No closed requirements found.'
                : 'No active training requirements found.'
            }
          />
        )}

      </>
    ),

    'master-data': () => (
      <>
        <div className="cc-admin-master-form">
          <AdminSelectField
            id="admin-master-data-type"
            label="Data type"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            options={[{ value: 'competencies', label: 'Competencies' }, { value: 'skills', label: 'Skills' }]}
          />
          <label className="cc-admin-select-field" htmlFor="admin-master-name">
            <span className="cc-type-body-sm cc-auth-label">New name</span>
            <input id="admin-master-name" className="cc-text-input cc-auth-input" value={masterName} onChange={(event) => setMasterName(event.target.value)} />
          </label>
          <Button
            disabled={!masterName.trim()}
            onClick={() =>
              runAction('new', async () => {
                await createMasterItem(kind, {
                  name: masterName.trim(),
                })

                setMasterName('')
              })
            }
          >
            Add
          </Button>
        </div>

        {results(table(
          [
            {
              key: 'name',
              label: 'Name',
            },
            {
              key: 'status',
              label: 'Status',
              render: (row) => <Status value={row.status} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (row) => (
                <span className="cc-admin-inline-actions">
                  <Button variant="utility" onClick={() => viewMasterItem(idOf(row))}>Inspect</Button>
                  <Button
                    variant="utility"
                    onClick={() =>
                      updateMasterRecord(idOf(row), {
                        status:
                          row.status === 'active'
                            ? 'inactive'
                            : 'active',
                      })
                    }
                  >
                    {row.status === 'active'
                      ? 'Deactivate'
                      : 'Activate'}
                  </Button>

                  <Button
                    variant="secondary"
                    onClick={() =>
                      deleteMasterRecord(idOf(row))
                    }
                  >
                    Delete
                  </Button>
                </span>
              ),
            },
          ],
          `No ${kind} found.`,
        ), 'Refreshing master data…')}

        {pagination}
        {masterDetail ? <MasterItemDetailPanel kind={masterDetail.kind} item={masterDetail.data} onClose={() => setMasterDetail(null)} /> : null}
      </>
    ),

    certificates: () => (
      <>
        {listFilterBar}
        {table(
          [
            {
              key: 'course',
              label: 'Course',
              render: (row) => row.course?.title || '—',
            },
            {
              key: 'trainee',
              label: 'Trainee',
              render: (row) => nameOf(row.trainee),
            },
            {
              key: 'issuedAt',
              label: 'Issued',
              render: (row) =>
                row.issuedAt
                  ? new Date(row.issuedAt).toLocaleDateString()
                  : '—',
            },
            {
              key: 'status',
              label: 'Status',
              render: (row) => <Status value={row.status} />,
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (row) =>
                row.status === 'issued' ? (
                  <Button
                    variant="secondary"
                    ref={(node) => {
                      const certificateId = idOf(row)
                      if (node) certificateRevokeButtonRefs.current.set(certificateId, node)
                      else certificateRevokeButtonRefs.current.delete(certificateId)
                    }}
                    aria-label={`Revoke certificate ${row.certificateId || idOf(row)}`}
                    onClick={() =>
                      openCertificateRevoke(row)
                    }
                  >
                    Revoke
                  </Button>
                ) : (
                  '—'
                ),
            },
          ],
          'No certificates found.',
        )}

        {pagination}
      </>
    ),

    feedback: () => (
      <>
        {listFilterBar}
        {table(
          [
            {
              key: 'course',
              label: 'Course',
              render: (row) => row.course?.title || '—',
            },
            {
              key: 'trainee',
              label: 'Trainee',
              render: (row) => nameOf(row.trainee),
            },
            {
              key: 'courseRating',
              label: 'Course rating',
            },
            {
              key: 'trainerRating',
              label: 'Trainer rating',
            },
            {
              key: 'status',
              label: 'Status',
              render: (row) => <Status value={row.status} />,
            },
            {
              key: 'comment',
              label: 'Comment',
            },
            {
              key: 'actions',
              label: 'Actions',
              render: (row) => (
                <Button
                  variant="utility"
                  disabled={action.id === idOf(row)}
                  onClick={() =>
                    runAction(idOf(row), () =>
                      updateAdminFeedbackStatus(
                        idOf(row),
                        row.status === 'hidden'
                          ? 'visible'
                          : 'hidden',
                      ),
                    )
                  }
                >
                  {row.status === 'hidden' ? 'Restore' : 'Hide'}
                </Button>
              ),
            },
          ],
          'No feedback found.',
        )}

        {pagination}
      </>
    ),
  }

  const isSearchSection = searchableSections.has(section)
  const isInlineDataSection = isSearchSection || section === 'master-data'
  const spotlightKey = section === 'overview'
    ? [
      data.courseStatistics?.draftCourses,
      data.courseStatistics?.submittedCourses,
      data.courseStatistics?.publishedCourses,
      data.enrollmentStatistics?.pendingEnrollments,
      data.enrollmentStatistics?.completedEnrollments,
    ].join('|')
    : ''
  const isDetailView = Boolean(
    (section === 'users' && userDetail) ||
    (section === 'trainers' && trainerDetail) ||
    (section === 'courses' && detail?.course) ||
    (section === 'enrollments' && detail?.enrollment),
  )
  const detailTitle = section === 'users'
    ? 'User details'
    : section === 'trainers'
      ? 'Trainer details'
      : section === 'courses'
        ? 'Course details'
        : 'Enrollment details'
  const clearDetail = () => {
    if (section === 'users') setUserDetail(null)
    else if (section === 'trainers') setTrainerDetail(null)
    else setDetail(null)
  }

  return (
    <AdminPageShell
      key={section}
      title={isDetailView ? detailTitle : title}
      description={isDetailView ? `Review selected ${detailTitle.toLowerCase()}.` : 'Manage the Capacity Connect platform.'}
      actions={isDetailView ? <Button variant="secondary" onClick={clearDetail}>Back to {title}</Button> : null}
      loading={
        isInlineDataSection
          ? false
          : state.loading || (!hasCurrentData && !state.error)
      }
      error={isInlineDataSection ? '' : state.error}
      onRetry={load}
      loadingLabel={`Loading ${title.toLowerCase()}…`}
      motionReady={
        hasCurrentData && !state.loading && !state.error
      }
      countFormatter={formatAdminCount}
      spotlightKey={spotlightKey}
    >
      <div className="cc-admin-content">
        {!isSearchSection && section !== 'master-data' && state.loading ? (
          <LoadingState
            label={`Refreshing ${title.toLowerCase()}…`}
          />
        ) : null}

        {!isSearchSection && section !== 'master-data' && state.error ? (
          <ErrorState
            message={state.error}
            onRetry={load}
          />
        ) : null}

        {action.error ? (
          <ErrorState message={action.error} />
        ) : null}

        {action.success ? (
          <p
            className="cc-type-body-sm cc-success-message"
            role="status"
          >
            {action.success}
          </p>
        ) : null}

        <ConfirmDialog
          isOpen={Boolean(requirementToClose)}
          title="Close training requirement?"
          message="Are you sure you want to close this requirement? This action will prevent further trainer matching and selection."
          confirmLabel="Close requirement"
          submitting={action.id === (requirementToClose ? idOf(requirementToClose) : '')}
          onCancel={() => { if (action.id !== idOf(requirementToClose)) setRequirementToClose(null) }}
          onConfirm={confirmCloseRequirement}
        />

        {render[section]?.() || (
          <EmptyState title="Admin section not found." />
        )}

        <Modal
          isOpen={Boolean(rejectTrainer)}
          title="Reject trainer application"
          onClose={() => {
            if (action.id !== String(idOf(rejectTrainer))) setRejectTrainer(null)
          }}
        >
          <label className="cc-auth-field">
            <span className="cc-type-body-sm cc-auth-label">Rejection reason</span>
            <textarea
              className="cc-text-input cc-profile-textarea"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              minLength="1"
              maxLength="1000"
              rows="4"
              autoFocus
              required
            />
          </label>
          <div className="cc-dialog-actions">
            <Button variant="secondary" disabled={action.id === String(idOf(rejectTrainer))} onClick={() => setRejectTrainer(null)}>Cancel</Button>
            <Button onClick={submitTrainerRejection} disabled={!rejectionReason.trim() || action.id === String(idOf(rejectTrainer))}>{action.id === String(idOf(rejectTrainer)) ? 'Rejecting…' : 'Reject trainer'}</Button>
          </div>
        </Modal>

        <Modal
          isOpen={Boolean(certificateToRevoke)}
          title="Revoke certificate?"
          onClose={closeCertificateRevoke}
        >
          {certificateToRevoke ? (
            <>
              <dl className="cc-admin-certificate-revoke-summary">
                <div><dt>Trainee</dt><dd>{nameOf(certificateToRevoke.trainee)}</dd></div>
                <div><dt>Course</dt><dd>{certificateToRevoke.course?.title || '—'}</dd></div>
                <div><dt>Certificate ID</dt><dd>{certificateToRevoke.certificateId || idOf(certificateToRevoke)}</dd></div>
              </dl>
              <p className="cc-admin-certificate-revoke-warning" role="alert">
                This is permanent. The certificate will fail public verification and can&apos;t be restored or issued again.
              </p>
              {certificateRevokeError ? <p className="cc-form-feedback-error" role="alert">{certificateRevokeError}</p> : null}
              <label className="cc-auth-field cc-admin-certificate-revoke-reason">
                <span className="cc-type-body-sm cc-auth-label">Reason</span>
                <textarea
                  className="cc-text-input cc-auth-input"
                  value={certificateRevokeReason}
                  onChange={(event) => setCertificateRevokeReason(event.target.value)}
                  minLength="1"
                  maxLength="1000"
                  rows="4"
                  autoFocus
                  required
                  disabled={certificateRevokeSubmitting}
                />
                <span className="cc-type-caption">{certificateRevokeReason.length}/1000</span>
              </label>
              <div className="cc-dialog-actions">
                <Button variant="secondary" onClick={closeCertificateRevoke} disabled={certificateRevokeSubmitting}>Cancel</Button>
                <Button className="cc-admin-certificate-revoke-submit" onClick={submitCertificateRevoke} disabled={certificateRevokeSubmitting || !certificateRevokeReason.trim()}>
                  {certificateRevokeSubmitting ? 'Revoking…' : 'Revoke certificate'}
                </Button>
              </div>
            </>
          ) : null}
        </Modal>
      </div>
    </AdminPageShell>
  )
}

export default AdminDashboardPage
