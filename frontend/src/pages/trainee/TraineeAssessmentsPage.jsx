import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getTraineeCourse, getTraineeCourseAssessments, getTraineeAssessmentAttempts } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const statusTone = { evaluated: 'success', 'in-progress': 'primary', expired: 'danger', submitted: 'muted' }

const formatDate = (value) => {
  if (!value) return 'Not set'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not set' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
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
    try {
      const [courseResponse, assessmentsResponse] = await Promise.all([getTraineeCourse(courseId), getTraineeCourseAssessments(courseId)])
      const nextAssessments = assessmentsResponse.data?.data || []
      const attemptResponses = await Promise.all(nextAssessments.map((assessment) => getTraineeAssessmentAttempts(assessment._id)))
      setCourse(courseResponse.data?.data || null)
      setAssessments(nextAssessments)
      setAttemptsByAssessment(Object.fromEntries(nextAssessments.map((assessment, index) => [assessment._id, attemptResponses[index].data?.attempts || []])))
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => { loadAssessments() }, [loadAssessments])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course) })

  if (isLoading) return <LoadingState label="Loading assessments…" />
  if (error) return <ErrorState message={error} onRetry={loadAssessments} />
  if (!course) return <ErrorState message="This course is unavailable or is no longer published." />

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader eyebrow="Assessments" title={course.title || 'Course assessments'} description="Review available assessments and your attempt history." breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course', to: `/trainee/courses/${courseId}` }, { label: 'Assessments' }]} />
      {assessments.length ? <div className="cc-assessment-list">{assessments.map((assessment) => { const attempts = attemptsByAssessment[assessment._id] || []; const activeAttempt = attempts.find((attempt) => attempt.status === 'in-progress'); const latestAttempt = attempts[0]; const canStart = Boolean(activeAttempt) || attempts.filter((attempt) => ['submitted', 'evaluated'].includes(attempt.status)).length < assessment.maxAttempts; return <Card key={assessment._id} className="cc-assessment-card cc-page-reveal"><div className="cc-assessment-card-heading"><div><span className="cc-type-eyebrow cc-page-eyebrow">{assessment.module ? 'Module assessment' : 'Course assessment'}</span><h2 className="cc-type-heading-3">{assessment.title}</h2></div><Badge tone={assessment.isRequired ? 'primary' : 'muted'}>{assessment.isRequired ? 'Required' : 'Optional'}</Badge></div>{assessment.description ? <p className="cc-type-body-md">{assessment.description}</p> : null}<div className="cc-assessment-meta"><span>{assessment.questions?.length || 0} questions</span><span>{assessment.duration} minutes</span><span>{assessment.totalMarks} marks · pass at {assessment.passingMarks}</span><span>Due: {formatDate(assessment.dueDate)}</span></div>{latestAttempt ? <div className="cc-assessment-attempt-summary"><span className="cc-type-body-sm">Latest attempt</span><Badge tone={statusTone[latestAttempt.status] || 'muted'}>{latestAttempt.status}</Badge>{typeof latestAttempt.score === 'number' && latestAttempt.status === 'evaluated' ? <span className="cc-type-body-sm">{latestAttempt.score}/{latestAttempt.totalMarks} · {latestAttempt.isPassed ? 'Passed' : 'Not passed'}</span> : null}<span className="cc-type-caption">{attempts.length}/{assessment.maxAttempts} attempts used</span></div> : <p className="cc-type-caption">No attempts yet · maximum {assessment.maxAttempts}</p>}{canStart ? <Link className="cc-button-primary cc-assessment-action" to={`/trainee/courses/${courseId}/assessments/${assessment._id}`}>{activeAttempt ? 'Resume assessment' : latestAttempt ? 'Try assessment again' : 'Start assessment'}</Link> : <p className="cc-type-caption">Maximum attempts reached.</p>}</Card> })}</div> : <EmptyState title="No assessments available" description="There are no published assessments available for this course." />}
      <Link className="cc-auth-link cc-course-back-link" to={`/trainee/courses/${courseId}/learn`}>Back to learning</Link>
    </div>
  )
}

export default TraineeAssessmentsPage
