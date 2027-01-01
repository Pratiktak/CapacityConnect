import { Link } from 'react-router-dom'
import { ArrowRight, BookCheck, BookOpen, CircleCheck, Clock, Users } from 'lucide-react'
import Badge from '../../ui/Badge.jsx'
import Card from '../../ui/Card.jsx'
import EmptyState from '../../ui/EmptyState.jsx'

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const statusTone = (value) => ({
  published: 'success',
  approved: 'success',
  completed: 'success',
  submitted: 'warning',
  draft: 'muted',
  rejected: 'danger',
  archived: 'muted',
  enrolled: 'info',
}[String(value || '').toLowerCase()] || 'default')

const RecentRows = ({ title, rows = [], columns }) => (
  <Card className="cc-page-reveal">
    <h2 className="cc-type-heading-3">{title}</h2>
    {rows.length ? (
      <div className="cc-admin-recent-table">
        <div className="cc-admin-recent-header cc-trainer-recent-header" style={{ '--cc-trainer-columns': columns.length }}>{columns.map((column) => <span key={column.label}>{column.label}</span>)}</div>
        {rows.map((row, index) => (
          <div className="cc-admin-recent-row cc-trainer-recent-row" style={{ '--cc-trainer-columns': columns.length }} key={row._id || index}>
            {columns.map((column) => (
              <div key={column.label}>
                <span className="cc-admin-recent-label">{column.label}</span>
                <span>{column.render ? column.render(row) : row[column.key] || '—'}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    ) : <EmptyState title={`No ${title.toLowerCase()} yet.`} />}
  </Card>
)

const TrainerDashboard = ({ data }) => {
  const totalCourses = Number(data.totalCourses) || 0
  const totals = [
    ['Total courses', totalCourses, <BookOpen aria-hidden="true" key="total-courses-icon" />],
    ['Published', Number(data.publishedCourses) || 0, <BookCheck aria-hidden="true" key="published-icon" />],
    ['Awaiting review', Number(data.submittedCourses) || 0, <Clock aria-hidden="true" key="review-icon" />],
    ['Enrolled trainees', Number(data.totalEnrolledTrainees) || 0, <Users aria-hidden="true" key="enrolled-icon" />],
  ]
  const attention = [
    ['Draft courses', Number(data.draftCourses) || 0],
    ['Rejected courses', Number(data.rejectedCourses) || 0],
  ]
  const needsAttention = attention.some(([, count]) => count > 0)
  const courseStatuses = [
    ['Draft', Number(data.draftCourses) || 0],
    ['Submitted', Number(data.submittedCourses) || 0],
    ['Approved', Number(data.approvedCourses) || 0],
    ['Published', Number(data.publishedCourses) || 0],
    ['Rejected', Number(data.rejectedCourses) || 0],
    ['Archived', Number(data.archivedCourses) || 0],
  ]
  const maxStatus = Math.max(...courseStatuses.map(([, count]) => count), 1)

  return (
    <div className="cc-trainer-dashboard">
      <Card className="cc-admin-attention cc-page-reveal">
        <h2 className="cc-type-heading-3">Needs your attention</h2>
        {needsAttention ? (
          <div className="cc-admin-attention-list cc-trainer-attention-list">
            {attention.map(([label, count]) => count > 0 ? (
              <Link className="cc-admin-attention-item is-active" to="/trainer/courses" key={label} aria-label={`${label}: ${count}`}>
                <span className="cc-admin-attention-icon"><BookOpen aria-hidden="true" /></span>
                <strong>{label}</strong>
                <strong className="cc-admin-attention-count" data-motion-count={count}>{count}</strong>
                <ArrowRight aria-hidden="true" className="cc-admin-attention-arrow" />
              </Link>
            ) : null)}
          </div>
        ) : (
          <div className="cc-admin-attention-empty">
            <span className="cc-admin-attention-icon"><CircleCheck aria-hidden="true" /></span>
            <strong>All caught up</strong>
          </div>
        )}
      </Card>

      <div className="cc-admin-stat-grid">
        {totals.map(([label, count, icon]) => (
          <Card className="cc-admin-total cc-page-reveal" key={label}>
            {icon}
            <p className="cc-type-caption">{label}</p>
            <p className="cc-admin-stat-value" data-motion-count={count}>{count}</p>
          </Card>
        ))}
      </div>

      <Card className="cc-admin-status-card cc-page-reveal cc-course-spotlight">
        <h2 className="cc-type-heading-3">Courses by status</h2>
        <div className="cc-admin-status-list">
          {courseStatuses.map(([label, count]) => {
            const percentage = (count / maxStatus) * 100
            return (
              <div className="cc-admin-status-row" key={label}>
                <div className="cc-admin-status-label">
                  <span>{label}</span>
                  <strong data-motion-count={count}>{count}</strong>
                </div>
                <div className="cc-admin-status-track">
                  <span data-motion-progress={percentage} style={{ width: `${percentage}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <div className="cc-admin-recent-list cc-trainer-dashboard-recent">
        <RecentRows
          title="Recent courses"
          rows={data.recentCourses || []}
          columns={[
            { label: 'Course', key: 'title' },
            { label: 'Status', render: (row) => <Badge tone={statusTone(row.status)}>{row.status || '—'}</Badge> },
            { label: 'Created', render: (row) => formatDate(row.createdAt) },
          ]}
        />
        <RecentRows
          title="Recent enrollments"
          rows={data.recentEnrollments || []}
          columns={[
            { label: 'Trainee', render: (row) => row.trainee?.fullName || '—' },
            { label: 'Course', render: (row) => row.course?.title || '—' },
            { label: 'Status', render: (row) => <Badge tone={statusTone(row.status)}>{row.status || '—'}</Badge> },
            { label: 'Date', render: (row) => formatDate(row.enrolledAt || row.createdAt || row.completedAt) },
          ]}
        />
      </div>
    </div>
  )
}

export default TrainerDashboard
