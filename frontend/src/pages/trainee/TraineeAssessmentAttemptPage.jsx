import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client.js'
import {
  getTraineeAssessmentAttemptResult,
  getTraineeAssessmentAttempts,
  getTraineeCourse,
  getTraineeCourseAssessments,
  startTraineeAssessment,
  submitTraineeAssessment,
} from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const formatDate = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const answerStorageKey = (attemptId) => `assessment-attempt-${attemptId}-answers`

const TraineeAssessmentAttemptPage = () => {
  const { courseId, assessmentId } = useParams()
  const motionRef = useRef(null)
  const resultRef = useRef(null)
  const viewButtonRefs = useRef({})
  const answersRef = useRef({})
  const attemptRef = useRef(null)
  const isSubmittingRef = useRef(false)
  const autoSubmittedRef = useRef(false)
  const expiredHandledRef = useRef(false)
  const [course, setCourse] = useState(null)
  const [assessment, setAssessment] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [attempt, setAttempt] = useState(null)
  const [answers, setAnswers] = useState({})
  const [result, setResult] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isStarting, setIsStarting] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [now, setNow] = useState(Date.now())

  answersRef.current = answers
  attemptRef.current = attempt

  const loadPage = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [courseResponse, assessmentsResponse, attemptsResponse] = await Promise.all([getTraineeCourse(courseId), getTraineeCourseAssessments(courseId), getTraineeAssessmentAttempts(assessmentId)])
      const nextAssessment = (assessmentsResponse.data?.data || []).find((item) => item._id === assessmentId)
      setCourse(courseResponse.data?.data || null)
      setAssessment(nextAssessment || null)
      setAttempts(attemptsResponse.data?.attempts || [])
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [assessmentId, courseId])

  useEffect(() => { loadPage() }, [loadPage])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course && assessment) })

  const activeAttempt = useMemo(() => attempts.find((item) => item.status === 'in-progress'), [attempts])

  const readStoredAnswers = (attemptId) => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(answerStorageKey(attemptId)) || '{}')
      return stored && typeof stored === 'object' ? stored : {}
    } catch {
      return {}
    }
  }

  const clearStoredAnswers = (attemptId) => {
    if (attemptId) sessionStorage.removeItem(answerStorageKey(attemptId))
  }

  const start = async () => {
    setIsStarting(true)
    setActionError('')
    try {
      const response = await startTraineeAssessment(assessmentId)
      const startedAttempt = response.data?.attempt || null
      setAttempt(startedAttempt)
      setAnswers(startedAttempt ? readStoredAnswers(startedAttempt._id) : {})
      autoSubmittedRef.current = false
      expiredHandledRef.current = false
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

  const clearAnswer = (questionIndex) => {
    setAnswers((current) => {
      const next = { ...current }
      delete next[questionIndex]
      return next
    })
  }

  useEffect(() => {
    if (attempt?._id) sessionStorage.setItem(answerStorageKey(attempt._id), JSON.stringify(answers))
  }, [answers, attempt])

  const expiresAt = useMemo(() => {
    if (!attempt) return null
    if (attempt.expiresAt) return new Date(attempt.expiresAt).getTime()
    if (!attempt.startedAt) return null
    const durationExpiry = new Date(attempt.startedAt).getTime() + Number(attempt.duration || assessment?.duration || 0) * 60 * 1000
    const dueExpiry = assessment?.dueDate ? new Date(assessment.dueDate).getTime() : durationExpiry
    return Math.min(durationExpiry, Number.isNaN(dueExpiry) ? durationExpiry : dueExpiry)
  }, [assessment, attempt])

  const submitAttempt = useCallback(async (source = 'manual') => {
    const active = attemptRef.current
    if (!active || isSubmittingRef.current) return
    isSubmittingRef.current = true
    setIsSubmitting(true)
    setConfirmSubmit(false)
    setActionError('')
    const submittedAnswers = Object.entries(answersRef.current).map(([questionIndex, selectedOption]) => ({ questionIndex: Number(questionIndex), selectedOption: Number(selectedOption) }))
    try {
      const response = await submitTraineeAssessment(active._id, submittedAnswers)
      clearStoredAnswers(active._id)
      setResult(response.data?.result ? { attempt: response.data.result } : null)
      setAttempt(null)
      setAnswers({})
      await loadPage()
    } catch (requestError) {
      const message = getApiErrorMessage(requestError)
      if (/expired|due date|time limit|late/i.test(message) || (expiresAt && expiresAt <= Date.now())) {
        clearStoredAnswers(active._id)
        setActionError('The time expired.')
        expiredHandledRef.current = true
        setAttempt(null)
        setAnswers({})
      } else {
        setActionError(source === 'auto' ? `Auto-submit failed: ${message}` : message)
      }
      await loadPage()
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }, [expiresAt, loadPage])

  useEffect(() => {
    if (!attempt || !expiresAt) return undefined
    const update = () => {
      const currentNow = Date.now()
      setNow(currentNow)
      const remaining = expiresAt - currentNow
      if (remaining <= 5000 && remaining > -1000 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true
        submitAttempt('auto')
      }
    }
    update()
    const timer = window.setInterval(update, 250)
    return () => window.clearInterval(timer)
  }, [attempt, expiresAt, submitAttempt])

  useEffect(() => {
    if (!attempt || !expiresAt || expiresAt > Date.now() || expiredHandledRef.current) return
    expiredHandledRef.current = true
    clearStoredAnswers(attempt._id)
    setActionError('The time expired.')
  }, [attempt, expiresAt, now])

  useEffect(() => {
    if (!attempt) return undefined
    const warnBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const warnBeforeInternalNavigation = (event) => {
      if (!attempt || !event.target.closest('a')) return
      if (!window.confirm('Leave this assessment attempt? Your selected answers are saved for this attempt.')) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warnBeforeUnload)
    document.addEventListener('click', warnBeforeInternalNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload)
      document.removeEventListener('click', warnBeforeInternalNavigation, true)
    }
  }, [attempt])

  const viewResult = async (attemptId) => {
    setActionError('')
    try {
      const response = await getTraineeAssessmentAttemptResult(attemptId)
      setResult(response.data?.data || null)
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    }
  }

  const closeResult = useCallback(() => {
    const attemptId = result?.attempt?._id || result?.attemptId
    setResult(null)
    viewButtonRefs.current[attemptId]?.focus()
  }, [result])

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      resultRef.current.focus({ preventScroll: true })
    }
  }, [result])

  useEffect(() => {
    if (!result) return undefined
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      closeResult()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [closeResult, result])

  if (isLoading) return <LoadingState label="Loading assessment…" />
  if (error) return <ErrorState message={error} onRetry={loadPage} />
  if (!course || !assessment) return <ErrorState message="This assessment is unavailable or is no longer published." />

  const questionCount = attempt?.questions?.length || 0
  const unansweredCount = questionCount - Object.keys(answers).filter((index) => answers[index] !== undefined).length
  const latestResult = result?.attempt || result?.result || result
  const resultAssessment = result?.assessment
  const resultScore = latestResult?.score ?? 0
  const resultTotalMarks = resultAssessment?.totalMarks ?? latestResult?.totalMarks ?? 0
  const resultPassingMarks = resultAssessment?.passingMarks ?? latestResult?.passingMarks ?? 0
  const evaluatedAttempts = attempts.filter((item) => item.status === 'evaluated' && typeof item.score === 'number')
  const bestAttempt = evaluatedAttempts.reduce((best, item) => (!best || item.score > best.score ? item : best), null)
  const dueDatePassed = Boolean(assessment.dueDate && new Date(assessment.dueDate).getTime() <= Date.now())
  const completedAttemptCount = attempts.filter((item) => ['submitted', 'evaluated'].includes(item.status)).length
  const attemptsExhausted = completedAttemptCount >= assessment.maxAttempts
  const canStart = !dueDatePassed && !attemptsExhausted
  const startDisabledReason = dueDatePassed ? 'The due date has passed.' : attemptsExhausted ? 'Maximum attempts reached.' : ''
  const startLabel = activeAttempt ? 'Resume assessment' : attempts.length ? 'Try again' : 'Start assessment'
  const remainingSeconds = expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0
  const timerText = `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`
  const timerTone = remainingSeconds <= 30 ? 'danger' : remainingSeconds <= 120 ? 'warning' : 'normal'

  if (attempt) {
    return (
      <div ref={motionRef} className="cc-page-stack">
        <PageHeader eyebrow="Assessment" title={assessment.title} description={assessment.description || 'Complete the assessment using the available multiple-choice questions.'} breadcrumbs={[{ label: 'Courses', to: `/trainee/courses/${courseId}` }, { label: 'Assessments' }]} />
        {actionError ? <p className="cc-form-feedback-error" role="alert">{actionError}</p> : null}
        <div className={`cc-assessment-timer cc-assessment-timer--${timerTone}`} role="timer" aria-live="off">
          <strong>{timerText}</strong>
          <span>{Object.keys(answers).length} of {questionCount} answered</span>
        </div>
        <div className="cc-assessment-question-list">
          {attempt.questions.map((question, index) => (
            <fieldset className="cc-assessment-question" key={`${question.questionText}-${index}`}>
              <legend className="cc-type-title">{index + 1}. {question.questionText}</legend>
              {question.options.map((option, optionIndex) => (
                <label className="cc-assessment-option" key={`${option}-${optionIndex}`}>
                  <input type="radio" name={`question-${index}`} checked={answers[index] === optionIndex} onChange={() => selectAnswer(index, optionIndex)} />
                  <span>{option}</span>
                </label>
              ))}
              {answers[index] !== undefined ? <button className="cc-assessment-clear" type="button" onClick={() => clearAnswer(index)}>Clear</button> : null}
            </fieldset>
          ))}
        </div>
        <div className="cc-assessment-submit-row">
          <span className="cc-type-caption">Submit before the timer ends.</span>
          <Button disabled={isSubmitting} onClick={() => setConfirmSubmit(true)}>{isSubmitting ? 'Submitting…' : 'Submit assessment'}</Button>
        </div>
        <ConfirmDialog isOpen={confirmSubmit} title="Submit assessment?" message={`${unansweredCount} ${unansweredCount === 1 ? 'question is' : 'questions are'} unanswered. Submit now?`} confirmLabel="Submit assessment" onConfirm={() => submitAttempt('manual')} onCancel={() => setConfirmSubmit(false)} submitting={isSubmitting} />
      </div>
    )
  }

  const oldestAttemptsFirst = [...attempts].sort((a, b) => new Date(a.startedAt || 0) - new Date(b.startedAt || 0))

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader eyebrow="Assessment" title={assessment.title} description={assessment.description || 'Complete the assessment using the available multiple-choice questions.'} breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course', to: `/trainee/courses/${courseId}` }, { label: 'Assessments', to: `/trainee/courses/${courseId}/assessments` }, { label: assessment.title }]} />
      {actionError ? <p className="cc-form-feedback-error" role="alert">{actionError}</p> : null}
      <div className="cc-assessment-overview-grid">
        <Card className="cc-assessment-start-card cc-page-reveal"><h2 className="cc-type-heading-3">Your result</h2><div className="cc-assessment-result-summary"><span>Best score</span><strong>{bestAttempt ? `${bestAttempt.score}/${bestAttempt.totalMarks}` : '—'}</strong><span>Attempts used</span><strong>{completedAttemptCount}/{assessment.maxAttempts}</strong></div></Card>
        <Card className="cc-assessment-start-card cc-page-reveal"><h2 className="cc-type-heading-3">Attempt</h2><div className="cc-assessment-meta"><span>{assessment.questions?.length || 0} questions</span><span>{assessment.duration} minutes</span><span>Pass mark: {assessment.passingMarks}/{assessment.totalMarks}</span></div><Button disabled={isStarting || !canStart} onClick={start}>{isStarting ? 'Starting…' : startLabel}</Button>{startDisabledReason ? <p className="cc-type-caption">{startDisabledReason}</p> : null}</Card>
      </div>
      <Card className="cc-assessment-history cc-page-reveal">
        <h2 className="cc-type-heading-3">Attempt history</h2>
        {oldestAttemptsFirst.length ? (
          <div className="cc-assessment-history-table-wrap">
            <table className="cc-assessment-history-table">
              <thead><tr><th scope="col">#</th><th scope="col">Date</th><th scope="col">Score</th><th scope="col">Result</th><th scope="col">Action</th></tr></thead>
              <tbody>{oldestAttemptsFirst.map((item, index) => {
                const submitted = ['submitted', 'evaluated'].includes(item.status)
                let result
                if (item.status === 'expired') result = <Badge tone="warning">Expired</Badge>
                else if (item.status === 'in-progress') result = <Badge tone="muted">In progress</Badge>
                else if (item.status === 'evaluated') result = <Badge tone={item.isPassed ? 'success' : 'danger'}>{item.isPassed ? 'Passed' : 'Not passed'}</Badge>
                else if (item.status === 'submitted') result = <Badge tone="muted">Submitted</Badge>
                else result = <span>—</span>
                const score = item.status === 'expired'
                  ? <><span aria-hidden="true">—</span><span className="cc-visually-hidden">No score</span></>
                  : submitted && typeof item.score === 'number' ? `${item.score}/${item.totalMarks}` : '—'
                return <tr key={item._id}><td>{index + 1}</td><td>{formatDate(item.submittedAt || item.startedAt)}</td><td>{score}</td><td>{result}</td><td>{submitted ? <button ref={(node) => { if (node) viewButtonRefs.current[item._id] = node }} className="cc-button-secondary cc-assessment-history-action" type="button" onClick={() => viewResult(item._id)}>View result</button> : item.status === 'expired' ? <><span aria-hidden="true">—</span><span className="cc-visually-hidden">No score</span></> : <span>—</span>}</td></tr>
              })}</tbody>
            </table>
          </div>
        ) : <p className="cc-type-body-md">No attempts yet.</p>}
      </Card>
      {latestResult ? <div ref={resultRef} tabIndex="-1"><Card className="cc-assessment-result cc-page-reveal"><div className="cc-assessment-result-heading"><div className="cc-assessment-card-heading"><div><span className="cc-type-caption">Selected result</span><h2 className="cc-type-heading-3">{latestResult.isPassed ? 'Assessment passed' : 'Assessment submitted'}</h2></div><Badge tone={latestResult.isPassed ? 'success' : 'danger'}>{latestResult.isPassed ? 'Passed' : 'Not passed'}</Badge></div><Button variant="utility" className="cc-assessment-close-result" aria-label="Close result" onClick={closeResult}><X size={18} aria-hidden="true" /></Button></div><p className="cc-type-body-md">Score: {resultScore}/{resultTotalMarks} · Passing marks: {resultPassingMarks}</p><p className="cc-type-caption">Submitted: {formatDate(latestResult.submittedAt)}</p>{resultAssessment && result?.correctAnswersRevealed ? <div className="cc-assessment-review"><h3 className="cc-type-title">Answer review</h3>{resultAssessment.questions.map((question, index) => <p className="cc-type-body-sm" key={`${question.questionText}-${index}`}>{index + 1}. Correct option: {question.options?.[question.correctAnswer] || 'Not available'}</p>)}</div> : null}</Card></div> : null}
      <Link className="cc-auth-link cc-course-back-link" to={`/trainee/courses/${courseId}/assessments`}>Back to assessments</Link>
    </div>
  )
}

export default TraineeAssessmentAttemptPage
