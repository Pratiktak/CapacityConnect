import { useEffect, useState } from 'react'
import Badge from '../../ui/Badge.jsx'
import Button from '../../ui/Button.jsx'
import Card from '../../ui/Card.jsx'
import ErrorState from '../../ui/ErrorState.jsx'
import EmptyState from '../../ui/EmptyState.jsx'
import LoadingState from '../../ui/LoadingState.jsx'
import Table from '../../ui/Table.jsx'
import AdminSelectField from '../AdminSelectField.jsx'
import { CalendarDays } from 'lucide-react'
import { archiveAchievement, archiveAnnouncement, publishAnnouncement, updateAchievement } from '../../../api/admin.js'

const idOf = (value) => value?._id || value?.id || value
const toneFor = (value) => ({ published: 'success', active: 'success', succeeded: 'success', completed: 'success', draft: 'warning', pending: 'warning', failed: 'danger', archived: 'muted', inactive: 'muted' }[String(value).toLowerCase()] || 'default')
const Status = ({ value }) => <Badge tone={toneFor(value)}>{value || '—'}</Badge>

const reportLabels = {
  courses: 'Courses',
  enrollments: 'Enrollments',
  assessments: 'Assessments',
  completion: 'Completion',
  performance: 'Trainee performance',
}

const breakdownLabels = {
  courses: 'Courses by status',
  enrollments: 'Enrollments by status',
  assessments: 'Assessments by activity',
  completion: 'Completion by status',
  performance: 'Enrollments by status',
}

const formatReportNumber = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })
const formatReportDate = (value) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(`${value}T00:00:00`)) : ''
const statusLabel = (value) => String(value || 'Unknown').replace(/[-_]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

const getReportMetrics = (type, data) => ({
  courses: [['Total courses', data.totalCourses]],
  enrollments: [['Distinct trainees', data.distinctTrainees], ['Total courses', data.courseSummaryCount]],
  assessments: [['Total attempts', data.totalAttempts], ['Participating trainees', data.participatingTrainees], ['Submitted attempts', data.submittedAttempts], ['Passed attempts', data.passedAttempts], ['Failed attempts', data.failedAttempts], ['Average score', data.averageScore], ['Pass rate', data.passRate]],
  completion: [['Total enrollments', data.totalEnrollments], ['Completed enrollments', data.completedEnrollments], ['In-progress enrollments', data.inProgressEnrollments], ['Completion rate', data.completionRate], ['Average completion', data.averageCompletionPercentage]],
  performance: [['Total enrollments', data.enrollmentCount], ['Assessment results', data.assessmentResults?.length], ['Certificates', data.certificates?.length]],
}[type] || []).filter(([, value]) => typeof value === 'number')

const getReportBreakdown = (type, data) => {
  if (type === 'courses') return (data.byStatus || []).map((row) => ({ label: row.status, count: row.count }))
  if (type === 'enrollments') return (data.byStatus || []).map((row) => ({ label: row.status, count: row.enrollmentCount }))
  if (type === 'assessments') return (data.byAssessment || []).map((row) => ({ label: row.title, count: row.totalAttempts }))
  if (type === 'completion') return [
    { label: 'Completed', count: data.completedEnrollments },
    { label: 'In progress', count: data.inProgressEnrollments },
  ]
  if (type === 'performance') {
    const counts = (data.enrollments || []).reduce((result, row) => {
      const key = row.status || 'unknown'
      result[key] = (result[key] || 0) + 1
      return result
    }, {})
    return Object.entries(counts).map(([label, count]) => ({ label, count }))
  }
  return []
}

export const Reports = ({ data = {}, type, setType, filters, setFilters, trainees, appliedFilters, loading, error, onApply, onResetDates }) => {
  const reportTitle = reportLabels[type] || 'Report'
  const selectedTrainee = type === 'performance'
    ? trainees.find((trainee) => idOf(trainee) === appliedFilters.trainee)
    : null
  const traineeName = selectedTrainee?.fullName || selectedTrainee?.name || selectedTrainee?.email || 'Selected trainee'
  const invalidRange = Boolean(filters.startDate && filters.endDate && filters.endDate < filters.startDate)
  const metrics = getReportMetrics(type, data)
  const breakdown = getReportBreakdown(type, data)
  const total = breakdown.reduce((sum, row) => sum + Number(row.count || 0), 0)
  const hasData = breakdown.some((row) => Number(row.count || 0) !== 0) || metrics.some(([, value]) => Number(value) !== 0)
  const range = appliedFilters.startDate || appliedFilters.endDate
    ? [appliedFilters.startDate ? formatReportDate(appliedFilters.startDate) : 'Beginning', appliedFilters.endDate ? formatReportDate(appliedFilters.endDate) : 'Present'].join(' – ')
    : 'All time'

  const updateFilter = (key, value) => setFilters({ ...filters, [key]: value })

  return <div className="cc-admin-reports">
    <Card className="cc-admin-report-filters">
      <div className="cc-admin-report-filter-grid">
        <AdminSelectField id="admin-report-type" label="Report" value={type} onChange={(event) => setType(event.target.value)} options={Object.entries(reportLabels).map(([value, label]) => ({ value, label }))} />
        <label className="cc-admin-select-field" htmlFor="admin-report-start-date">
          <span className="cc-type-body-sm cc-auth-label">Start date</span>
          <span className="cc-admin-report-date-wrap"><input id="admin-report-start-date" className="cc-text-input cc-auth-input" type="date" value={filters.startDate} onChange={(event) => updateFilter('startDate', event.target.value)} /><CalendarDays className="cc-admin-report-date-icon" size={16} strokeWidth={1.8} aria-hidden="true" /></span>
        </label>
        <label className="cc-admin-select-field" htmlFor="admin-report-end-date">
          <span className="cc-type-body-sm cc-auth-label">End date</span>
          <span className="cc-admin-report-date-wrap"><input id="admin-report-end-date" className="cc-text-input cc-auth-input" type="date" value={filters.endDate} onChange={(event) => updateFilter('endDate', event.target.value)} /><CalendarDays className="cc-admin-report-date-icon" size={16} strokeWidth={1.8} aria-hidden="true" /></span>
        </label>
        {type === 'performance' ? <AdminSelectField id="admin-report-trainee" label="Trainee" value={filters.trainee} onChange={(event) => updateFilter('trainee', event.target.value)} options={[{ value: '', label: 'Select trainee' }, ...trainees.map((trainee) => ({ value: idOf(trainee), label: trainee.fullName }))]} /> : null}
      </div>
      {invalidRange ? <p className="cc-form-feedback-error" role="alert">End date must be on or after the start date.</p> : null}
      <div className="cc-admin-report-filter-actions">
        <Button variant="utility" onClick={onResetDates}>Reset</Button>
        <Button disabled={invalidRange} onClick={() => onApply({ ...filters })}>Apply</Button>
      </div>
    </Card>

    <div className="cc-admin-report-results cc-page-reveal" aria-busy={loading}>
      {loading ? <LoadingState label="Loading report…" /> : error ? <ErrorState message={error} /> : <>
        <div className="cc-admin-report-range"><strong>{reportTitle}{type === 'performance' ? ` · ${traineeName}` : ''} · {range}</strong></div>
        {!hasData ? <EmptyState title="No data for this range" /> : <>
        <div className="cc-admin-stat-grid">{metrics.map(([label, value]) => <Card className="cc-admin-report-stat" key={label}><p className="cc-type-caption">{label}</p><p className="cc-admin-stat-value" data-motion-count={value}>{formatReportNumber(value)}{label.toLowerCase().includes('rate') || label.toLowerCase().includes('score') || label.toLowerCase().includes('completion') && label !== 'Completed enrollments' && label !== 'Total enrollments' ? '%' : ''}</p></Card>)}</div>
        <Card className="cc-admin-report-breakdown"><h2 className="cc-type-heading-3">{breakdownLabels[type] || 'Report breakdown'}</h2>{breakdown.length ? <div className="cc-admin-report-table"><div className="cc-admin-report-table-row cc-admin-report-table-header"><span>Status</span><span>Count</span><span>Share</span></div>{breakdown.map((row) => { const share = total ? (Number(row.count || 0) / total) * 100 : 0; return <div className="cc-admin-report-table-row" key={row.label}><span>{statusLabel(row.label)}</span><strong>{formatReportNumber(row.count)}</strong><span className="cc-admin-report-share"><span>{share.toFixed(1)}%</span><span className="cc-admin-report-share-track"><span data-motion-progress={share} style={{ width: `${share}%` }} /></span></span></div> })}</div> : <EmptyState title="No data for this range" />}</Card>
        </>}
      </>}
    </div>
  </div>
}
const OperationReloadState = ({ loading, error, onRetry }) => <>
  {error ? <ErrorState message={error} onRetry={onRetry} /> : null}
  {loading ? <LoadingState label="Refreshing…" /> : null}
</>

export const Announcements = ({ data, form, setForm, editingId, setEditingId, onSave, onAction, loading, error, onRetry }) => {
  const rows = Array.isArray(data) ? data : []
  const resetForm = () => { setEditingId(''); setForm({ title: '', message: '', targetAudience: 'all', expiresAt: '' }) }
  return <div className="cc-admin-announcements">
    <Card className="cc-admin-announcement-form-card">
      <h2 className="cc-type-heading-3">{editingId ? 'Edit draft announcement' : 'Create announcement'}</h2>
      <div className="cc-admin-announcement-form">
        <label className="cc-auth-field cc-admin-announcement-field cc-admin-announcement-wide">
          <span className="cc-type-body-sm cc-auth-label">Title</span>
          <input className="cc-text-input cc-auth-input" maxLength="200" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </label>
        <AdminSelectField
          id="admin-announcement-audience"
          label="Audience"
          value={form.targetAudience}
          onChange={(event) => setForm({ ...form, targetAudience: event.target.value })}
          options={[{ value: 'all', label: 'Everyone' }, { value: 'trainer', label: 'Trainers' }, { value: 'trainee', label: 'Trainees' }]}
          className="cc-admin-announcement-field"
        />
        <label className="cc-admin-select-field cc-admin-announcement-field" htmlFor="admin-announcement-expires-at">
          <span className="cc-type-body-sm cc-auth-label">Expires at (optional)</span>
          <span className="cc-admin-report-date-wrap">
            <input id="admin-announcement-expires-at" className="cc-text-input cc-auth-input" type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} />
            <CalendarDays className="cc-admin-report-date-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
          </span>
        </label>
        <label className="cc-auth-field cc-admin-announcement-field cc-admin-announcement-wide">
          <span className="cc-type-body-sm cc-auth-label">Message</span>
          <textarea className="cc-text-input cc-auth-input" rows="5" maxLength="5000" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} />
        </label>
      </div>
      <div className="cc-admin-announcement-actions">
        <Button disabled={!form.title.trim() || !form.message.trim()} onClick={onSave}>{editingId ? 'Save changes' : 'Save draft'}</Button>
        {editingId ? <Button variant="secondary" onClick={resetForm}>Cancel</Button> : null}
      </div>
    </Card>
    <section className="cc-admin-announcements-list">
      <h2 className="cc-type-heading-3">All announcements</h2>
      <OperationTable rows={rows} empty="No announcements found." columns={[{ key: 'title', label: 'Title' }, { key: 'targetAudience', label: 'Audience' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'publishedAt', label: 'Published', render: (row) => row.publishedAt ? new Date(row.publishedAt).toLocaleString() : '—' }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions">{row.status === 'draft' ? <><Button variant="utility" onClick={() => { setEditingId(idOf(row)); setForm({ title: row.title || '', message: row.message || '', targetAudience: row.targetAudience || 'all', expiresAt: row.expiresAt ? row.expiresAt.slice(0, 16) : '' }) }}>Edit</Button><Button variant="utility" onClick={() => onAction(idOf(row), () => publishAnnouncement(idOf(row)))}>Publish</Button></> : null}{row.status === 'published' ? <Button variant="secondary" onClick={() => { if (window.confirm('Archive this announcement?')) onAction(idOf(row), () => archiveAnnouncement(idOf(row))) }}>Archive</Button> : null}</span> }]} />
      <OperationReloadState loading={loading} error={error} onRetry={onRetry} />
    </section>
  </div>
}

export const Cleanup = ({ data, onRetry, loading, error, onReload }) => <>
  <OperationTable rows={Array.isArray(data) ? data : []} empty="No cleanup tasks found." columns={[{ key: 'publicId', label: 'Resource reference' }, { key: 'resourceType', label: 'Type' }, { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'attemptCount', label: 'Attempts' }, { key: 'nextRetryAt', label: 'Next retry', render: (row) => row.nextRetryAt ? new Date(row.nextRetryAt).toLocaleString() : '—' }, { key: 'actions', label: 'Actions', render: (row) => row.status === 'failed' ? <Button variant="utility" onClick={() => onRetry(idOf(row))}>Retry</Button> : '—' }]} />
  <OperationReloadState loading={loading} error={error} onRetry={onReload} />
</>

export const Achievements = ({ data, form, setForm, editingId, setEditingId, onSave, onAction, loading, error, onRetry, actionId, saving, onRemoveImage }) => {
  const [imageState, setImageState] = useState('idle')
  const [filePreviewUrl, setFilePreviewUrl] = useState('')
  const rows = Array.isArray(data) ? data : []
  const resetForm = () => { setEditingId(''); setForm({ title: '', description: '', imageUrl: '', imageMode: 'url', imageFile: null }) }
  const imageMode = form.imageMode || 'url'
  const isSaving = Boolean(saving)
  const isRemoving = Boolean(editingId && actionId === editingId && !isSaving)
  const previewSource = filePreviewUrl || form.imageUrl

  useEffect(() => {
    if (!form.imageFile) {
      setFilePreviewUrl('')
      return undefined
    }
    const objectUrl = URL.createObjectURL(form.imageFile)
    setFilePreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [form.imageFile])

  useEffect(() => {
    setImageState(previewSource ? 'loading' : 'idle')
  }, [previewSource])

  const setImageMode = (nextMode) => setForm({ ...form, imageMode: nextMode, imageFile: nextMode === 'url' ? null : form.imageFile })
  const setImageFile = (event) => {
    const file = event.target.files?.[0] || null
    setForm({ ...form, imageMode: 'upload', imageFile: file })
  }
  const changeStatus = (row) => {
    const nextStatus = row.status === 'draft' ? 'published' : 'draft'
    const actionLabel = nextStatus === 'published' ? 'publish' : 'unpublish'
    if (window.confirm(`Are you sure you want to ${actionLabel} this achievement?`)) {
      onAction(idOf(row), () => updateAchievement(idOf(row), { status: nextStatus }))
    }
  }

  return <div className="cc-admin-announcements">
    <Card className="cc-admin-announcement-form-card">
      <h2 className="cc-type-heading-3">{editingId ? 'Edit achievement' : 'Create achievement'}</h2>
      <div className="cc-admin-announcement-form cc-admin-achievement-form">
        <label className="cc-auth-field cc-admin-announcement-field cc-admin-announcement-wide">
          <span className="cc-type-body-sm cc-auth-label">Title</span>
          <input className="cc-text-input cc-auth-input" type="text" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </label>
        <div className="cc-auth-field cc-admin-announcement-field cc-admin-announcement-wide cc-admin-achievement-image-section">
          <div className="cc-admin-achievement-preview" aria-live="polite">
            {!previewSource ? <span>No image selected</span> : imageState === 'error' ? <span role="status">Image couldn't be loaded</span> : <img src={previewSource} alt="Achievement preview" onLoad={() => setImageState('loaded')} onError={() => setImageState('error')} />}
          </div>
          <div className="cc-admin-achievement-image-controls">
            <span className="cc-type-body-sm cc-auth-label">Image</span>
            <div className="cc-admin-achievement-image-modes" role="group" aria-label="Achievement image source">
              <Button variant={imageMode === 'upload' ? 'secondary' : 'utility'} onClick={() => setImageMode('upload')}>Upload image</Button>
              <Button variant={imageMode === 'url' ? 'secondary' : 'utility'} onClick={() => setImageMode('url')}>Use image URL</Button>
            </div>
            {imageMode === 'upload' ? <label className="cc-auth-field cc-admin-achievement-file-field">
              <span className="cc-type-body-sm cc-auth-label">Image file</span>
              <input className="cc-text-input cc-auth-input" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" onChange={setImageFile} />
            </label> : <label className="cc-auth-field cc-admin-achievement-file-field">
              <span className="cc-type-body-sm cc-auth-label">Image URL</span>
              <input className="cc-text-input cc-auth-input" type="url" value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value, imageFile: null })} />
            </label>}
            {previewSource ? <Button variant="utility" disabled={isSaving || isRemoving} onClick={onRemoveImage}>Remove image</Button> : null}
          </div>
        </div>
        <label className="cc-auth-field cc-admin-announcement-field cc-admin-announcement-wide">
          <span className="cc-type-body-sm cc-auth-label">Description</span>
          <textarea className="cc-text-input cc-auth-input" rows="5" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </label>
      </div>
      <div className="cc-admin-announcement-actions cc-admin-achievement-actions">
        {editingId ? <Button variant="secondary" disabled={isSaving} onClick={resetForm}>Cancel</Button> : null}
        <Button disabled={isSaving || !form.title.trim() || !form.description.trim()} onClick={onSave}>{isSaving ? 'Saving...' : editingId ? 'Save changes' : 'Create achievement'}</Button>
      </div>
    </Card>
    <section className="cc-admin-announcements-list">
      <h2 className="cc-type-heading-3">All achievements</h2>
      <OperationTable rows={rows} empty="No achievements found." columns={[{ key: 'title', label: 'Title' }, { key: 'description', label: 'Description' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }, { key: 'actions', label: 'Actions', render: (row) => <span className="cc-admin-inline-actions">{row.status === 'draft' ? <Button variant="utility" onClick={() => changeStatus(row)}>Publish</Button> : null}{row.status === 'published' ? <Button variant="utility" onClick={() => changeStatus(row)}>Unpublish</Button> : null}<Button variant="utility" onClick={() => { setEditingId(idOf(row)); setForm({ title: row.title || '', description: row.description || '', imageUrl: row.imageUrl || '', imageMode: 'url', imageFile: null }) }}>Edit</Button>{row.status !== 'archived' ? <Button variant="secondary" onClick={() => { if (window.confirm('Archive this achievement?')) onAction(idOf(row), () => archiveAchievement(idOf(row))) }}>Archive</Button> : null}</span> }]} />
      <OperationReloadState loading={loading} error={error} onRetry={onRetry} />
    </section>
  </div>
}

const OperationTable = ({ rows, columns, empty }) => rows.length ? <Table rows={rows} columns={columns} /> : <EmptyState title={empty} />
