import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client.js'
import { cancelEnrollment, getMyEnrollments, getTraineeCourse, getTraineeCourseProgress, getTraineeFeedback, requestCourseEnrollment } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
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

const formatDateTime = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const levelLabel = (value) => value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Not available'

const TraineeCourseDetailsPage = () => {
  const { courseId } = useParams()
  const motionRef = useRef(null)
  const [course, setCourse] = useState(null)
  const [enrollments, setEnrollments] = useState([])
  const [progress, setProgress] = useState(null)
  const [feedbackItems, setFeedbackItems] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState({ error: '', success: '' })
  const [confirmCancel, setConfirmCancel] = useState(false)

  const loadDetails = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [courseResponse, enrollmentsResponse] = await Promise.all([getTraineeCourse(courseId), getMyEnrollments()])
      const nextEnrollments = enrollmentsResponse.data?.enrollments || []
      const nextEnrollment = nextEnrollments.find((item) => item.course?._id === courseId || item.course === courseId)
      let nextProgress = null
      let nextFeedback = []

      if (['enrolled', 'completed'].includes(nextEnrollment?.status)) {
        try {
          const progressResponse = await getTraineeCourseProgress(courseId)
          nextProgress = progressResponse.data?.data || null
        } catch {
          nextProgress = null
        }
      }

      if (nextEnrollment?.status === 'completed') {
        try {
          const feedbackResponse = await getTraineeFeedback()
          nextFeedback = feedbackResponse.data?.data || []
        } catch {
          nextFeedback = []
        }
      }

      setCourse(courseResponse.data?.data || null)
      setEnrollments(nextEnrollments)
      setProgress(nextProgress)
      setFeedbackItems(nextFeedback)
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

  useEffect(() => {
    if (!feedback.success) return undefined
    const timeout = window.setTimeout(
      () => setFeedback((current) => ({ ...current, success: '' })),
      4000,
    )
    return () => window.clearTimeout(timeout)
  }, [feedback.success])

  const enrollment = useMemo(() => enrollments.find((item) => item.course?._id === courseId || item.course === courseId), [courseId, enrollments])
  const hasFeedback = useMemo(() => feedbackItems.some((item) => (item.course?._id || item.course) === courseId), [courseId, feedbackItems])

  const performEnrollmentAction = async () => {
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

  const handleEnrollmentAction = () => {
    if (enrollment?.status === 'pending') {
      setConfirmCancel(true)
      return
    }
    performEnrollmentAction()
  }

  if (isLoading) return <LoadingState label="Loading course details…" />
  if (error) return <ErrorState message={error} onRetry={loadDetails} />
  if (!course) return <ErrorState message="This course is unavailable or is no longer published." />

  const canRequest = !enrollment || ['rejected', 'cancelled'].includes(enrollment.status)
  const isPending = enrollment?.status === 'pending'
  const actionLabel = isPending ? 'Cancel enrollment request' : enrollment?.status === 'rejected' || enrollment?.status === 'cancelled' ? 'Request enrollment again' : 'Request enrollment'

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader title={course.title || 'Course details'} description={course.description || 'Course description unavailable.'} breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }]} />
      <div className="cc-course-detail-meta" aria-label="Course information">
        <span className="cc-type-body-sm"><strong>Level:</strong> {levelLabel(course.level)}</span>
        {typeof course.duration === 'number' ? <span className="cc-type-body-sm"><strong>Duration:</strong> {course.duration} hours</span> : null}
        {course.trainer?.fullName ? <span className="cc-type-body-sm"><strong>Trainer:</strong> {course.trainer.fullName}</span> : null}
      </div>
      <div className="cc-course-details-grid">
        <Card className="cc-course-enrollment-card cc-page-reveal">
          <h2 className="cc-type-heading-3">Enrollment</h2>
          {enrollment ? <div className="cc-course-current-status"><span className="cc-type-body-sm">Current status</span><Badge tone={statusTone[enrollment.status] || 'muted'}>{statusLabels[enrollment.status] || enrollment.status}</Badge></div> : <p className="cc-type-body-md">You have not requested enrollment in this course.</p>}
          {progress && typeof progress.completionPercentage === 'number' ? <div className="cc-course-progress"><div className="cc-course-progress-heading"><span className="cc-type-body-sm">Progress</span><strong className="cc-type-body-sm">{progress.completionPercentage}%</strong></div><div className="cc-course-progress-track" role="progressbar" aria-label="Course progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress.completionPercentage}><span style={{ width: `${Math.min(100, Math.max(0, progress.completionPercentage))}%` }} /></div></div> : null}
          <FormFeedback error={feedback.error} success={feedback.success} />
          {isPending ? <p className="cc-type-body-sm">Your enrollment request is awaiting review.</p> : null}
          {canRequest || isPending ? <Button variant={isPending ? 'secondary' : 'primary'} className={isPending ? 'cc-course-cancel-button' : ''} disabled={isSubmitting} onClick={handleEnrollmentAction}>{isSubmitting ? 'Updating…' : actionLabel}</Button> : null}
          {enrollment?.status === 'enrolled' ? <Link className="cc-button-primary cc-course-learning-link" to={`/trainee/courses/${courseId}/learn`}>Continue learning</Link> : null}
          {enrollment?.status === 'completed' ? <><div className="cc-course-completed-actions"><Link className="cc-button-primary cc-course-learning-link" to={`/trainee/courses/${courseId}/learn`}>Review course</Link><Link className="cc-button-secondary cc-course-learning-link" to="/trainee/certificates">View certificate</Link></div><div className="cc-course-feedback-action">{hasFeedback ? <span className="cc-type-body-sm">Feedback submitted</span> : <Link className="cc-button-secondary" to={`/trainee/feedback?courseId=${courseId}`}>Give feedback</Link>}</div></> : null}
          {enrollment?.history?.length ? <div className="cc-course-history"><h3 className="cc-type-title">Status history</h3>{[...enrollment.history].sort((left, right) => new Date(right.changedAt || 0) - new Date(left.changedAt || 0)).map((item, index) => <p className="cc-type-caption" key={`${item.to}-${item.changedAt || index}`}>{statusLabels[item.to] || item.to} · {formatDateTime(item.changedAt)}</p>)}</div> : null}
        </Card>
        <div className="cc-course-details-content">
          {!course.learningObjectives?.length && !course.prerequisites?.length ? <Card className="cc-course-detail-card cc-page-reveal"><p className="cc-type-body-md">No learning objectives or prerequisites added yet.</p></Card> : <>
            {course.learningObjectives?.length ? <Card className="cc-course-detail-card cc-page-reveal"><section className="cc-course-detail-section"><h2 className="cc-type-heading-3">Learning objectives</h2><ul className="cc-course-objective-list">{course.learningObjectives.map((item, index) => <li className="cc-type-body-md" key={`${item}-${index}`}><Check size={18} strokeWidth={2} aria-hidden="true" /><span>{item}</span></li>)}</ul></section></Card> : null}
            {course.prerequisites?.length ? <Card className="cc-course-detail-card cc-page-reveal"><section className="cc-course-detail-section"><h2 className="cc-type-heading-3">Prerequisites</h2><ul className="cc-course-prerequisite-list">{course.prerequisites.map((item, index) => <li className="cc-type-body-md" key={`${item}-${index}`}>{item}</li>)}</ul></section></Card> : null}
            {course.startDate || course.endDate ? <Card className="cc-course-detail-card cc-page-reveal"><section className="cc-course-detail-section"><h2 className="cc-type-heading-3">Schedule</h2><p className="cc-type-body-md">{formatDate(course.startDate)} – {formatDate(course.endDate)}</p></section></Card> : null}
          </>}
        </div>
      </div>
      <Link className="cc-auth-link cc-course-back-link" to="/trainee/courses">Back to courses</Link>
      <ConfirmDialog isOpen={confirmCancel} title="Cancel enrollment request?" message="Cancel your pending enrollment request for this course?" confirmLabel="Cancel request" submitting={isSubmitting} onConfirm={async () => { await performEnrollmentAction(); setConfirmCancel(false) }} onCancel={() => setConfirmCancel(false)} />
    </div>
  )
}

export default TraineeCourseDetailsPage
