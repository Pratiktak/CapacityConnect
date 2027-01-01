import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getTraineeAssessmentAttempts, getTraineeCourse, getTraineeCourseAssessments } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const formatDate = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const TraineeAssessmentsPage = () => {
  const { courseId } = useParams()
  const motionRef = useRef(null)
  const [course, setCourse] = useState(null)
  const [assessments, setAssessments] = useState([])
  const [attemptsByAssessment, setAttemptsByAssessment] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAssessments = useCallback(async () => {
    setIsLoading(true)
    setError('')
    setAttemptsByAssessment({})
    try {
      const [courseResponse, assessmentsResponse] = await Promise.all([getTraineeCourse(courseId), getTraineeCourseAssessments(courseId)])
      const nextAssessments = assessmentsResponse.data?.data || []
      const attemptEntries = await Promise.all(nextAssessments.map(async (assessment) => {
        try {
          const attemptsResponse = await getTraineeAssessmentAttempts(assessment._id)
          return [assessment._id, { attempts: attemptsResponse.data?.attempts || [], error: '' }]
        } catch (requestError) {
          return [assessment._id, { attempts: [], error: getApiErrorMessage(requestError) }]
        }
      }))
      setCourse(courseResponse.data?.data || null)
      setAssessments(nextAssessments)
      setAttemptsByAssessment(Object.fromEntries(attemptEntries))
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    loadAssessments()
  }, [courseId, loadAssessments])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course) })

  if (isLoading) return <LoadingState label="Loading assessments…" />
  if (error) return <ErrorState message={error} onRetry={loadAssessments} />
  if (!course) return <ErrorState message="This course is unavailable or is no longer published." />

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader title={course.title || 'Course assessments'} description="Review the assessments available for this course." breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course', to: `/trainee/courses/${courseId}` }, { label: 'Assessments' }]} />
      {assessments.length ? <div className="cc-assessment-list">{assessments.map((assessment) => {
        const attemptState = attemptsByAssessment[assessment._id] || { attempts: [], error: '' }
        const attempts = attemptState.attempts
        const activeAttempt = attempts.find((item) => item.status === 'in-progress')
        const scoredAttempts = attempts.filter((item) => typeof item.score === 'number')
        const bestAttempt = scoredAttempts.reduce((best, item) => (!best || item.score > best.score ? item : best), null)
        const latestAttempt = attempts[0]
        const usedAttempts = attempts.filter((item) => ['submitted', 'evaluated'].includes(item.status)).length
        const attemptsExhausted = usedAttempts >= assessment.maxAttempts
        const actionLabel = attemptState.error ? 'View results' : activeAttempt ? 'Resume' : attemptsExhausted ? 'View results' : latestAttempt ? 'Try again' : 'Start'

        return <Card key={assessment._id} className="cc-assessment-card cc-page-reveal">
          <div className="cc-assessment-card-heading">
            <div><h2 className="cc-type-heading-3">{assessment.title}</h2></div>
            <Badge tone={assessment.isRequired ? 'primary' : 'muted'}>{assessment.isRequired ? 'Required' : 'Optional'}</Badge>
          </div>
          {assessment.description ? <p className="cc-type-body-md">{assessment.description}</p> : null}
          <div className="cc-assessment-meta"><span>{assessment.questions?.length || 0} questions</span><span>{assessment.duration} minutes</span><span>{assessment.totalMarks} marks · pass at {assessment.passingMarks}</span>{assessment.dueDate ? <span>Due date set</span> : null}</div>
          <div className="cc-assessment-attempt-summary"><span>Best score: {bestAttempt ? `${bestAttempt.score}/${bestAttempt.totalMarks}` : '—'}</span><span>Last attempt: {latestAttempt ? `${formatDate(latestAttempt.submittedAt || latestAttempt.startedAt)} · ${latestAttempt.score != null ? `${latestAttempt.score}/${latestAttempt.totalMarks}` : '—'} · ${latestAttempt.isPassed ? 'Passed' : 'Not passed'}` : '—'}</span><span>Attempts used: {attemptState.error ? 'Unavailable' : `${usedAttempts}/${assessment.maxAttempts}`}</span></div>
          <Link className="cc-button-primary cc-assessment-action" to={`/trainee/courses/${courseId}/assessments/${assessment._id}`}>{actionLabel}</Link>
        </Card>
      })}</div> : <EmptyState title="No assessments available" description="There are no published assessments available for this course." />}
      <Link className="cc-auth-link cc-course-back-link" to={`/trainee/courses/${courseId}/learn`}>Back to learning</Link>
    </div>
  )
}

export default TraineeAssessmentsPage
