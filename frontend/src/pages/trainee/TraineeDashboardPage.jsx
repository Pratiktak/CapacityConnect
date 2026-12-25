import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getTraineeDashboard } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'

const initialData = {
  totalCourses: 0,
  completedCourses: 0,
  coursesInProgress: 0,
  averageProgress: 0,
  recentAssessments: [],
  recentCourses: [],
}

const formatDate = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const TraineeDashboardPage = () => {
  const [dashboard, setDashboard] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await getTraineeDashboard()
      setDashboard(response.data?.data || initialData)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const data = dashboard || initialData

  return (
    <div className="cc-page-stack">
      <PageHeader
        eyebrow="Trainee workspace"
        title="Your learning overview"
        description="Review your enrolled learning activity and recent assessment progress."
        actions={<Link className="cc-button-secondary cc-dashboard-action" to="/trainee/profile">View profile</Link>}
      />

      {isLoading ? <LoadingState label="Loading your dashboard…" /> : null}
      {error ? <ErrorState message={error} onRetry={loadDashboard} /> : null}

      {!isLoading && !error ? (
        <>
          <section className="cc-dashboard-stat-grid" aria-label="Learning summary">
            <Card><span className="cc-type-caption cc-dashboard-stat-label">Total courses</span><strong className="cc-type-display-2">{data.totalCourses}</strong></Card>
            <Card><span className="cc-type-caption cc-dashboard-stat-label">In progress</span><strong className="cc-type-display-2">{data.coursesInProgress}</strong></Card>
            <Card><span className="cc-type-caption cc-dashboard-stat-label">Completed</span><strong className="cc-type-display-2">{data.completedCourses}</strong></Card>
            <Card><span className="cc-type-caption cc-dashboard-stat-label">Average progress</span><strong className="cc-type-display-2">{data.averageProgress}%</strong></Card>
          </section>

          <section className="cc-dashboard-grid" aria-label="Recent learning activity">
            <Card className="cc-dashboard-card">
              <div className="cc-dashboard-card-header"><div><p className="cc-type-eyebrow cc-page-eyebrow">Learning activity</p><h2 className="cc-type-heading-3">Recently accessed courses</h2></div></div>
              {data.recentCourses.length ? (
                <div className="cc-dashboard-list">
                  {data.recentCourses.map((item, index) => (
                    <div className="cc-dashboard-list-item" key={`${item.course?._id || 'course'}-${index}`}>
                      <div>
                        <strong className="cc-type-body-md">{item.course?.title || 'Course unavailable'}</strong>
                        <p className="cc-type-caption">Last accessed: {formatDate(item.lastAccessedAt)}</p>
                      </div>
                      <Badge tone="primary">{typeof item.completionPercentage === 'number' ? `${item.completionPercentage}%` : '—'}</Badge>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No course activity yet" description="Your recent learning activity will appear here." />}
            </Card>

            <Card className="cc-dashboard-card">
              <div className="cc-dashboard-card-header"><div><p className="cc-type-eyebrow cc-page-eyebrow">Assessment activity</p><h2 className="cc-type-heading-3">Recent assessments</h2></div></div>
              {data.recentAssessments.length ? (
                <div className="cc-dashboard-list">
                  {data.recentAssessments.map((item, index) => (
                    <div className="cc-dashboard-list-item" key={`${item.assessment?._id || 'assessment'}-${index}`}>
                      <div>
                        <strong className="cc-type-body-md">{item.assessment?.title || 'Assessment unavailable'}</strong>
                        <p className="cc-type-caption">Submitted: {formatDate(item.submittedAt)}</p>
                      </div>
                      <Badge tone={item.isPassed ? 'success' : 'muted'}>{item.status || (item.isPassed ? 'Passed' : 'In progress')}</Badge>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No assessment activity yet" description="Assessment attempts will appear here when available." />}
            </Card>
          </section>

          <section className="cc-dashboard-next-step" aria-label="Next steps">
            <Card>
              <p className="cc-type-eyebrow cc-page-eyebrow">Next step</p>
              <h2 className="cc-type-heading-3">Keep your profile current</h2>
              <p className="cc-type-body-md">Add your learning goals, interests, qualifications, and skills to keep your trainee profile useful.</p>
              <Link className="cc-button-primary cc-dashboard-action" to="/trainee/profile">Edit profile</Link>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  )
}

export default TraineeDashboardPage
