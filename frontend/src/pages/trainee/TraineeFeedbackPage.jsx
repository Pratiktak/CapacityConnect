import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getMyEnrollments, getTraineeFeedback, submitTraineeFeedback } from '../../api/trainee.js'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const initialForm = { courseRating: '', trainerRating: '', comment: '' }

const formatSubmittedDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const StarRating = ({ courseId, name, label, value, onChange }) => (
  <fieldset className="cc-feedback-rating-picker">
    <legend className="cc-auth-label">{label}</legend>
    <div className="cc-feedback-rating-picker-row">
      <div className="cc-feedback-stars-input">
        {[1, 2, 3, 4, 5].map((rating) => (
          <label className="cc-feedback-star-option" key={rating}>
            <input
              type="radio"
              name={`${courseId}-${name}`}
              value={rating}
              checked={Number(value) === rating}
              onChange={() => onChange(String(rating))}
              aria-label={`${rating} out of 5`}
            />
            <span aria-hidden="true" className={Number(value) >= rating ? 'is-selected' : ''}>★</span>
          </label>
        ))}
      </div>
      <span className="cc-feedback-rating-value">{value ? `${value} out of 5` : 'Not rated'}</span>
    </div>
  </fieldset>
)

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
  const [searchParams] = useSearchParams()
  const requestedCourseId = searchParams.get('courseId')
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

  useEffect(() => {
    if (!feedbackMessage.success) return undefined
    const timer = window.setTimeout(() => {
      setFeedbackMessage((current) => ({ ...current, success: '' }))
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [feedbackMessage.success])

  const updateForm = (courseId, field, value) => setForms((current) => ({ ...current, [courseId]: { ...(current[courseId] || initialForm), [field]: value } }))

  const submit = async (courseId) => {
    const form = forms[courseId] || initialForm
    setActiveCourse(courseId)
    setFeedbackMessage({ error: '', success: '' })
    try {
      const response = await submitTraineeFeedback(courseId, { courseRating: Number(form.courseRating), trainerRating: Number(form.trainerRating), ...(form.comment.trim() ? { comment: form.comment.trim() } : {}) })
      setFeedbackMessage({ error: '', success: response.data?.message || 'Feedback submitted successfully.' })
      await loadFeedback()
      setForms((current) => {
        const next = { ...current }
        delete next[courseId]
        return next
      })
    } catch (requestError) {
      setFeedbackMessage({ error: getApiErrorMessage(requestError), success: '' })
      await loadFeedback()
    } finally {
      setActiveCourse('')
    }
  }

  const feedbackCourseIds = new Set(feedback.map((item) => item.course?._id || item.course))
  const pendingFeedbackEnrollments = completedEnrollments.filter((enrollment) => !feedbackCourseIds.has(enrollment.course._id))
  const orderedPendingFeedbackEnrollments = [...pendingFeedbackEnrollments].sort((first, second) => {
    if (first.course._id === requestedCourseId) return -1
    if (second.course._id === requestedCourseId) return 1
    return 0
  })

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error, replayOnReady: false })

  return (
    <div ref={motionRef} className="cc-page-stack cc-feedback-page">
      <PageHeader title="Course feedback" description="Review your submitted feedback and share feedback after completing a course." actions={<Link className="cc-button-secondary cc-feedback-enrollments-link" to="/trainee/enrollments">My enrollments</Link>} />
      <div className="cc-feedback-page-content cc-page-reveal">
        {isLoading ? <LoadingState label="Loading feedback…" /> : null}
        {error ? <ErrorState message={error} onRetry={loadFeedback} /> : null}
        <FormFeedback error={feedbackMessage.error} success={feedbackMessage.success} />
        {!isLoading && !error && orderedPendingFeedbackEnrollments.length ? <section className="cc-feedback-section"><h2 className="cc-type-heading-3">Completed courses awaiting feedback</h2><div className="cc-feedback-list">{orderedPendingFeedbackEnrollments.map((enrollment) => {
          const form = forms[enrollment.course._id] || initialForm
          const canSubmit = Boolean(form.courseRating && form.trainerRating)
          return (
            <Card className={`cc-feedback-card ${enrollment.course._id === requestedCourseId ? 'is-requested' : ''}`} key={enrollment._id}>
              <h3 className="cc-type-heading-3">{enrollment.course.title}</h3>
              <form className="cc-feedback-form" onSubmit={(event) => { event.preventDefault(); if (canSubmit) submit(enrollment.course._id) }}>
                <div className="cc-feedback-rating-columns">
                  <StarRating courseId={enrollment.course._id} name="courseRating" label="Course rating" value={form.courseRating} onChange={(value) => updateForm(enrollment.course._id, 'courseRating', value)} />
                  <StarRating courseId={enrollment.course._id} name="trainerRating" label="Trainer rating" value={form.trainerRating} onChange={(value) => updateForm(enrollment.course._id, 'trainerRating', value)} />
                </div>
                <label className="cc-auth-field cc-feedback-comment">
                  <span className="cc-auth-label">Comment <span className="cc-type-caption">(optional)</span></span>
                  <textarea className="cc-text-input" maxLength={1000} rows="4" value={form.comment} onChange={(event) => updateForm(enrollment.course._id, 'comment', event.target.value)} />
                  <span className="cc-feedback-comment-count" aria-live="polite">{form.comment.length}/1000</span>
                </label>
                <div className="cc-feedback-submit-row">
                  <Button type="submit" disabled={!canSubmit || activeCourse === enrollment.course._id}>{activeCourse === enrollment.course._id ? 'Submitting…' : 'Submit feedback'}</Button>
                </div>
              </form>
            </Card>
          )
        })}</div></section> : null}
        {!isLoading && !error && feedback.length ? (
          <section className="cc-feedback-section">
            <h2 className="cc-type-heading-3">Submitted feedback ({feedback.length})</h2>
            <div className="cc-feedback-list">
              {feedback.map((item) => {
                const submittedDate = formatSubmittedDate(item.submittedAt || item.createdAt)
                return (
                  <Card className="cc-feedback-card cc-feedback-submitted-card" key={item._id}>
                    <div className="cc-feedback-heading">
                      <h3 className="cc-type-heading-3">{item.course?.title || 'Course feedback'}</h3>
                      {submittedDate ? <span className="cc-type-caption">{submittedDate}</span> : null}
                    </div>
                    {item.trainer?.fullName ? <p className="cc-type-caption cc-feedback-trainer">Trainer: {item.trainer.fullName}</p> : null}
                    <div className="cc-feedback-ratings"><Rating label="Course" value={item.courseRating} /><Rating label="Trainer" value={item.trainerRating} /></div>
                    {item.comment ? <><div className="cc-feedback-divider" /><p className="cc-type-body-sm cc-feedback-comment-text">{item.comment}</p></> : null}
                  </Card>
                )
              })}
            </div>
          </section>
        ) : null}
        {!isLoading && !error && !feedback.length && !orderedPendingFeedbackEnrollments.length ? (
          <section className="cc-feedback-empty">
            <div className="cc-state cc-empty-state">
              <p className="cc-type-title">No feedback yet.</p>
              <p className="cc-type-body-sm">Explore courses and complete a course to share feedback.</p>
              <Link className="cc-button-primary cc-feedback-enrollments-link" to="/trainee/courses">Browse courses</Link>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}

export default TraineeFeedbackPage
