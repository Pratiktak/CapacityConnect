import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getMyEnrollments, getTraineeFeedback, submitTraineeFeedback } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const initialForm = { courseRating: '5', trainerRating: '5', comment: '' }

const Rating = ({ label, value }) => {
  const rating = Number(value) || 0

  return (
    <span className="cc-feedback-rating" role="img" aria-label={`${label} rating: ${rating} out of 5`}>
      <span className="cc-feedback-rating-label">{label}</span>
      <span className="cc-feedback-stars" aria-hidden="true">{Array.from({ length: 5 }, (_, index) => (index < rating ? '★' : '☆')).join('')}</span>
      <span aria-hidden="true">{rating}/5</span>
    </span>
  )
}

const TraineeFeedbackPage = () => {
  const motionRef = useRef(null)
  const [feedback, setFeedback] = useState([])
  const [completedEnrollments, setCompletedEnrollments] = useState([])
  const [forms, setForms] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedbackMessage, setFeedbackMessage] = useState({ error: '', success: '' })
  const [activeCourse, setActiveCourse] = useState('')

  const loadFeedback = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [feedbackResponse, enrollmentsResponse] = await Promise.all([getTraineeFeedback(), getMyEnrollments()])
      setFeedback(feedbackResponse.data?.data || [])
      setCompletedEnrollments((enrollmentsResponse.data?.enrollments || []).filter((item) => item.status === 'completed' && item.course?._id))
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { loadFeedback() }, [loadFeedback])

  const updateForm = (courseId, field, value) => setForms((current) => ({ ...current, [courseId]: { ...(current[courseId] || initialForm), [field]: value } }))

  const submit = async (courseId) => {
    const form = forms[courseId] || initialForm
    setActiveCourse(courseId)
    setFeedbackMessage({ error: '', success: '' })
    try {
      const response = await submitTraineeFeedback(courseId, { courseRating: Number(form.courseRating), trainerRating: Number(form.trainerRating), ...(form.comment.trim() ? { comment: form.comment.trim() } : {}) })
      setFeedbackMessage({ error: '', success: response.data?.message || 'Feedback submitted successfully.' })
      await loadFeedback()
    } catch (requestError) {
      setFeedbackMessage({ error: getApiErrorMessage(requestError), success: '' })
      await loadFeedback()
    } finally {
      setActiveCourse('')
    }
  }

  const feedbackCourseIds = new Set(feedback.map((item) => item.course?._id || item.course))

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error })

  return (
    <div ref={motionRef} className="cc-page-stack cc-feedback-page">
      <PageHeader title="Course feedback" description="Review your submitted feedback and share feedback after completing a course." actions={<Link className="cc-button-secondary cc-dashboard-action" to="/trainee/enrollments">My enrollments</Link>} />
      <div className="cc-page-reveal">
        {isLoading ? <LoadingState label="Loading feedback…" /> : null}
        {error ? <ErrorState message={error} onRetry={loadFeedback} /> : null}
        <FormFeedback error={feedbackMessage.error} success={feedbackMessage.success} />
        {feedback.length ? <section className="cc-feedback-section"><h2 className="cc-type-heading-3">Submitted feedback</h2><div className="cc-feedback-list">{feedback.map((item) => <Card className="cc-feedback-card" key={item._id}><div className="cc-feedback-heading"><div><h3 className="cc-type-heading-3">{item.course?.title || 'Course feedback'}</h3>{item.trainer?.fullName ? <p className="cc-type-caption">Trainer: {item.trainer.fullName}</p> : null}</div>{item.status && item.status !== 'visible' ? <Badge tone="muted">{item.status}</Badge> : null}</div><div className="cc-feedback-ratings"><Rating label="Course" value={item.courseRating} /><Rating label="Trainer" value={item.trainerRating} /></div>{item.comment ? <p className="cc-type-body-sm">{item.comment}</p> : null}</Card>)}</div></section> : null}
        {completedEnrollments.filter((enrollment) => !feedbackCourseIds.has(enrollment.course._id)).length ? <section className="cc-feedback-section"><h2 className="cc-type-heading-3">Completed courses awaiting feedback</h2><div className="cc-feedback-list">{completedEnrollments.filter((enrollment) => !feedbackCourseIds.has(enrollment.course._id)).map((enrollment) => { const form = forms[enrollment.course._id] || initialForm; return <Card className="cc-feedback-card" key={enrollment._id}><h3 className="cc-type-heading-3">{enrollment.course.title}</h3><div className="cc-feedback-form"><label className="cc-auth-field"><span className="cc-auth-label">Course rating</span><select className="cc-text-input" value={form.courseRating} onChange={(event) => updateForm(enrollment.course._id, 'courseRating', event.target.value)}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} / 5</option>)}</select></label><label className="cc-auth-field"><span className="cc-auth-label">Trainer rating</span><select className="cc-text-input" value={form.trainerRating} onChange={(event) => updateForm(enrollment.course._id, 'trainerRating', event.target.value)}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} / 5</option>)}</select></label><label className="cc-auth-field"><span className="cc-auth-label">Comment <span className="cc-type-caption">(optional, maximum 1000 characters)</span></span><textarea className="cc-text-input" maxLength="1000" rows="4" value={form.comment} onChange={(event) => updateForm(enrollment.course._id, 'comment', event.target.value)} /></label><Button disabled={activeCourse === enrollment.course._id} onClick={() => submit(enrollment.course._id)}>{activeCourse === enrollment.course._id ? 'Submitting…' : 'Submit feedback'}</Button></div></Card> })}</div></section> : null}
        {!isLoading && !error && !feedback.length && !completedEnrollments.length ? <EmptyState title="No feedback available" description="Feedback can be submitted after completing a course." /> : null}
      </div>
    </div>
  )
}

export default TraineeFeedbackPage
