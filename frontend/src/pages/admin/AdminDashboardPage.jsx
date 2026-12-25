import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  archiveAdminCourse, closeTrainingRequirement, createMasterItem, createTrainingRequirement, deleteMasterItem,
  getAdminCertificates, getAdminCourse, getAdminCourses, getAdminDashboard, getAdminEnrollment, getAdminEnrollments,
  getAdminFeedback, getAdminUsers, getMasterItems, getPendingTrainers, getSavedTrainerMatches, getTrainerMatches, getTrainingRequirements,
  publishAdminCourse, revokeAdminCertificate, selectTrainer, unpublishAdminCourse,
  updateAdminFeedbackStatus, updateAdminUserStatus, updateCourseApproval, updateEnrollmentStatus, updateMasterItem,
  updateTrainerMatchStatus, updateTrainingRequirement,
  updateTrainerApproval,
} from '../../api/admin.js'
import { getApiErrorMessage } from '../../api/client.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import Table from '../../components/ui/Table.jsx'

const sections = [['overview', 'Overview'], ['users', 'Users'], ['trainers', 'Trainers'], ['courses', 'Courses'], ['enrollments', 'Enrollments'], ['requirements', 'Requirements'], ['master-data', 'Master data'], ['certificates', 'Certificates'], ['feedback', 'Feedback']]
const idOf = (value) => value?._id || value?.id || value
const nameOf = (value) => value?.fullName || value?.name || '—'
const matchTrainerId = (row) => idOf(row.trainer || row.user || row.trainerId || row)
const updateMatchStatusInState = (current, trainerId, status) => {
  if (!current?.data) return current
  const data = current.data
  const key = ['trainers', 'matches', 'results'].find((name) => Array.isArray(data?.[name]))
  const rows = Array.isArray(data) ? data : key ? data[key] : []
  const updatedRows = rows.map((row) => matchTrainerId(row) === trainerId ? { ...row, status } : row)
  if (Array.isArray(data)) return { ...current, data: updatedRows }
  if (key) return { ...current, data: { ...data, [key]: updatedRows } }
  return current
}
const listOf = (payload, keys = ['data']) => keys.map((key) => payload?.data?.[key] || payload?.[key]).find(Array.isArray) || []
const pageOf = (payload) => payload?.data || payload || {}
const toneFor = (value) => ({ active: 'success', approved: 'success', published: 'success', completed: 'success', issued: 'success', pending: 'warning', submitted: 'warning', enrolled: 'info', rejected: 'danger', suspended: 'danger', archived: 'muted', revoked: 'danger' }[String(value).toLowerCase()] || 'default')
const Status = ({ value }) => <Badge tone={toneFor(value)}>{value || '—'}</Badge>

const AdminDashboardPage = () => {
  const { section: routeSection } = useParams()
  const section = routeSection || 'overview'
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [action, setAction] = useState({ id: '', error: '', success: '' })
  const [requirementForm, setRequirementForm] = useState({ title: '', description: '', department: '', skillName: '', minimumProficiency: 'intermediate', isMandatory: false })
  const [search, setSearch] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [kind, setKind] = useState('competencies')
  const [matchData, setMatchData] = useState(null)
  const [detail, setDetail] = useState(null)
  const [masterName, setMasterName] = useState('')
  const [requirementFilter, setRequirementFilter] = useState('active')
  const requestSequence = useRef(0)
  const load = useCallback(async () => {
    const requestId = ++requestSequence.current
    setState((old) => ({ ...old, loading: true, error: '' }))
    try {
      let response
      if (section === 'overview') response = await getAdminDashboard()
      else if (section === 'users') response = await getAdminUsers({ search: searchQuery || undefined, page, limit: 20 })
      else if (section === 'trainers') response = await getPendingTrainers({ page, limit: 20 })
      else if (section === 'courses') response = await getAdminCourses({ search: searchQuery || undefined, page, limit: 20 })
      else if (section === 'enrollments') response = await getAdminEnrollments({ search: searchQuery || undefined, page, limit: 20 })
      else if (section === 'requirements') response = await getTrainingRequirements({ page, limit: 20 })
      else if (section === 'master-data') response = await getMasterItems(kind, { search: searchQuery || undefined, page, limit: 20 })
      else if (section === 'certificates') response = await getAdminCertificates({ page, limit: 20 })
      else response = await getAdminFeedback({ page, limit: 20 })
      if (requestId === requestSequence.current) setState({ loading: false, error: '', data: response.data })
    } catch (error) {
      if (requestId === requestSequence.current) setState({ loading: false, error: getApiErrorMessage(error), data: null })
    }
  }, [kind, page, searchQuery, section])
  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1); setSearch(''); setSearchQuery(''); setMatchData(null); setDetail(null); if (section !== 'requirements') setRequirementFilter('active') }, [section, kind])
  useEffect(() => { setAction({ id: '', error: '', success: '' }) }, [section])
  useEffect(() => {
    if (!action.success && !action.error) return undefined
    const timeout = window.setTimeout(() => setAction((current) => ({ ...current, error: '', success: '' })), action.success ? 3500 : 5000)
    return () => window.clearTimeout(timeout)
  }, [action.error, action.success])
  const runAction = async (id, operation) => {
    setAction({ id, error: '', success: '' })
    try { await operation(); await load(); setAction({ id: '', error: '', success: 'Operation completed successfully.' }); return true } catch (error) { setAction({ id: '', error: getApiErrorMessage(error), success: '' }); return false }
  }
  const refreshSavedMatchData = async (requirementId) => {
    try {
      const response = await getSavedTrainerMatches(requirementId)
      setMatchData((current) => current?.id === requirementId
        ? { ...current, data: response.data?.data || response.data }
        : current)
    } catch (error) {
      setAction({ id: '', error: getApiErrorMessage(error), success: '' })
    }
  }
  const title = sections.find(([key]) => key === section)?.[1] || 'Admin'
  const data = pageOf(state.data)
  const rows = listOf(state.data, section === 'trainers' ? ['trainers'] : section === 'requirements' ? ['trainingRequirements'] : ['data'])
  const requirementRows = rows.filter((row) => requirementFilter === 'closed' ? row.status === 'closed' : row.status !== 'closed')
  if (state.loading && !state.data) return <><PageHeader eyebrow="Admin workspace" title={title} description="Manage the Capacity Connect platform." /><LoadingState label={`Loading ${title.toLowerCase()}…`} /></>
  if (state.error) return <><PageHeader eyebrow="Admin workspace" title={title} description="Manage the Capacity Connect platform." /><ErrorState message={state.error} onRetry={load} /></>
  const table = (columns, empty) => rows.length ? <Table rows={rows} columns={columns} /> : <EmptyState title={empty} />
  const filters = <>{<form className="cc-admin-toolbar" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearchQuery(search.trim()) }}><label className="cc-field"><span>Search</span><input value={search} onChange={(event) => { const value = event.target.value; setSearch(value); setSearchQuery(value); setPage(1) }} placeholder="Search" /></label><Button type="submit" variant="utility">Search</Button></form>}{['users', 'enrollments'].includes(section) && state.loading ? <LoadingState label={`Refreshing ${title.toLowerCase()}…`} /> : null}</>
  const pagination = <Pagination page={data.page || 1} totalPages={data.totalPages || 1} onPageChange={setPage} />
  const render = {
    overview: () => { const d = data.data || {}; const groups = [d.userStatistics, d.trainerApprovalStatistics, d.courseStatistics, d.enrollmentStatistics]; return <><div className="cc-admin-stat-grid">{groups.flatMap((group) => Object.entries(group || {}).map(([key, value]) => <Card key={key}><p className="cc-type-caption">{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</p><p className="cc-admin-stat-value">{value}</p></Card>))}</div><div className="cc-admin-grid-two"><AdminRecent title="Recent users" rows={d.recentUsers} columns={[{ key: 'fullName', label: 'Name' }, { key: 'role', label: 'Role', render: (row) => <Status value={row.role} /> }]} /><AdminRecent title="Recent courses" rows={d.recentCourses} columns={[{ key: 'title', label: 'Course' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }]} /></div></> },
    users: () => <>{filters}{table([{ key: 'fullName', label: 'User' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role', render: (row) => <Status value={row.role} /> }, { key: 'accountStatus', label: 'Account', render: (row) => <Status value={row.accountStatus} /> }, { key: 'actions', label: 'Actions', render: (row) => <Button variant="utility" disabled={action.id === idOf(row)} onClick={() => runAction(idOf(row), () => updateAdminUserStatus(idOf(row), row.accountStatus === 'active' ? 'suspended' : 'active'))}>{row.accountStatus === 'active' ? 'Suspend' : 'Activate'}</Button> }], 'No users found.')}{pagination}</>,
    trainers: () => <>{table([{ key: 'fullName', label: 'Trainer' }, { key: 'email', label: 'Email' }, { key: 'emailStatus', label: 'Email', render: (row) => <Status value={row.emailStatus} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions"><Button variant="utility" onClick={() => runAction(idOf(row), () => updateTrainerApproval(idOf(row), { approvalStatus: 'approved' }))}>Approve</Button><Button variant="secondary" onClick={() => runAction(idOf(row), () => updateTrainerApproval(idOf(row), { approvalStatus: 'rejected', rejectionReason: 'Application did not meet current approval requirements.' }))}>Reject</Button></span> }], 'No pending trainer applications.')}{pagination}</>,
    courses: () => <>{filters}{state.loading ? <LoadingState label="Refreshing courses…" /> : null}{table([{ key: 'title', label: 'Course' }, { key: 'trainer', label: 'Trainer', render: (row) => nameOf(row.trainer) }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions"><Button variant="utility" onClick={() => getAdminCourse(idOf(row)).then((response) => setDetail(response.data?.data)).catch((error) => setAction({ id: '', error: getApiErrorMessage(error) }))}>Inspect</Button>{row.status === 'submitted' ? <Button variant="utility" onClick={() => runAction(idOf(row), () => updateCourseApproval(idOf(row), { approvalStatus: 'approved' }))}>Approve</Button> : null}{row.status === 'approved' ? <Button variant="utility" onClick={() => runAction(idOf(row), () => publishAdminCourse(idOf(row)))}>Publish</Button> : null}{row.status === 'published' ? <Button variant="utility" onClick={() => runAction(idOf(row), () => unpublishAdminCourse(idOf(row)))}>Unpublish</Button> : null}{row.status !== 'archived' ? <Button variant="secondary" onClick={() => runAction(idOf(row), () => archiveAdminCourse(idOf(row)))}>Archive</Button> : null}</span> }], 'No courses found.')}{detail ? <DetailPanel title={detail.course?.title || detail.title || 'Course details'} detail={detail} /> : null}{pagination}</>,
    enrollments: () => <>{filters}{table([{ key: 'course', label: 'Course', render: (row) => row.course?.title || '—' }, { key: 'trainee', label: 'Trainee', render: (row) => nameOf(row.trainee) }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions"><Button variant="utility" onClick={() => getAdminEnrollment(idOf(row)).then((response) => setDetail(response.data?.data)).catch((error) => setAction({ id: '', error: getApiErrorMessage(error) }))}>Inspect</Button>{row.status === 'pending' ? <><Button variant="utility" onClick={() => runAction(idOf(row), () => updateEnrollmentStatus(idOf(row), 'enrolled'))}>Approve</Button><Button variant="secondary" onClick={() => runAction(idOf(row), () => updateEnrollmentStatus(idOf(row), 'rejected'))}>Reject</Button></> : null}</span> }], 'No enrollment records found.')}{detail ? <DetailPanel title="Enrollment details" detail={detail} /> : null}{pagination}</>,
    requirements: () => <><RequirementForm form={requirementForm} setForm={setRequirementForm} disabled={action.id === 'new-requirement'} onSubmit={() => runAction('new-requirement', async () => { await createTrainingRequirement({ title: requirementForm.title.trim(), description: requirementForm.description.trim(), department: requirementForm.department.trim() || undefined, requiredSkills: [{ name: requirementForm.skillName.trim(), minimumProficiency: requirementForm.minimumProficiency, isMandatory: requirementForm.isMandatory }] }); setRequirementForm({ title: '', description: '', department: '', skillName: '', minimumProficiency: 'intermediate', isMandatory: false }) })} /><div className="cc-admin-toolbar"><label className="cc-field"><span>Requirement status</span><select value={requirementFilter} onChange={(event) => setRequirementFilter(event.target.value)}><option value="active">Active requirements</option><option value="closed">Closed requirements</option></select></label><span className="cc-type-caption">{data.count ?? requirementRows.length} total</span></div>{requirementRows.length ? <Table rows={requirementRows} columns={[{ key: 'title', label: 'Requirement' }, { key: 'department', label: 'Department' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions"><Button variant="utility" disabled={matchData?.loading && matchData.id === idOf(row)} onClick={() => viewMatches(idOf(row), row.status)}>View matches</Button>{row.status === 'draft' ? <Button variant="utility" disabled={action.id === idOf(row)} onClick={() => runAction(idOf(row), () => updateTrainingRequirement(idOf(row), { status: 'open' }))}>Open</Button> : null}{row.status !== 'closed' ? <Button variant="secondary" disabled={action.id === idOf(row)} onClick={() => runAction(idOf(row), () => closeTrainingRequirement(idOf(row)))}>Close</Button> : null}</span> }]} /> : <EmptyState title={requirementFilter === 'closed' ? 'No closed requirements found.' : 'No active training requirements found.'} />}{matchData ? <MatchPanel loading={matchData.loading} error={matchData.error} data={matchData.data} canManage={!['assigned', 'closed'].includes(matchData.status)} canSelect={matchData.status === 'open'} selectingId={action.id} onShortlist={async (trainerId) => { const requirementId = matchData.id; const shortlisted = await runAction(trainerId, () => updateTrainerMatchStatus(requirementId, trainerId, 'shortlisted')); if (shortlisted) { setMatchData((current) => updateMatchStatusInState(current, trainerId, 'shortlisted')); await refreshSavedMatchData(requirementId) } }} onSelect={async (trainerId) => { const selected = await runAction(trainerId, () => selectTrainer(matchData.id, trainerId)); if (selected) setMatchData(null) }} /> : null}</>,
    'master-data': () => <><div className="cc-admin-toolbar"><label className="cc-field"><span>Data type</span><select value={kind} onChange={(event) => setKind(event.target.value)}><option value="competencies">Competencies</option><option value="skills">Skills</option></select></label><label className="cc-field"><span>New name</span><input value={masterName} onChange={(event) => setMasterName(event.target.value)} /></label><Button disabled={!masterName.trim()} onClick={() => runAction('new', async () => { await createMasterItem(kind, { name: masterName.trim() }); setMasterName('') })}>Add</Button></div>{table([{ key: 'name', label: 'Name' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions"><Button variant="utility" onClick={() => runAction(idOf(row), () => updateMasterItem(kind, idOf(row), { status: row.status === 'active' ? 'inactive' : 'active' }))}>{row.status === 'active' ? 'Deactivate' : 'Activate'}</Button><Button variant="secondary" onClick={() => runAction(idOf(row), () => deleteMasterItem(kind, idOf(row)))}>Delete</Button></span> }], `No ${kind} found.`)}{pagination}</>,
    certificates: () => <>{table([{ key: 'course', label: 'Course', render: (row) => row.course?.title || '—' }, { key: 'trainee', label: 'Trainee', render: (row) => nameOf(row.trainee) }, { key: 'issuedAt', label: 'Issued', render: (row) => row.issuedAt ? new Date(row.issuedAt).toLocaleDateString() : '—' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => row.status === 'issued' ? <Button variant="secondary" onClick={() => runAction(idOf(row), () => revokeAdminCertificate(idOf(row), 'Revoked by an administrator.'))}>Revoke</Button> : '—' }], 'No certificates found.')}{pagination}</>,
    feedback: () => <>{table([{ key: 'course', label: 'Course', render: (row) => row.course?.title || '—' }, { key: 'trainee', label: 'Trainee', render: (row) => nameOf(row.trainee) }, { key: 'courseRating', label: 'Course rating' }, { key: 'trainerRating', label: 'Trainer rating' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'comment', label: 'Comment' }, { key: 'actions', label: 'Actions', render: (row) => <Button variant="utility" disabled={action.id === idOf(row)} onClick={() => runAction(idOf(row), () => updateAdminFeedbackStatus(idOf(row), row.status === 'hidden' ? 'visible' : 'hidden'))}>{row.status === 'hidden' ? 'Restore' : 'Hide'}</Button> }], 'No feedback found.')}{pagination}</>,
  }
  const viewMatches = async (requirementId, status) => {
    if (matchData?.loading) return
    setMatchData({ id: requirementId, status, loading: true, error: '', data: null })
    try {
      let response
      if (['assigned', 'closed'].includes(status)) {
        response = await getSavedTrainerMatches(requirementId)
      } else {
        await getTrainerMatches(requirementId)
        response = await getSavedTrainerMatches(requirementId)
      }
      setMatchData({ id: requirementId, status, loading: false, error: '', data: response.data?.data || response.data })
    } catch (error) {
      setMatchData({ id: requirementId, status, loading: false, error: getApiErrorMessage(error), data: null })
    }
  }
  return <><PageHeader eyebrow="Admin workspace" title={title} description="Manage the Capacity Connect platform." /><nav className="cc-admin-tabs" aria-label="Admin sections">{sections.map(([key, label]) => <Link key={key} className={key === section ? 'is-active' : ''} to={key === 'overview' ? '/admin' : `/admin/${key}`}>{label}</Link>)}</nav>{action.error ? <ErrorState message={action.error} /> : null}{action.success ? <p className="cc-type-body-sm cc-success-message" role="status">{action.success}</p> : null}<div className="cc-admin-content">{!['users', 'enrollments', 'courses'].includes(section) && state.loading ? <LoadingState label={`Refreshing ${title.toLowerCase()}…`} /> : null}{render[section]?.() || <EmptyState title="Admin section not found." />}</div></>
}

const RequirementForm = ({ form, setForm, onSubmit, disabled }) => <Card><h2 className="cc-type-heading-3">Create training requirement</h2><div className="cc-admin-form-grid"><label className="cc-field"><span>Title</span><input minLength="3" maxLength="150" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="cc-field"><span>Department</span><input maxLength="100" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /></label><label className="cc-field cc-admin-form-wide"><span>Description</span><textarea maxLength="2000" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label className="cc-field"><span>Required skill</span><input minLength="2" maxLength="80" value={form.skillName} onChange={(event) => setForm({ ...form, skillName: event.target.value })} /></label><label className="cc-field"><span>Minimum proficiency</span><select value={form.minimumProficiency} onChange={(event) => setForm({ ...form, minimumProficiency: event.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="expert">Expert</option></select></label><label className="cc-field"><span><input type="checkbox" checked={form.isMandatory} onChange={(event) => setForm({ ...form, isMandatory: event.target.checked })} /> Mandatory skill</span></label></div><Button disabled={disabled || form.title.trim().length < 3 || !form.description.trim() || form.skillName.trim().length < 2} onClick={onSubmit}>{disabled ? 'Creating…' : 'Create requirement'}</Button></Card>
const AdminRecent = ({ title, rows = [], columns }) => <Card><h2 className="cc-type-heading-3">{title}</h2>{rows.length ? <Table rows={rows} columns={columns} /> : <EmptyState title={`No ${title.toLowerCase()} yet.`} />}</Card>
const MatchPanel = ({ loading, error, data, canManage, canSelect, selectingId, onShortlist, onSelect }) => { const rows = data?.trainers || data?.matches || data?.results || (Array.isArray(data) ? data : []); return <Card><h2 className="cc-type-heading-3">Trainer matches</h2>{loading ? <LoadingState label="Loading trainer matches…" /> : error ? <ErrorState message={error} /> : rows.length ? <Table rows={rows} columns={[{ key: 'trainer', label: 'Trainer', render: (row) => nameOf(row.trainer || row.user || row) }, { key: 'matchScore', label: 'Score', render: (row) => row.matchScore ?? row.totalScore ?? '—' }, { key: 'matchCategory', label: 'Category', render: (row) => row.matchCategory || row.category || '—' }, { key: 'actions', label: 'Actions', render: (row) => { const trainerId = matchTrainerId(row); if (!canManage || !row.isEligible) return '—'; if (row.status === 'shortlisted' && canSelect) return <Button variant="utility" disabled={Boolean(selectingId)} onClick={() => onSelect(trainerId)}>{selectingId ? 'Selecting…' : 'Select'}</Button>; if (row.status === 'matched') return <Button variant="utility" disabled={Boolean(selectingId)} onClick={() => onShortlist(trainerId)}>{selectingId ? 'Shortlisting…' : 'Shortlist'}</Button>; return '—' } }]} /> : <EmptyState title="No trainer matches found." />}</Card> }
const DetailPanel = ({ title, detail }) => <Card><h2 className="cc-type-heading-3">{title}</h2><p className="cc-type-body-sm">{detail.description || detail.enrollment?.course?.description || 'Detailed record loaded from the admin API.'}</p><div className="cc-admin-detail-grid"><span>Status</span><Status value={detail.status || detail.enrollment?.status} /><span>Modules</span><span>{detail.summary?.moduleCount ?? '—'}</span><span>Topics</span><span>{detail.summary?.topicCount ?? '—'}</span><span>Progress records</span><span>{detail.summary?.progressRecordCount ?? detail.progress ? 'Available' : '—'}</span></div></Card>

export default AdminDashboardPage
