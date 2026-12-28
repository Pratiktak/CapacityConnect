import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { cancelEnrollment, getMyEnrollments, getTraineeCourse, requestCourseEnrollment } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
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
  return Number.isNaN(date.getTime()) ? 'Not available' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const TraineeCourseDetailsPage = () => {
  const { courseId } = useParams()
  const motionRef = useRef(null)
  const [course, setCourse] = useState(null)
  const [enrollments, setEnrollments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState({ error: '', success: '' })

  const loadDetails = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [courseResponse, enrollmentsResponse] = await Promise.all([getTraineeCourse(courseId), getMyEnrollments()])
      setCourse(courseResponse.data?.data || null)
      setEnrollments(enrollmentsResponse.data?.enrollments || [])
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    loadDetails()
  }, [loadDetails])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course) })

  const enrollment = useMemo(() => enrollments.find((item) => item.course?._id === courseId || item.course === courseId), [courseId, enrollments])

  const handleEnrollmentAction = async () => {
    setIsSubmitting(true)
    setFeedback({ error: '', success: '' })
    try {
      const response = enrollment?.status === 'pending'
        ? await cancelEnrollment(enrollment._id)
        : await requestCourseEnrollment(courseId)
      setFeedback({ error: '', success: response.data?.message || 'Enrollment updated successfully.' })
      await loadDetails()
    } catch (requestError) {
      setFeedback({ error: getApiErrorMessage(requestError), success: '' })
      await loadDetails()
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) return <LoadingState label="Loading course details…" />
  if (error) return <ErrorState message={error} onRetry={loadDetails} />
  if (!course) return <ErrorState message="This course is unavailable or is no longer published." />

  const canRequest = !enrollment || ['rejected', 'cancelled'].includes(enrollment.status)
  const isPending = enrollment?.status === 'pending'
  const actionLabel = isPending ? 'Cancel enrollment request' : enrollment?.status === 'rejected' || enrollment?.status === 'cancelled' ? 'Request enrollment again' : 'Request enrollment'

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader eyebrow={course.level || 'Course'} title={course.title || 'Course details'} description={course.description || 'Course description unavailable.'} breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course details' }]} />
      <div className="cc-course-details-grid">
        <Card className="cc-course-details-main cc-page-reveal">
          <div className="cc-course-detail-meta">
            {course.trainer?.fullName ? <span className="cc-type-body-sm"><strong>Trainer:</strong> {course.trainer.fullName}</span> : null}
            {typeof course.duration === 'number' ? <span className="cc-type-body-sm"><strong>Duration:</strong> {course.duration}</span> : null}
            {course.trainingRequirement?.title ? <span className="cc-type-body-sm"><strong>Requirement:</strong> {course.trainingRequirement.title}</span> : null}
          </div>
          {course.learningObjectives?.length ? <section className="cc-course-detail-section"><h2 className="cc-type-heading-3">Learning objectives</h2><ul>{course.learningObjectives.map((item, index) => <li className="cc-type-body-md" key={`${item}-${index}`}>{item}</li>)}</ul></section> : null}
          {course.prerequisites?.length ? <section className="cc-course-detail-section"><h2 className="cc-type-heading-3">Prerequisites</h2><ul>{course.prerequisites.map((item, index) => <li className="cc-type-body-md" key={`${item}-${index}`}>{item}</li>)}</ul></section> : null}
          {course.startDate || course.endDate ? <section className="cc-course-detail-section"><h2 className="cc-type-heading-3">Schedule</h2><p className="cc-type-body-md">{formatDate(course.startDate)} – {formatDate(course.endDate)}</p></section> : null}
        </Card>
        <Card className="cc-course-enrollment-card cc-page-reveal">
          <h2 className="cc-type-heading-3">Enrollment</h2>
          {enrollment ? <div className="cc-course-current-status"><span className="cc-type-body-sm">Current status</span><Badge tone={statusTone[enrollment.status] || 'muted'}>{statusLabels[enrollment.status] || enrollment.status}</Badge></div> : <p className="cc-type-body-md">You have not requested enrollment in this course.</p>}
          <FormFeedback error={feedback.error} success={feedback.success} />
          {canRequest || isPending ? <Button disabled={isSubmitting} onClick={handleEnrollmentAction}>{isSubmitting ? 'Updating…' : actionLabel}</Button> : null}
          {['enrolled', 'completed'].includes(enrollment?.status) ? <Link className="cc-button-primary cc-course-learning-link" to={`/trainee/courses/${courseId}/learn`}>Open learning</Link> : null}
          {enrollment?.history?.length ? <div className="cc-course-history"><h3 className="cc-type-title">Status history</h3>{enrollment.history.map((item, index) => <p className="cc-type-caption" key={`${item.to}-${item.changedAt || index}`}>{statusLabels[item.to] || item.to} · {formatDate(item.changedAt)}</p>)}</div> : null}
        </Card>
      </div>
      <Link className="cc-auth-link cc-course-back-link" to="/trainee/courses">Back to courses</Link>
    </div>
  )
}

export default TraineeCourseDetailsPage
