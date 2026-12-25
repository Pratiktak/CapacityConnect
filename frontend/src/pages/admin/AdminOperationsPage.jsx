import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  archiveAchievement, archiveAnnouncement, createAchievement, createAnnouncement,
  getAdminAchievements, getAdminAnnouncements, getAdminReport, getAdminUsers,
  getCleanupTasks, getTraineePerformance, publishAnnouncement, retryCleanupTask,
  updateAchievement, updateAnnouncement,
} from '../../api/admin.js'
import { getApiErrorMessage } from '../../api/client.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import Table from '../../components/ui/Table.jsx'

const toneFor = (value) => ({ published: 'success', active: 'success', succeeded: 'success', completed: 'success', draft: 'warning', pending: 'warning', failed: 'danger', archived: 'muted', inactive: 'muted' }[String(value).toLowerCase()] || 'default')
const Status = ({ value }) => <Badge tone={toneFor(value)}>{value || '—'}</Badge>
const idOf = (value) => value?._id || value?.id || value

const AdminOperationsPage = ({ operation }) => {
  const navigate = useNavigate()
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [action, setAction] = useState({ id: '', error: '' })
  const [page, setPage] = useState(1)
  const [reportType, setReportType] = useState('courses')
  const [reportFilters, setReportFilters] = useState({ startDate: '', endDate: '', status: '', trainee: '' })
  const [trainees, setTrainees] = useState([])
  const [announcementForm, setAnnouncementForm] = useState({ title: '', message: '', targetAudience: 'all', expiresAt: '' })
  const [editingAnnouncement, setEditingAnnouncement] = useState('')
  const [achievementForm, setAchievementForm] = useState({ title: '', description: '', imageUrl: '' })
  const [editingAchievement, setEditingAchievement] = useState('')

  const load = useCallback(async () => {
    setState((old) => ({ ...old, loading: true, error: '' }))
    try {
      let response
      if (operation === 'reports') {
        if (reportType === 'performance' && !reportFilters.trainee) throw new Error('Select a trainee to load performance.')
        response = reportType === 'performance' ? await getTraineePerformance(reportFilters.trainee, { page, limit: 20, startDate: reportFilters.startDate || undefined, endDate: reportFilters.endDate || undefined }) : await getAdminReport(reportType, { page, limit: 20, startDate: reportFilters.startDate || undefined, endDate: reportFilters.endDate || undefined, status: reportFilters.status || undefined, trainee: reportFilters.trainee || undefined })
      }
      if (operation === 'announcements') response = await getAdminAnnouncements({ page, limit: 20 })
      if (operation === 'cleanup') response = await getCleanupTasks({ page, limit: 20 })
      if (operation === 'achievements') response = await getAdminAchievements({ page, limit: 20 })
      setState({ loading: false, error: '', data: response?.data })
    } catch (error) { setState({ loading: false, error: getApiErrorMessage(error), data: null }) }
  }, [operation, page, reportFilters, reportType])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1); setEditingAnnouncement(''); setEditingAchievement('') }, [operation, reportType])
  useEffect(() => { setAction({ id: '', error: '' }) }, [operation])
  useEffect(() => {
    if (!action.error) return undefined
    const timeout = window.setTimeout(() => setAction((current) => ({ ...current, error: '' })), 5000)
    return () => window.clearTimeout(timeout)
  }, [action.error])
  useEffect(() => {
    if (operation !== 'reports') return
    getAdminUsers({ role: 'trainee', limit: 100 }).then((response) => setTrainees(response.data?.data || [])).catch(() => setTrainees([]))
  }, [operation])

  const runAction = async (id, fn) => {
    setAction({ id, error: '' })
    try { await fn(); await load() } catch (error) { setAction({ id: '', error: getApiErrorMessage(error) }) } finally { setAction((old) => ({ ...old, id: '' })) }
  }
  const payloadDate = (value) => value ? new Date(value).toISOString() : undefined
  const data = state.data?.data || state.data || {}
  if (state.loading) return <><PageHeader eyebrow="Admin operations" title={titleFor(operation)} description="Operational tools and analytics." /><LoadingState label="Loading operations…" /></>
  if (state.error) return <><PageHeader eyebrow="Admin operations" title={titleFor(operation)} description="Operational tools and analytics." /><ErrorState message={state.error} onRetry={load} /></>
  return <><PageHeader eyebrow="Admin operations" title={titleFor(operation)} description="Operational tools and analytics." /><OperationsNav active={operation} onSelect={(key) => navigate(`/admin/${key}`)} />{action.error ? <ErrorState message={action.error} /> : null}{operation === 'reports' ? <Reports data={data} type={reportType} setType={(value) => { setReportType(value); setPage(1) }} filters={reportFilters} setFilters={setReportFilters} trainees={trainees} onRefresh={load} /> : null}{operation === 'announcements' ? <Announcements data={data} form={announcementForm} setForm={setAnnouncementForm} editingId={editingAnnouncement} setEditingId={setEditingAnnouncement} onSave={() => runAction(editingAnnouncement || 'new-announcement', async () => { const payload = { ...announcementForm, expiresAt: payloadDate(announcementForm.expiresAt) }; if (editingAnnouncement) await updateAnnouncement(editingAnnouncement, payload); else await createAnnouncement(payload); setAnnouncementForm({ title: '', message: '', targetAudience: 'all', expiresAt: '' }); setEditingAnnouncement('') })} onAction={runAction} /> : null}{operation === 'cleanup' ? <Cleanup data={data} onRetry={(id) => runAction(id, () => retryCleanupTask(id))} /> : null}{operation === 'achievements' ? <Achievements data={data} form={achievementForm} setForm={setAchievementForm} editingId={editingAchievement} setEditingId={setEditingAchievement} onSave={() => runAction(editingAchievement || 'new-achievement', async () => { if (editingAchievement) await updateAchievement(editingAchievement, achievementForm); else await createAchievement(achievementForm); setAchievementForm({ title: '', description: '', imageUrl: '' }); setEditingAchievement('') })} onAction={runAction} /> : null}</>
}

const titleFor = (operation) => ({ reports: 'Reports and analytics', announcements: 'Announcements', cleanup: 'Credential cleanup', achievements: 'Achievements' }[operation] || 'Operations')
const OperationsNav = ({ active, onSelect }) => <nav className="cc-admin-tabs" aria-label="Admin operations"><button className={active === 'reports' ? 'is-active' : ''} onClick={() => onSelect('reports')}>Reports</button><button className={active === 'announcements' ? 'is-active' : ''} onClick={() => onSelect('announcements')}>Announcements</button><button className={active === 'cleanup' ? 'is-active' : ''} onClick={() => onSelect('cleanup')}>Credential cleanup</button><button className={active === 'achievements' ? 'is-active' : ''} onClick={() => onSelect('achievements')}>Achievements</button></nav>
const Reports = ({ data, type, setType, filters, setFilters, trainees }) => { const metricEntries = Object.entries(data).filter(([, value]) => typeof value === 'number'); const rows = data.byStatus || data.byAssessment || data.courseSummaries || data.traineeSummaries || data.enrollments || []; return <><Card><div className="cc-admin-toolbar"><label className="cc-field"><span>Report</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="courses">Courses</option><option value="enrollments">Enrollments</option><option value="assessments">Assessments</option><option value="completion">Completion</option><option value="performance">Trainee performance</option></select></label><label className="cc-field"><span>Start date</span><input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} /></label><label className="cc-field"><span>End date</span><input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} /></label>{type === 'completion' || type === 'performance' ? <label className="cc-field"><span>Trainee</span><select value={filters.trainee} onChange={(event) => setFilters({ ...filters, trainee: event.target.value })}><option value="">{type === 'performance' ? 'Select trainee' : 'All trainees'}</option>{trainees.map((trainee) => <option key={idOf(trainee)} value={idOf(trainee)}>{trainee.fullName}</option>)}</select></label> : null}<Button variant="utility" onClick={() => setFilters({ ...filters })}>Apply</Button></div></Card><div className="cc-admin-stat-grid">{metricEntries.map(([key, value]) => <Card key={key}><p className="cc-type-caption">{key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</p><p className="cc-admin-stat-value">{typeof value === 'number' ? Number(value.toFixed(2)) : value}</p></Card>)}</div>{rows.length ? <Table rows={rows} columns={Object.keys(rows[0]).filter((key) => key !== '_id').slice(0, 6).map((key) => ({ key, label: key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`) }))} /> : <EmptyState title="No report rows returned." />}</> }
const Announcements = ({ data, form, setForm, editingId, setEditingId, onSave, onAction }) => { const rows = Array.isArray(data) ? data : []; return <><Card><h2 className="cc-type-heading-3">{editingId ? 'Edit draft announcement' : 'Create announcement'}</h2><div className="cc-admin-form-grid"><label className="cc-field"><span>Title</span><input maxLength="200" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="cc-field"><span>Audience</span><select value={form.targetAudience} onChange={(event) => setForm({ ...form, targetAudience: event.target.value })}><option value="all">Everyone</option><option value="trainer">Trainers</option><option value="trainee">Trainees</option></select></label><label className="cc-field"><span>Expires at</span><input type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></label><label className="cc-field cc-admin-form-wide"><span>Message</span><textarea maxLength="5000" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} /></label></div><Button disabled={!form.title.trim() || !form.message.trim()} onClick={onSave}>{editingId ? 'Save changes' : 'Save draft'}</Button>{editingId ? <Button variant="secondary" onClick={() => { setEditingId(''); setForm({ title: '', message: '', targetAudience: 'all', expiresAt: '' }) }}>Cancel</Button> : null}</Card><OperationTable rows={rows} empty="No announcements found." columns={[{ key: 'title', label: 'Title' }, { key: 'targetAudience', label: 'Audience' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'publishedAt', label: 'Published', render: (row) => row.publishedAt ? new Date(row.publishedAt).toLocaleString() : '—' }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions">{row.status === 'draft' ? <><Button variant="utility" onClick={() => { setEditingId(idOf(row)); setForm({ title: row.title || '', message: row.message || '', targetAudience: row.targetAudience || 'all', expiresAt: row.expiresAt ? row.expiresAt.slice(0, 16) : '' }) }}>Edit</Button><Button variant="utility" onClick={() => onAction(idOf(row), () => publishAnnouncement(idOf(row)))}>Publish</Button></> : null}{row.status === 'published' ? <Button variant="secondary" onClick={() => { if (window.confirm('Archive this announcement?')) onAction(idOf(row), () => archiveAnnouncement(idOf(row))) }}>Archive</Button> : null}</span> }]} /></> }
const Cleanup = ({ data, onRetry }) => <OperationTable rows={Array.isArray(data) ? data : []} empty="No cleanup tasks found." columns={[{ key: 'publicId', label: 'Resource reference' }, { key: 'resourceType', label: 'Type' }, { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'attemptCount', label: 'Attempts' }, { key: 'nextRetryAt', label: 'Next retry', render: (row) => row.nextRetryAt ? new Date(row.nextRetryAt).toLocaleString() : '—' }, { key: 'actions', label: 'Actions', render: (row) => row.status === 'failed' ? <Button variant="utility" onClick={() => onRetry(idOf(row))}>Retry</Button> : '—' }]} />
const Achievements = ({ data, form, setForm, editingId, setEditingId, onSave, onAction }) => { const rows = Array.isArray(data) ? data : []; return <><Card><h2 className="cc-type-heading-3">{editingId ? 'Edit achievement' : 'Create achievement'}</h2><div className="cc-admin-form-grid"><label className="cc-field"><span>Title</span><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="cc-field"><span>Image URL</span><input type="url" value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} /></label><label className="cc-field cc-admin-form-wide"><span>Description</span><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label></div><Button disabled={!form.title.trim() || !form.description.trim()} onClick={onSave}>{editingId ? 'Save changes' : 'Create achievement'}</Button>{editingId ? <Button variant="secondary" onClick={() => { setEditingId(''); setForm({ title: '', description: '', imageUrl: '' }) }}>Cancel</Button> : null}</Card><OperationTable rows={rows} empty="No achievements found." columns={[{ key: 'title', label: 'Title' }, { key: 'description', label: 'Description' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions"><Button variant="utility" onClick={() => { setEditingId(idOf(row)); setForm({ title: row.title || '', description: row.description || '', imageUrl: row.imageUrl || '' }) }}>Edit</Button>{row.status !== 'archived' ? <Button variant="secondary" onClick={() => { if (window.confirm('Archive this achievement?')) onAction(idOf(row), () => archiveAchievement(idOf(row))) }}>Archive</Button> : null}</span> }]} /></> }
const OperationTable = ({ rows, columns, empty }) => rows.length ? <Table rows={rows} columns={columns} /> : <EmptyState title={empty} />

export default AdminOperationsPage
