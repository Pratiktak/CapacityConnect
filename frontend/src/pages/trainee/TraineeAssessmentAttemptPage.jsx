import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import {
  getTraineeAssessmentAttemptResult,
  getTraineeAssessmentAttempts,
  getTraineeCourse,
  getTraineeCourseAssessments,
  getTraineeCourseProgress,
  startTraineeAssessment,
  submitTraineeAssessment,
} from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const formatDate = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const TraineeAssessmentAttemptPage = () => {
  const { courseId, assessmentId } = useParams()
  const motionRef = useRef(null)
  const [course, setCourse] = useState(null)
  const [assessment, setAssessment] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [progress, setProgress] = useState(null)
  const [attempt, setAttempt] = useState(null)
  const [answers, setAnswers] = useState({})
  const [result, setResult] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isStarting, setIsStarting] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  const loadPage = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [courseResponse, assessmentsResponse, attemptsResponse, progressResponse] = await Promise.all([getTraineeCourse(courseId), getTraineeCourseAssessments(courseId), getTraineeAssessmentAttempts(assessmentId), getTraineeCourseProgress(courseId)])
      const nextAssessment = (assessmentsResponse.data?.data || []).find((item) => item._id === assessmentId)
      setCourse(courseResponse.data?.data || null)
      setAssessment(nextAssessment || null)
      setAttempts(attemptsResponse.data?.attempts || [])
      setProgress(progressResponse.data?.data || null)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [assessmentId, courseId])

  useEffect(() => { loadPage() }, [loadPage])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course && assessment) })

  const activeAttempt = useMemo(() => attempts.find((item) => item.status === 'in-progress'), [attempts])

  const start = async () => {
    setIsStarting(true)
    setActionError('')
    try {
      const response = await startTraineeAssessment(assessmentId)
      setAttempt(response.data?.attempt || null)
      setAnswers({})
      await loadPage()
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
      await loadPage()
    } finally {
      setIsStarting(false)
    }
  }

  const selectAnswer = (questionIndex, selectedOption) => {
    setAnswers((current) => ({ ...current, [questionIndex]: selectedOption }))
  }

  const submit = async () => {
    if (!attempt || isSubmitting) return
    setIsSubmitting(true)
    setActionError('')
    const submittedAnswers = Object.entries(answers).map(([questionIndex, selectedOption]) => ({ questionIndex: Number(questionIndex), selectedOption: Number(selectedOption) }))
    try {
      const response = await submitTraineeAssessment(attempt._id, submittedAnswers)
      setResult(response.data?.result || null)
      setAttempt(null)
      await loadPage()
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
      await loadPage()
    } finally {
      setIsSubmitting(false)
    }
  }

  const viewResult = async (attemptId) => {
    setActionError('')
    try {
      const response = await getTraineeAssessmentAttemptResult(attemptId)
      setResult(response.data?.data || null)
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    }
  }

  if (isLoading) return <LoadingState label="Loading assessment…" />
  if (error) return <ErrorState message={error} onRetry={loadPage} />
  if (!course || !assessment) return <ErrorState message="This assessment is unavailable or is no longer published." />

  const questionCount = attempt?.questions?.length || 0
  const canSubmit = Boolean(attempt) && Object.keys(answers).length > 0
  const latestResult = result?.result || result
  const resultAssessment = result?.assessment

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader eyebrow="Assessment" title={assessment.title} description={assessment.description || 'Complete the assessment using the available multiple-choice questions.'} breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course', to: `/trainee/courses/${courseId}` }, { label: 'Assessments', to: `/trainee/courses/${courseId}/assessments` }, { label: assessment.title }]} />
      {actionError ? <p className="cc-form-feedback-error" role="alert">{actionError}</p> : null}
      {progress ? <Card className="cc-assessment-progress cc-page-reveal"><span className="cc-type-caption">Course progress refreshed</span><strong className="cc-type-heading-3">{progress.completionPercentage ?? 0}% complete</strong><span className="cc-type-caption">{progress.completedTopics ?? 0} of {progress.totalTopics ?? 0} topics completed</span></Card> : null}
      {latestResult ? <Card className="cc-assessment-result cc-page-reveal"><div className="cc-assessment-card-heading"><div><span className="cc-type-caption">Submission result</span><h2 className="cc-type-heading-3">{latestResult.isPassed ? 'Assessment passed' : 'Assessment submitted'}</h2></div><Badge tone={latestResult.isPassed ? 'success' : 'danger'}>{latestResult.isPassed ? 'Passed' : 'Not passed'}</Badge></div><p className="cc-type-body-md">Score: {latestResult.score}/{latestResult.totalMarks} · Passing marks: {latestResult.passingMarks}</p><p className="cc-type-caption">Submitted: {formatDate(latestResult.submittedAt)}</p>{resultAssessment && result?.correctAnswersRevealed ? <div className="cc-assessment-review"><h3 className="cc-type-title">Answer review</h3>{resultAssessment.questions.map((question, index) => <p className="cc-type-body-sm" key={`${question.questionText}-${index}`}>{index + 1}. Correct option: {question.options?.[question.correctAnswer] || 'Not available'}</p>)}</div> : null}</Card> : null}
      {!attempt ? <Card className="cc-assessment-start-card cc-page-reveal"><div className="cc-assessment-meta"><span>{assessment.questions?.length || 0} questions</span><span>{assessment.duration} minutes</span><span>{assessment.totalMarks} marks · pass at {assessment.passingMarks}</span><span>Started attempts: {attempts.length}/{assessment.maxAttempts}</span></div><p className="cc-type-body-md">The server enforces the time limit, due date, enrollment access, and maximum attempts. You may resume an existing in-progress attempt.</p><Button disabled={isStarting || (!activeAttempt && attempts.filter((item) => ['submitted', 'evaluated'].includes(item.status)).length >= assessment.maxAttempts)} onClick={start}>{isStarting ? 'Starting…' : activeAttempt ? 'Resume assessment' : 'Start assessment'}</Button></Card> : null}
      {attempt ? <Card className="cc-assessment-attempt-card cc-page-reveal"><div className="cc-assessment-attempt-heading"><div><span className="cc-type-caption">Attempt in progress</span><h2 className="cc-type-heading-3">Answer each question</h2></div><Badge tone="primary">{questionCount} questions</Badge></div><p className="cc-type-caption">Started: {formatDate(attempt.startedAt)} · The backend will reject submissions after the configured duration or due date.</p><div className="cc-assessment-question-list">{attempt.questions.map((question, index) => <fieldset className="cc-assessment-question" key={`${question.questionText}-${index}`}><legend className="cc-type-title">{index + 1}. {question.questionText}</legend>{question.options.map((option, optionIndex) => <label className="cc-assessment-option" key={`${option}-${optionIndex}`}><input type="radio" name={`question-${index}`} checked={answers[index] === optionIndex} onChange={() => selectAnswer(index, optionIndex)} /><span>{option}</span></label>)}</fieldset>)}</div><div className="cc-assessment-submit-row"><span className="cc-type-caption">{Object.keys(answers).length} of {questionCount} answered</span><Button disabled={!canSubmit || isSubmitting} onClick={submit}>{isSubmitting ? 'Submitting…' : 'Submit assessment'}</Button></div></Card> : null}
      <Card className="cc-assessment-history cc-page-reveal"><h2 className="cc-type-heading-3">Attempt history</h2>{attempts.length ? <div className="cc-assessment-history-list">{attempts.map((item) => <div className="cc-assessment-history-item" key={item._id}><div><strong>{item.status}</strong><span className="cc-type-caption">Started {formatDate(item.startedAt)}{item.submittedAt ? ` · Submitted ${formatDate(item.submittedAt)}` : ''}</span></div><div>{typeof item.score === 'number' && item.status === 'evaluated' ? <span className="cc-type-body-sm">{item.score}/{item.totalMarks} · {item.isPassed ? 'Passed' : 'Not passed'}</span> : null}{item.status !== 'in-progress' ? <Button variant="secondary" onClick={() => viewResult(item._id)}>View result</Button> : null}</div></div>)}</div> : <p className="cc-type-body-md">No attempts yet.</p>}</Card>
      <Link className="cc-auth-link cc-course-back-link" to={`/trainee/courses/${courseId}/assessments`}>Back to assessments</Link>
    </div>
  )
}

export default TraineeAssessmentAttemptPage
