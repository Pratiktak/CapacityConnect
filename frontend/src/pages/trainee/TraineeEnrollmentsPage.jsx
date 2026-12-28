import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { cancelEnrollment, getMyEnrollments } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const statusLabels = {
  pending: 'Pending',
  enrolled: 'Enrolled',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

const statusTone = {
  pending: 'warning',
  enrolled: 'success',
  completed: 'success',
  rejected: 'danger',
  cancelled: 'muted',
}

const formatDate = (value) => {
  if (!value) return 'Not available'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const TraineeEnrollmentsPage = () => {
  const motionRef = useRef(null)
  const [enrollments, setEnrollments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [cancellingId, setCancellingId] = useState('')

  const loadEnrollments = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) setIsLoading(true)

    setError('')

    try {
      const response = await getMyEnrollments()
      setEnrollments(response.data?.enrollments || [])
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      if (showLoading) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadEnrollments()
  }, [loadEnrollments])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error })

  const handleCancel = async (enrollmentId) => {
    setCancellingId(enrollmentId)
    setActionError('')

    try {
      await cancelEnrollment(enrollmentId)
      await loadEnrollments({ showLoading: false })
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setCancellingId('')
    }
  }

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader
        eyebrow="Trainee learning"
        title="My enrollments"
        description="Review your enrollment requests and course statuses."
        actions={
          <Link
            className="cc-button-secondary cc-dashboard-action"
            to="/trainee/courses"
          >
            Discover courses
          </Link>
        }
      />

      {isLoading ? <LoadingState label="Loading your enrollments…" /> : null}

      {error ? (
        <ErrorState message={error} onRetry={loadEnrollments} />
      ) : null}

      {actionError ? <ErrorState message={actionError} /> : null}

      {!isLoading && !error && enrollments.length === 0 ? (
        <EmptyState
          title="No enrollments yet"
          description="Request enrollment from a published course to see it here."
        />
      ) : null}

      {!isLoading && !error && enrollments.length > 0 ? (
        <div className="cc-enrollment-list">
          {enrollments.map((enrollment) => (
            <Card className="cc-enrollment-card cc-page-reveal" key={enrollment._id}>
              <div className="cc-enrollment-heading">
                <div>
                  <h2 className="cc-type-heading-3">
                    {enrollment.course?.title || 'Course unavailable'}
                  </h2>
                </div>

                <Badge tone={statusTone[enrollment.status] || 'muted'}>
                  {statusLabels[enrollment.status] || enrollment.status}
                </Badge>
              </div>

              <p className="cc-type-body-sm">
                {enrollment.course?.description ||
                  'Course description unavailable.'}
              </p>

              <div className="cc-enrollment-meta">
                <span className="cc-type-caption">
                  Requested: {formatDate(enrollment.createdAt)}
                </span>

                {enrollment.enrolledAt ? (
                  <span className="cc-type-caption">
                    Enrolled: {formatDate(enrollment.enrolledAt)}
                  </span>
                ) : null}

                {enrollment.completedAt ? (
                  <span className="cc-type-caption">
                    Completed: {formatDate(enrollment.completedAt)}
                  </span>
                ) : null}
              </div>

              <div className="cc-enrollment-actions">
                <Link
                  className="cc-button-secondary"
                  to={
                    enrollment.course?._id
                      ? `/trainee/courses/${enrollment.course._id}`
                      : '/trainee/courses'
                  }
                >
                  View course
                </Link>

                {enrollment.status === 'completed' ? (
                  <>
                    <Link className="cc-button-secondary" to="/trainee/certificates">
                      Certificates
                    </Link>

                    <Link className="cc-button-secondary" to="/trainee/feedback">
                      Feedback
                    </Link>
                  </>
                ) : null}

                {enrollment.status === 'pending' ? (
                  <Button
                    variant="utility"
                    disabled={Boolean(cancellingId)}
                    onClick={() => handleCancel(enrollment._id)}
                  >
                    {cancellingId === enrollment._id
                      ? 'Cancelling…'
                      : 'Cancel request'}
                  </Button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default TraineeEnrollmentsPage
