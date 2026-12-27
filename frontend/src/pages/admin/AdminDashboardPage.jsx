
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'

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
  getPendingTrainers,
  getPendingAdminCourses,
  getPendingAdminEnrollments,
  getSavedTrainerMatches,
  getTrainerMatches,
  getTrainingRequirement,
  getTrainingRequirements,
  publishAdminCourse,
  revokeAdminCertificate,
  selectTrainer,
  unpublishAdminCourse,
  updateAdminFeedbackStatus,
  updateAdminUserStatus,
  updateCourseApproval,
  updateEnrollmentStatus,
  updateMasterItem,
  updateTrainerMatchStatus,
  updateTrainingRequirement,
  updateTrainerApproval,
  verifyAdminTrainerDocument,
} from '../../api/admin.js'

import { getApiErrorMessage } from '../../api/client.js'

import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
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
  MatchPanel,
  OverviewSections,
  RequirementForm,
  RequirementDetailPanel,
  TrainerProfilePanel,
  TrainerPanel,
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

const matchTrainerId = (row) =>
  idOf(row.trainer || row.user || row.trainerId || row)

const updateMatchStatusInState = (current, trainerId, status) => {
  if (!current?.data) return current

  const data = current.data
  const key = ['trainers', 'matches', 'results'].find((name) =>
    Array.isArray(data?.[name]),
  )

  const rows = Array.isArray(data) ? data : key ? data[key] : []

  const updatedRows = rows.map((row) =>
    matchTrainerId(row) === trainerId
      ? { ...row, status }
      : row,
  )

  if (Array.isArray(data)) {
    return { ...current, data: updatedRows }
  }

  if (key) {
    return {
      ...current,
      data: {
        ...data,
        [key]: updatedRows,
      },
    }
  }

  return current
}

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
    pending: 'warning',
    submitted: 'warning',
    enrolled: 'info',
    rejected: 'danger',
    suspended: 'danger',
    archived: 'muted',
    revoked: 'danger',
  })[String(value).toLowerCase()] || 'default'

const Status = ({ value }) => (
  <Badge tone={toneFor(value)}>{value || '—'}</Badge>
)

const formatAdminCount = (value) => Number(value).toLocaleString()

const searchableSections = new Set([
  'users',
  'courses',
  'enrollments',
])

const AdminDashboardPage = () => {
  const { section: routeSection } = useParams()
  const [searchParams] = useSearchParams()
  const section = routeSection || 'overview'
  const requestedQueue = searchParams.get('queue')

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

  const [requirementForm, setRequirementForm] = useState({
    title: '',
    description: '',
    department: '',
    skillName: '',
    minimumProficiency: 'intermediate',
    isMandatory: false,
  })

  const [search, setSearch] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [kind, setKind] = useState('competencies')
  const [matchData, setMatchData] = useState(null)
  const [detail, setDetail] = useState(null)
  const [userDetail, setUserDetail] = useState(null)
  const [trainerDetail, setTrainerDetail] = useState(null)
  const [rejectTrainer, setRejectTrainer] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [masterDetail, setMasterDetail] = useState(null)
  const [requirementDetail, setRequirementDetail] = useState(null)
  const [masterName, setMasterName] = useState('')
  const [requirementFilter, setRequirementFilter] = useState('active')
  const [queueMode, setQueueMode] = useState(requestedQueue === 'pending' ? 'pending' : 'all')

  const requestSequence = useRef(0)
  const masterKindRef = useRef(kind)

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
        })
      } else if (section === 'trainers') {
        response = await (queueMode === 'pending' ? getPendingTrainers : getAdminTrainers)({
          page,
          limit: 20,
        })
      } else if (section === 'courses') {
        response = queueMode === 'pending'
          ? await getPendingAdminCourses({ page, limit: 20 })
          : await getAdminCourses({ search: searchQuery || undefined, page, limit: 20 })
      } else if (section === 'enrollments') {
        response = queueMode === 'pending'
          ? await getPendingAdminEnrollments({ page, limit: 20 })
          : await getAdminEnrollments({ search: searchQuery || undefined, page, limit: 20 })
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
        })
      } else {
        response = await getAdminFeedback({
          page,
          limit: 20,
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
  }, [kind, page, queueMode, searchQuery, section])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setPage(1)
    setSearch('')
    setSearchQuery('')
    setState({
      loading: true,
      error: '',
      data: null,
      section: null,
    })
    setMatchData(null)
    setDetail(null)
    setUserDetail(null)
    setTrainerDetail(null)
    setMasterDetail(null)
    setRequirementDetail(null)

    if (section !== 'requirements') {
      setRequirementFilter('active')
    }

    setQueueMode(section === 'trainers' || (section === 'courses' && requestedQueue === 'pending') ? 'pending' : 'all')
  }, [section, requestedQueue])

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

  const refreshSavedMatchData = async (requirementId) => {
    try {
      const response = await getSavedTrainerMatches(requirementId)

      setMatchData((current) =>
        current?.id === requirementId
          ? {
            ...current,
            data: response.data?.data || response.data,
          }
          : current,
      )
    } catch (error) {
      setAction({
        id: '',
        error: getApiErrorMessage(error),
        success: '',
      })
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

    const succeeded = await runAction(
      idOf(rejectTrainer),
      () => updateTrainerApproval(idOf(rejectTrainer), { approvalStatus: 'rejected', rejectionReason: reason }),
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
    try {
      await verifyAdminTrainerDocument(trainerDetail.trainerId, document._id, {
        status,
        ...(status === 'rejected' ? { remarks: 'Document requires review.' } : {}),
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

  const viewRequirement = async (requirementId) => {
    try {
      const response = await getTrainingRequirement(requirementId)
      setRequirementDetail(response.data?.data || response.data)
    } catch (error) {
      setAction({ id: '', error: getApiErrorMessage(error), success: '' })
    }
  }

  const title =
    sections.find(([key]) => key === section)?.[1] || 'Admin'

  const hasCurrentData =
    state.section === section && Boolean(state.data)

  const data = pageOf(hasCurrentData ? state.data : null)

  const rows = listOf(
    state.data,
    section === 'trainers'
      ? ['trainers']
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
      onSubmit={(event) => {
        event.preventDefault()

        const nextSearch = search.trim()

        setPage(1)
        setSearchQuery(nextSearch)
      }}
      placeholder={
        section === 'users'
          ? 'Search by name or email'
          : section === 'courses'
            ? 'Search by title or description'
            : 'Search by course or trainee'
      }
    />
  )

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

  const courseDetailActions = detail?.course ? <>
    {detail.course.status === 'submitted' ? <Button variant="utility" onClick={() => runAction(idOf(detail.course), () => updateCourseApproval(idOf(detail.course), { approvalStatus: 'approved' }))}>Approve</Button> : null}
    {detail.course.status === 'approved' ? <Button variant="utility" onClick={() => runAction(idOf(detail.course), () => publishAdminCourse(idOf(detail.course)))}>Publish</Button> : null}
    {detail.course.status === 'published' ? <Button variant="utility" onClick={() => runAction(idOf(detail.course), () => unpublishAdminCourse(idOf(detail.course)))}>Unpublish</Button> : null}
    {detail.course.status !== 'archived' ? <Button variant="secondary" onClick={() => runAction(idOf(detail.course), () => archiveAdminCourse(idOf(detail.course)))}>Archive</Button> : null}
  </> : null

  const render = {
    overview: () => <OverviewSections data={data} />,

    users: () => userDetail ? (
      <UserDetailPanel detail={userDetail} onClose={() => setUserDetail(null)} />
    ) : (
      <>
        {filters}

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
      <TrainerProfilePanel detail={trainerDetail} onClose={() => setTrainerDetail(null)} onDocumentUrl={openTrainerDocument} onVerify={verifyTrainerDocument} onApprove={(trainerId) => runAction(trainerId, () => updateTrainerApproval(trainerId, { approvalStatus: 'approved' }))} onReject={openTrainerRejection} />
    ) : (
      <>
        {queueToolbar}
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
                  {row.approvalStatus === 'pending' ? <><Button variant="utility" onClick={() => runAction(idOf(row), () => updateTrainerApproval(idOf(row), { approvalStatus: 'approved' }))}>Approve</Button><Button variant="secondary" onClick={() => openTrainerRejection(row)}>Reject</Button></> : null}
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
                          onClick={() =>
                            runAction(idOf(row), () =>
                              updateCourseApproval(idOf(row), {
                                approvalStatus: 'approved',
                              }),
                            )
                          }
                        >
                          Approve
                        </Button>
                      ) : null}

                      {row.status === 'approved' ? (
                        <Button
                          variant="utility"
                          onClick={() =>
                            runAction(idOf(row), () =>
                              publishAdminCourse(idOf(row)),
                            )
                          }
                        >
                          Publish
                        </Button>
                      ) : null}

                      {row.status === 'published' ? (
                        <Button
                          variant="utility"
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
          onSubmit={() =>
            runAction('new-requirement', async () => {
              await createTrainingRequirement({
                title: requirementForm.title.trim(),
                description: requirementForm.description.trim(),
                department:
                  requirementForm.department.trim() || undefined,
                requiredSkills: [
                  {
                    name: requirementForm.skillName.trim(),
                    minimumProficiency:
                      requirementForm.minimumProficiency,
                    isMandatory: requirementForm.isMandatory,
                  },
                ],
              })

              setRequirementForm({
                title: '',
                description: '',
                department: '',
                skillName: '',
                minimumProficiency: 'intermediate',
                isMandatory: false,
              })
            })
          }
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
                    <Button variant="utility" onClick={() => viewRequirement(idOf(row))}>Inspect</Button>
                    {['assigned', 'closed'].includes(row.status) ? (
                      <Button
                        variant="utility"
                        disabled={
                          matchData?.loading &&
                          matchData.id === idOf(row)
                        }
                        onClick={() => viewAssignedTrainer(row)}
                      >
                        View trainer
                      </Button>
                    ) : (
                      <Button
                        variant="utility"
                        disabled={
                          matchData?.loading &&
                          matchData.id === idOf(row)
                        }
                        onClick={() =>
                          viewMatches(idOf(row), row.status)
                        }
                      >
                        View matches
                      </Button>
                    )}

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
                        onClick={() =>
                          runAction(idOf(row), () =>
                            closeTrainingRequirement(idOf(row)),
                          )
                        }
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

        {matchData?.assignedTrainer !== undefined ? (
          <TrainerPanel {...matchData} />
        ) : matchData ? (
          <MatchPanel
            loading={matchData.loading}
            error={matchData.error}
            data={matchData.data}
            canManage={
              !['assigned', 'closed'].includes(matchData.status)
            }
            canSelect={matchData.status === 'open'}
            selectingId={action.id}
            onShortlist={async (trainerId) => {
              const requirementId = matchData.id

              const shortlisted = await runAction(
                trainerId,
                () =>
                  updateTrainerMatchStatus(
                    requirementId,
                    trainerId,
                    'shortlisted',
                  ),
              )

              if (shortlisted) {
                setMatchData((current) =>
                  updateMatchStatusInState(
                    current,
                    trainerId,
                    'shortlisted',
                  ),
                )

                await refreshSavedMatchData(requirementId)
              }
            }}
            onSelect={async (trainerId) => {
              const selected = await runAction(
                trainerId,
                () => selectTrainer(matchData.id, trainerId),
              )

              if (selected) {
                setMatchData(null)
              }
            }}
          />
        ) : null}
        {requirementDetail ? <RequirementDetailPanel requirement={requirementDetail} onClose={() => setRequirementDetail(null)} /> : null}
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
                    onClick={() =>
                      runAction(idOf(row), () =>
                        revokeAdminCertificate(
                          idOf(row),
                          'Revoked by an administrator.',
                        ),
                      )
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

  const viewMatches = async (requirementId, status) => {
    if (matchData?.loading) return

    setMatchData({
      id: requirementId,
      status,
      loading: true,
      error: '',
      data: null,
    })

    try {
      let response

      if (['assigned', 'closed'].includes(status)) {
        response = await getSavedTrainerMatches(requirementId)
      } else {
        await getTrainerMatches(requirementId)
        response = await getSavedTrainerMatches(requirementId)
      }

      setMatchData({
        id: requirementId,
        status,
        loading: false,
        error: '',
        data: response.data?.data || response.data,
      })
    } catch (error) {
      setMatchData({
        id: requirementId,
        status,
        loading: false,
        error: getApiErrorMessage(error),
        data: null,
      })
    }
  }

  const viewAssignedTrainer = async (row) => {
    const requirementId = idOf(row)

    setMatchData({
      id: requirementId,
      status: row.status,
      assignedTrainer: row.assignedTrainer || null,
      loading: true,
      error: '',
      data: null,
    })

    try {
      const response =
        await getSavedTrainerMatches(requirementId)

      setMatchData({
        id: requirementId,
        status: row.status,
        assignedTrainer: row.assignedTrainer || null,
        loading: false,
        error: '',
        data: response.data?.data || response.data,
      })
    } catch (error) {
      setMatchData({
        id: requirementId,
        status: row.status,
        assignedTrainer: row.assignedTrainer || null,
        loading: false,
        error: getApiErrorMessage(error),
        data: null,
      })
    }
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

        {render[section]?.() || (
          <EmptyState title="Admin section not found." />
        )}

        <Modal
          isOpen={Boolean(rejectTrainer)}
          title="Reject trainer application"
          onClose={() => setRejectTrainer(null)}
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
            <Button variant="secondary" onClick={() => setRejectTrainer(null)}>Cancel</Button>
            <Button onClick={submitTrainerRejection} disabled={!rejectionReason.trim()}>Reject trainer</Button>
          </div>
        </Modal>
      </div>
    </AdminPageShell>
  )
}

export default AdminDashboardPage
