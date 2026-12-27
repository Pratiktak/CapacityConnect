import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, ChevronRight, CircleCheck, ClipboardCheck, UserCheck, Users } from 'lucide-react'
import Badge from '../../ui/Badge.jsx'
import Button from '../../ui/Button.jsx'
import Card from '../../ui/Card.jsx'
import EmptyState from '../../ui/EmptyState.jsx'
import ErrorState from '../../ui/ErrorState.jsx'
import LoadingState from '../../ui/LoadingState.jsx'
import Table from '../../ui/Table.jsx'

const idOf = (value) => value?._id || value?.id || value
const nameOf = (value) => value?.fullName || value?.name || '—'
const matchTrainerId = (row) => idOf(row.trainer || row.user || row.trainerId || row)
const toneFor = (value) => ({
  active: 'success', approved: 'success', published: 'success', completed: 'success', issued: 'success', verified: 'success',
  pending: 'warning', submitted: 'warning', enrolled: 'info', rejected: 'danger', suspended: 'danger', unverified: 'warning',
  archived: 'muted', revoked: 'danger',
}[String(value).toLowerCase()] || 'default')
const formatDate = (value) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'
const formatAdminCount = (value) => Number(value ?? 0).toLocaleString()

const Status = ({ value, emptyLabel = '—' }) => <Badge tone={toneFor(value)}>{value || emptyLabel}</Badge>

const detailText = (value) => value === null || value === undefined || value === '' ? 'null' : value
const detailNumber = (value) => value === null || value === undefined || value === '' ? 0 : value
const detailDate = (value) => value ? formatDate(value) : 'null'

const DetailRows = ({ children }) => <div className="cc-admin-detail-table">{children}</div>

const DetailRow = ({ label, children, className = '' }) => (
  <div className={`cc-admin-detail-table-row ${className}`.trim()}>
    <span className="cc-admin-detail-table-label">{label}</span>
    <div className="cc-admin-detail-table-value">{children}</div>
  </div>
)

export const RequirementForm = ({ form, setForm, onSubmit, disabled }) => (
  <Card className="cc-page-reveal">
    <h2 className="cc-type-heading-3">Create training requirement</h2>
    <div className="cc-admin-form-grid">
      <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Title</span><input className="cc-text-input cc-auth-input" minLength="3" maxLength="150" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
      <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Department</span><input className="cc-text-input cc-auth-input" maxLength="100" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /></label>
      <label className="cc-auth-field cc-admin-form-wide"><span className="cc-type-body-sm cc-auth-label">Description</span><textarea className="cc-text-input cc-profile-textarea" maxLength="2000" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Required skill</span><input className="cc-text-input cc-auth-input" minLength="2" maxLength="80" value={form.skillName} onChange={(event) => setForm({ ...form, skillName: event.target.value })} /></label>
      <label className="cc-auth-field"><span className="cc-type-body-sm cc-auth-label">Minimum proficiency</span><select className="cc-text-input cc-auth-input" value={form.minimumProficiency} onChange={(event) => setForm({ ...form, minimumProficiency: event.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="expert">Expert</option></select></label>
      <label className="cc-admin-checkbox"><input type="checkbox" checked={form.isMandatory} onChange={(event) => setForm({ ...form, isMandatory: event.target.checked })} /><span>Mandatory skill</span></label>
    </div>
    <Button disabled={disabled || form.title.trim().length < 3 || !form.description.trim() || form.skillName.trim().length < 2} onClick={onSubmit}>{disabled ? 'Creating…' : 'Create requirement'}</Button>
  </Card>
)

export const AdminRecent = ({ title, rows = [], columns }) => (
  <Card className="cc-page-reveal">
    <h2 className="cc-type-heading-3">{title}</h2>
    {rows.length ? <div className="cc-admin-recent-table">
      <div className="cc-admin-recent-header">{columns.map((column) => <span key={column.key}>{column.label}</span>)}</div>
      {rows.map((row, index) => <div className="cc-admin-recent-row" key={idOf(row) || index}>{columns.map((column) => <div key={column.key}><span className="cc-admin-recent-label">{column.label}</span><span>{column.render ? column.render(row) : row[column.key]}</span></div>)}</div>)}
    </div> : <EmptyState title={`No ${title.toLowerCase()} yet.`} />}
  </Card>
)

export const StatusBars = ({ title, entries }) => {
  const max = Math.max(...entries.map(([, value]) => value || 0), 1)
  return <Card className="cc-admin-status-card cc-page-reveal cc-course-spotlight">
    <h2 className="cc-type-heading-3">{title}</h2>
    <div className="cc-admin-status-list">{entries.map(([label, value]) => {
      const percentage = ((value || 0) / max) * 100
      return <div className="cc-admin-status-row" key={label}><div className="cc-admin-status-label"><span>{label}</span><strong>{value}</strong></div><div className="cc-admin-status-track"><span data-motion-progress={percentage} style={{ width: `${percentage}%` }} /></div></div>
    })}</div>
  </Card>
}

export const MatchPanel = ({ loading, error, data, canManage, canSelect, selectingId, onShortlist, onSelect, showActions = true, assignedTrainer }) => {
  const rows = data?.trainers || data?.matches || data?.results || (Array.isArray(data) ? data : [])
  const hasEligible = rows.some((row) => row.isEligible)
  const assignedId = idOf(assignedTrainer)
  const columns = [
    { key: 'trainer', label: 'Trainer', render: (row) => row.fullName || nameOf(row.trainer || row.user || row) },
    { key: 'email', label: 'Email', render: (row) => row.email || row.trainer?.email || row.user?.email || '—' },
    { key: 'status', label: 'Status', render: (row) => assignedId && idOf(row.trainer || row.user || row.trainerId) === assignedId ? 'Assigned' : row.status || '—' },
    { key: 'matchScore', label: 'Score', render: (row) => row.matchScore ?? row.totalScore ?? '—' },
    { key: 'matchCategory', label: 'Category', render: (row) => row.matchCategory || row.category || '—' },
  ]
  if (showActions) columns.push({
    key: 'actions',
    label: 'Actions',
    render: (row) => {
      const trainerId = matchTrainerId(row)
      if (!canManage) return '—'
      if (!row.isEligible) return 'Not eligible'
      if (row.status === 'shortlisted' && canSelect) return <Button variant="utility" disabled={Boolean(selectingId)} onClick={() => onSelect(trainerId)}>{selectingId ? 'Selecting…' : 'Select'}</Button>
      if (row.status === 'matched') return <Button variant="utility" disabled={Boolean(selectingId)} onClick={() => onShortlist(trainerId)}>{selectingId ? 'Shortlisting…' : 'Shortlist'}</Button>
      return '—'
    },
  })
  return <Card className="cc-page-reveal"><h2 className="cc-type-heading-3">Trainer matches</h2>{loading ? <LoadingState label="Loading trainer matches…" /> : error ? <ErrorState message={error} /> : rows.length && hasEligible ? <Table className="cc-page-reveal cc-admin-match-table" rows={rows} columns={columns} /> : <EmptyState title={rows.length ? 'No eligible trainers found.' : 'No trainer matches found.'} />}</Card>
}

export const TrainerPanel = ({ loading, error, assignedTrainer, data, status }) => (
  <Card className="cc-page-reveal">
    <h2 className="cc-type-heading-3">Assigned trainer</h2>
    {assignedTrainer ? <div className="cc-admin-trainer-summary"><strong>{nameOf(assignedTrainer)}</strong><span>{assignedTrainer.email || '—'}</span><Status value={status} /></div> : <p className="cc-type-body-md">No trainer recorded</p>}
    <div className="cc-admin-match-history"><p className="cc-admin-history-title">Saved match history</p>{loading ? <div className="cc-admin-history-loader"><LoadingState label="Loading saved match history…" /></div> : error ? <ErrorState message={error} /> : <MatchPanel data={data} assignedTrainer={assignedTrainer} canManage={false} canSelect={false} showActions={false} />}</div>
  </Card>
)

const relationMatches = (value, id) => String(idOf(value) || '') === String(id || '')

const CourseDetailField = ({ label, children }) => (
  <div className="cc-admin-course-detail-row">
    <span className="cc-admin-course-detail-label">{label}</span>
    <div className="cc-admin-course-detail-value">{children}</div>
  </div>
)

const CourseCurriculum = ({ modules = [], topics = [], resources = [] }) => {
  const [expandedModules, setExpandedModules] = useState(new Set())
  const [expandedTopics, setExpandedTopics] = useState(new Set())

  useEffect(() => {
    const firstModule = modules[0]
    const firstModuleTopics = topics.filter((topic) => relationMatches(topic.module, firstModule?._id))
    setExpandedModules(new Set(firstModule ? [idOf(firstModule)] : []))
    setExpandedTopics(new Set(firstModuleTopics[0] ? [idOf(firstModuleTopics[0])] : []))
  }, [modules, topics])

  const setExpanded = (setter, id, expanded) => {
    setter((current) => {
      const next = new Set(current)
      if (expanded) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const allTopicIds = topics.map((topic) => idOf(topic))
  const allModuleIds = modules.map((module) => idOf(module))
  const expandAll = () => {
    setExpandedModules(new Set(allModuleIds))
    setExpandedTopics(new Set(allTopicIds))
  }
  const collapseAll = () => {
    setExpandedModules(new Set())
    setExpandedTopics(new Set())
  }

  return <div className="cc-admin-course-curriculum"><div className="cc-admin-course-section-heading"><h3 className="cc-type-heading-3">Curriculum</h3><div className="cc-admin-course-curriculum-actions"><Button variant="utility" onClick={expandAll}>Expand all</Button><Button variant="utility" onClick={collapseAll}>Collapse all</Button></div></div>{modules.length ? modules.map((module) => {
    const moduleTopics = topics.filter((topic) => relationMatches(topic.module, module._id))
    return <details className="cc-admin-course-module" key={idOf(module)} open={expandedModules.has(idOf(module))} onToggle={(event) => setExpanded(setExpandedModules, idOf(module), event.currentTarget.open)}><summary><ChevronRight aria-hidden="true" /><strong>{detailText(module.title)}</strong><span className="cc-admin-course-topic-count">{moduleTopics.length} {moduleTopics.length === 1 ? 'topic' : 'topics'}</span><Status value={module.status} emptyLabel="null" /></summary><div className="cc-admin-course-module-body"><p className="cc-admin-course-content-description">{detailText(module.description)}</p>{moduleTopics.length ? moduleTopics.map((topic) => { const topicResources = resources.filter((resource) => relationMatches(resource.topic, topic._id)); return <details className="cc-admin-course-topic" key={idOf(topic)} open={expandedTopics.has(idOf(topic))} onToggle={(event) => setExpanded(setExpandedTopics, idOf(topic), event.currentTarget.open)}><summary><ChevronRight aria-hidden="true" /><strong>{detailText(topic.title)}</strong><span className="cc-admin-course-topic-count">{topicResources.length} {topicResources.length === 1 ? 'resource' : 'resources'}</span></summary><div className="cc-admin-course-topic-body"><p className="cc-admin-course-content-description">{detailText(topic.description)}</p>{topicResources.length ? <div className="cc-admin-course-content-list">{topicResources.map((resource) => <div className="cc-admin-course-content-item" key={idOf(resource)}><div className="cc-admin-course-content-heading"><strong>{detailText(resource.title || resource.fileName)}</strong><Status value={resource.status} emptyLabel="null" /></div><p className="cc-admin-course-content-description">{detailText(resource.description)}</p></div>)}</div> : <p className="cc-admin-course-empty">No resources yet.</p>}</div></details> }) : <p className="cc-admin-course-empty">No topics yet.</p>}</div></details>
  }) : <EmptyState title="No curriculum modules found." />}</div>
}

const CourseAssessments = ({ assessments = [], modules = [], topics = [] }) => {
  const moduleName = (assessment) => modules.find((module) => relationMatches(assessment.module, module._id))?.title
  const topicName = (assessment) => topics.find((topic) => relationMatches(assessment.topic, topic._id))?.title
  return <section className="cc-admin-detail-section"><h3 className="cc-type-heading-3">Assessments</h3>{assessments.length ? <div className="cc-admin-course-assessment-list">{assessments.map((assessment) => <details className="cc-admin-course-assessment" key={idOf(assessment)}><summary><ChevronRight aria-hidden="true" /><strong>{detailText(assessment.title)}</strong><Status value={assessment.status} emptyLabel="null" /></summary><div className="cc-admin-course-assessment-body"><p className="cc-admin-course-content-description">{detailText(assessment.description)}</p><div className="cc-admin-course-assessment-detail-list"><CourseDetailField label="Module">{detailText(topicName(assessment) ? `${moduleName(assessment) || 'null'} · ${topicName(assessment)}` : moduleName(assessment))}</CourseDetailField><CourseDetailField label="Duration">{detailText(assessment.duration)} minutes</CourseDetailField><CourseDetailField label="Marks">Pass {detailText(assessment.passingMarks)} of {detailText(assessment.totalMarks)}</CourseDetailField><CourseDetailField label="Attempts allowed">{detailText(assessment.maxAttempts)}</CourseDetailField><CourseDetailField label="Required">{assessment.isRequired === null || assessment.isRequired === undefined ? 'null' : assessment.isRequired ? 'Yes' : 'No'}</CourseDetailField><CourseDetailField label="Due date">{assessment.dueDate ? formatDate(assessment.dueDate) : 'No due date'}</CourseDetailField></div></div></details>)}</div> : <p className="cc-admin-course-empty">No assessments yet.</p>}</section>
}

export const DetailPanel = ({ detail, onClose, actions }) => {
  const course = detail?.course
  const enrollment = detail?.enrollment
  const progress = detail?.progress
  if (course) return <Card className="cc-page-reveal cc-admin-course-detail"><div className="cc-admin-course-detail-header"><div><div className="cc-admin-course-title-row"><h2 className="cc-type-heading-3">{detailText(course.title)}</h2><Status value={course.status} emptyLabel="null" /></div><p className="cc-type-body-md">{detailText(course.description)}</p></div><div className="cc-admin-course-detail-actions">{actions}</div></div><div className="cc-admin-course-overview-grid"><Card className="cc-admin-course-info-card"><section className="cc-admin-detail-section cc-admin-detail-section-first"><h3 className="cc-type-heading-3">Course information</h3><div className="cc-admin-course-detail-list"><CourseDetailField label="Trainer">{course.trainer ? <><span>{detailText(nameOf(course.trainer))}</span><span className="cc-admin-course-subvalue">{detailText(course.trainer.email)}</span></> : detailText(null)}</CourseDetailField><CourseDetailField label="Requirement">{detailText(course.trainingRequirement?.title)}</CourseDetailField><CourseDetailField label="Level">{detailText(course.level)}</CourseDetailField><CourseDetailField label="Duration">{detailNumber(course.duration)} hours</CourseDetailField></div></section></Card><Card className="cc-admin-course-info-card"><section className="cc-admin-detail-section cc-admin-detail-section-first"><h3 className="cc-type-heading-3">Summary</h3><div className="cc-admin-course-detail-list">{[['Modules', detail.summary?.moduleCount], ['Topics', detail.summary?.topicCount], ['Resources', detail.summary?.resourceCount], ['Assessments', detail.summary?.assessmentCount], ['Enrollments', detail.summary?.enrollmentCount], ['Progress records', detail.summary?.progressRecordCount]].map(([label, value]) => <CourseDetailField label={label} key={label}>{formatAdminCount(value)}</CourseDetailField>)}</div></section></Card></div><section className="cc-admin-detail-section"><CourseCurriculum modules={detail.modules} topics={detail.topics} resources={detail.resources} /></section><CourseAssessments assessments={detail.assessments} modules={detail.modules} topics={detail.topics} /></Card>
  const completedModuleIds = Array.isArray(progress?.completedModules) ? progress.completedModules : []
  const completedTopicIds = Array.isArray(progress?.completedTopics) ? progress.completedTopics : []
  const courseModules = detail?.courseCatalog?.modules || []
  const courseTopics = detail?.courseCatalog?.topics || []
  const moduleNames = completedModuleIds.map((moduleId) => courseModules.find((module) => String(idOf(module)) === String(idOf(moduleId)))?.title || 'Unknown module')
  const topicNames = completedTopicIds.map((topicId) => courseTopics.find((topic) => String(idOf(topic)) === String(idOf(topicId)))?.title || 'Unknown topic')
  const progressList = (names, total) => <div className="cc-admin-enrollment-progress-list"><div className="cc-admin-enrollment-progress-heading">{names.length} of {total}</div>{names.length ? <ul>{names.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul> : <p>None yet</p>}</div>
  return <Card className="cc-page-reveal"><div className="cc-admin-detail-heading"><h3 className="cc-type-heading-3">Enrollment information</h3><Button variant="utility" onClick={onClose}>Close</Button></div><section className="cc-admin-detail-section cc-admin-detail-section-first"><DetailRows><DetailRow label="Course">{detailText(enrollment?.course?.title)}</DetailRow><DetailRow label="Trainee">{detailText(enrollment?.trainee ? `${nameOf(enrollment.trainee)} · ${enrollment.trainee.email || 'null'}` : null)}</DetailRow><DetailRow label="Status"><Status value={enrollment?.status} emptyLabel="null" /></DetailRow><DetailRow label="Requested">{detailDate(enrollment?.createdAt)}</DetailRow><DetailRow label="Updated">{detailDate(enrollment?.updatedAt)}</DetailRow></DetailRows></section><section className="cc-admin-detail-section"><h3 className="cc-type-heading-3">Progress</h3><DetailRows><DetailRow label="Completion">{detailNumber(progress?.completionPercentage)}%</DetailRow><DetailRow label="Completed modules" className="cc-admin-enrollment-progress-row">{progressList(moduleNames, courseModules.length)}</DetailRow><DetailRow label="Completed topics" className="cc-admin-enrollment-progress-row">{progressList(topicNames, courseTopics.length)}</DetailRow><DetailRow label="Last accessed">{detailDate(progress?.lastAccessedAt)}</DetailRow></DetailRows></section>{enrollment?.history?.length ? <section className="cc-admin-detail-section"><h3 className="cc-type-heading-3">Status history</h3><div className="cc-admin-history-list">{enrollment.history.map((item, index) => <div className="cc-admin-history-row" key={`${item.changedAt || index}-${item.to}`}><span>{detailText(item.to)}</span><span>{detailDate(item.changedAt)}</span></div>)}</div></section> : null}</Card>
}

const DetailList = ({ title, items, getLabel }) => items?.length ? <section className="cc-admin-detail-section"><h3 className="cc-type-heading-3">{title}</h3><div className="cc-admin-detail-list">{items.map((item, index) => <div className="cc-account-detail-row" key={item._id || `${title}-${index}`}><span className="cc-type-body-md">{getLabel(item) || '—'}</span><span className="cc-type-caption">{item.description || item.status || ''}</span></div>)}</div></section> : null

export const UserDetailPanel = ({ detail, onClose }) => (
  <Card className="cc-admin-user-detail cc-page-reveal">
    <div className="cc-admin-detail-heading"><h3 className="cc-type-heading-3">Profile information</h3><Button variant="utility" onClick={onClose}>Close</Button></div>
    {detail?.loading ? <LoadingState label="Loading user details…" /> : detail?.error ? <ErrorState message={detail.error} /> : <DetailRows>
      <DetailRow label="Name">{detailText(detail?.data?.fullName)}</DetailRow>
      <DetailRow label="Email"><span>{detailText(detail?.data?.email)}</span></DetailRow>
      <DetailRow label="Role">{detailText(detail?.data?.role)}</DetailRow>
      <DetailRow label="Account status"><Status value={detail?.data?.accountStatus} emptyLabel="null" /></DetailRow>
      <DetailRow label="Approval status"><Status value={detail?.data?.approvalStatus} emptyLabel="null" /></DetailRow>
      <DetailRow label="Email verification status"><Status value={detail?.data?.emailStatus} emptyLabel="null" /></DetailRow>
    </DetailRows>}
  </Card>
)

export const TrainerProfilePanel = ({ detail, onClose, onDocumentUrl, onVerify, onApprove, onReject }) => {
  const profile = detail?.profile
  const user = profile?.userId
  const collections = [
    ['Skills', profile?.skills, (item) => item.name || item.skill || item.competency],
    ['Qualifications', profile?.qualifications, (item) => [item.degree, item.institution, item.specialization].filter(Boolean).join(' · ')],
    ['Certificates', profile?.certificates, (item) => [item.title, item.issuingOrganization].filter(Boolean).join(' · ')],
    ['Experience', profile?.experience, (item) => [item.title || item.role, item.organization].filter(Boolean).join(' · ')],
  ]
  return <Card className="cc-page-reveal"><div className="cc-admin-detail-heading"><h3 className="cc-type-heading-3">Profile information</h3><span className="cc-admin-inline-actions">{user?.approvalStatus === 'pending' ? <><Button variant="utility" onClick={() => onApprove(detail.trainerId)}>Approve</Button><Button variant="secondary" onClick={() => onReject({ _id: detail.trainerId, rejectionReason: detail.rejectionReason })}>Reject</Button></> : null}<Button variant="utility" onClick={onClose}>Close</Button></span></div>{detail?.loading ? <LoadingState label="Loading trainer profile…" /> : detail?.error ? <ErrorState message={detail.error} /> : <><section className="cc-admin-detail-section cc-admin-detail-section-first"><DetailRows><DetailRow label="Name">{detailText(user?.fullName)}</DetailRow><DetailRow label="Email">{detailText(user?.email)}</DetailRow><DetailRow label="Approval status"><Status value={user?.approvalStatus} emptyLabel="null" /></DetailRow><DetailRow label="Account status"><Status value={user?.accountStatus} emptyLabel="null" /></DetailRow><DetailRow label="Rejection reason">{detailText(detail.rejectionReason)}</DetailRow><DetailRow label="Industry experience">{detailNumber(profile?.industryExperience)}</DetailRow><DetailRow label="Teaching experience">{detailNumber(profile?.teachingExperience)}</DetailRow></DetailRows></section>{collections.map(([title, items, getLabel]) => <DetailList title={title} items={items} getLabel={getLabel} key={title} />)}<section className="cc-admin-detail-section"><h3 className="cc-type-heading-3">Credential documents</h3>{detail.documents?.length ? <div className="cc-admin-document-list">{detail.documents.map((document) => <div className="cc-admin-document-row" key={document._id}><div><strong>{detailText(document.title || document.originalName)}</strong><span className="cc-type-caption">{detailText(document.documentType || document.mimeType)} · {detailText(document.verificationStatus)}</span>{document.verificationRemarks ? <span className="cc-type-caption">{document.verificationRemarks}</span> : null}</div><span className="cc-admin-inline-actions"><Button variant="utility" onClick={() => onDocumentUrl(document)}>Open</Button>{document.verificationStatus !== 'verified' ? <Button variant="utility" onClick={() => onVerify(document, 'verified')}>Verify</Button> : null}{document.verificationStatus !== 'rejected' ? <Button variant="secondary" onClick={() => onVerify(document, 'rejected')}>Reject</Button> : null}</span></div>)}</div> : <EmptyState title="No credential documents found." />}</section></>}</Card>
}
export const MasterItemDetailPanel = ({ kind, item, onClose }) => (
  <Card className="cc-page-reveal">
    <div className="cc-admin-detail-heading"><h2 className="cc-type-heading-3">{kind === 'competencies' ? 'Competency details' : 'Skill details'}</h2><Button variant="utility" onClick={onClose}>Close</Button></div>
    <div className="cc-admin-detail-meta"><span>Name</span><span>{item?.name || '—'}</span><span>Status</span><Status value={item?.status} /><span>Created</span><span>{formatDate(item?.createdAt)}</span><span>Updated</span><span>{formatDate(item?.updatedAt)}</span></div>
  </Card>
)

export const RequirementDetailPanel = ({ requirement, onClose }) => (
  <Card className="cc-page-reveal">
    <div className="cc-admin-detail-heading"><h2 className="cc-type-heading-3">Training requirement details</h2><Button variant="utility" onClick={onClose}>Close</Button></div>
    <div className="cc-admin-detail-meta"><span>Title</span><span>{requirement?.title || '—'}</span><span>Department</span><span>{requirement?.department || '—'}</span><span>Status</span><Status value={requirement?.status} /></div>
    <p className="cc-type-body-md">{requirement?.description || 'No description available.'}</p>
    {requirement?.requiredSkills?.length ? <div className="cc-admin-detail-grid">{requirement.requiredSkills.map((skill) => <Fragment key={`${skill.name}-${skill.minimumProficiency}`}><span>{skill.name}</span><strong>{skill.minimumProficiency || '—'}{skill.isMandatory ? ' · Mandatory' : ''}</strong></Fragment>)}</div> : null}
  </Card>
)

export const OverviewSections = ({ data }) => {
  const attention = [
    { label: 'Pending trainers', value: data.trainerApprovalStatistics?.pendingTrainerApprovals, to: '/admin/trainers', icon: <UserCheck aria-hidden="true" /> },
    { label: 'Courses awaiting review', value: data.courseStatistics?.submittedCourses, to: '/admin/courses?queue=pending', icon: <BookOpen aria-hidden="true" /> },
    { label: 'Pending enrollments', value: data.enrollmentStatistics?.pendingEnrollments, to: '/admin/enrollments', icon: <ClipboardCheck aria-hidden="true" /> },
  ]
  const hasAttention = attention.some((item) => Number(item.value) > 0)
  const totals = [
    ['Trainees', data.userStatistics?.totalTrainees, Users], ['Approved trainers', data.trainerApprovalStatistics?.approvedTrainers, UserCheck],
    ['Published courses', data.courseStatistics?.publishedCourses, BookOpen], ['Completed enrollments', data.enrollmentStatistics?.completedEnrollments, CircleCheck],
  ]
  const courseStatuses = [['Draft', data.courseStatistics?.draftCourses], ['Submitted', data.courseStatistics?.submittedCourses], ['Approved', data.courseStatistics?.approvedCourses], ['Published', data.courseStatistics?.publishedCourses], ['Rejected', data.courseStatistics?.rejectedCourses], ['Archived', data.courseStatistics?.archivedCourses]]
  const enrollmentStatuses = [['Pending', data.enrollmentStatistics?.pendingEnrollments], ['Enrolled', data.enrollmentStatistics?.activeEnrollments], ['Completed', data.enrollmentStatistics?.completedEnrollments], ['Rejected', data.enrollmentStatistics?.rejectedEnrollments], ['Cancelled', data.enrollmentStatistics?.cancelledEnrollments]]
  return <div className="cc-admin-overview"><Card className="cc-admin-attention cc-page-reveal"><h2 className="cc-type-heading-3">Needs attention</h2>{hasAttention ? <div className="cc-admin-attention-list">{attention.map((item) => { const count = Number(item.value) || 0; return count > 0 ? <Link key={item.label} className="cc-admin-attention-item is-active" to={item.to} aria-label={`${item.label}: ${count}`}><span className="cc-admin-attention-icon">{item.icon}</span><strong>{item.label}</strong><strong className="cc-admin-attention-count">{formatAdminCount(count)}</strong><ArrowRight aria-hidden="true" className="cc-admin-attention-arrow" /></Link> : <div key={item.label} className="cc-admin-attention-item is-muted" aria-label={`${item.label}: 0`}><span className="cc-admin-attention-icon">{item.icon}</span><strong>{item.label}</strong><strong className="cc-admin-attention-count">0</strong></div> })}</div> : <div className="cc-admin-attention-empty"><span className="cc-admin-attention-icon"><CircleCheck aria-hidden="true" /></span><strong>All caught up</strong></div>}</Card><div className="cc-admin-stat-grid">{totals.map(([label, value, icon]) => { const Icon = icon; return <Card key={label} className="cc-admin-total cc-page-reveal"><Icon aria-hidden="true" /><p className="cc-type-caption">{label}</p><p className="cc-admin-stat-value" data-motion-count={value}>{formatAdminCount(value)}</p></Card> })}</div><div className="cc-admin-grid-two"><StatusBars title="Courses by status" entries={courseStatuses} /><StatusBars title="Enrollments by status" entries={enrollmentStatuses} /></div><div className="cc-admin-recent-list"><AdminRecent title="Recent users" rows={data.recentUsers} columns={[{ key: 'fullName', label: 'Name' }, { key: 'role', label: 'Role', render: (row) => <Status value={row.role} /> }, { key: 'createdAt', label: 'Joined', render: (row) => formatDate(row.createdAt) }]} /><AdminRecent title="Recent courses" rows={data.recentCourses} columns={[{ key: 'title', label: 'Title' }, { key: 'trainer', label: 'Trainer', render: (row) => nameOf(row.trainer) }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }]} /><AdminRecent title="Recent enrollments" rows={data.recentEnrollments} columns={[{ key: 'trainee', label: 'Trainee', render: (row) => nameOf(row.trainee) }, { key: 'course', label: 'Course', render: (row) => row.course?.title || '—' }, { key: 'status', label: 'Status', render: (row) => <Status value={row.status} /> }]} /></div></div>
}
