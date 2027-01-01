import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getTrainerCourseFeedback, getTrainerCourses } from '../../api/trainer.js'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const idOf = (value) => value?._id || value?.id || value
const formatDate = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}
const Rating = ({ label, value }) => <span className="cc-feedback-rating"><span className="cc-feedback-rating-label">{label}</span><span className="cc-feedback-stars" aria-hidden="true">{Array.from({ length: 5 }, (_, index) => index < Number(value) ? '★' : '☆').join('')}</span><span>{Number(value) || 0}/5</span></span>

const TrainerCourseFeedbackPage = () => {
  const { courseId } = useParams()
  const motionRef = useRef(null)
  const [state, setState] = useState({ loading: true, error: '', title: '', summary: {}, feedback: [] })
  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const [feedbackResponse, coursesResponse] = await Promise.all([getTrainerCourseFeedback(courseId), getTrainerCourses()])
      const courses = coursesResponse.data?.data || coursesResponse.data || []
      const course = courses.find((item) => String(idOf(item)) === String(courseId))
      setState({
        loading: false,
        error: '',
        title: course?.title || 'Course',
        summary: feedbackResponse.data?.summary || {},
        feedback: feedbackResponse.data?.data || [],
      })
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: getApiErrorMessage(error) }))
    }
  }, [courseId])
  useEffect(() => { load() }, [load])
  usePageMotion({ rootRef: motionRef, isReady: !state.loading && !state.error, replayOnReady: false })

  return <div ref={motionRef} className="cc-page-stack cc-feedback-page cc-trainer-feedback-page">
    <PageHeader title={state.title || 'Course feedback'} description="Trainee feedback and ratings for this course." actions={<Link className="cc-button-secondary" to={`/trainer/course/${courseId}`}>Back to course</Link>} />
    {state.loading ? <LoadingState label="Loading course feedback…" /> : null}
    {state.error ? <ErrorState message={state.error} onRetry={load} /> : null}
    {!state.loading && !state.error ? <>
      <section className="cc-feedback-section cc-trainer-feedback-summary-section">
        <h2 className="cc-type-heading-3">Feedback summary</h2>
        <Card className="cc-trainer-feedback-summary">
          <div className="cc-trainer-feedback-summary-grid">
            <div className="cc-trainer-feedback-metric"><span className="cc-type-caption">Responses</span><strong>{state.summary.totalFeedback ?? 0}</strong></div>
            <div className="cc-trainer-feedback-metric"><span className="cc-type-caption">Course average</span><strong>{state.summary.averageCourseRating ?? 0}<small>/5</small></strong></div>
            <div className="cc-trainer-feedback-metric"><span className="cc-type-caption">Trainer average</span><strong>{state.summary.averageTrainerRating ?? 0}<small>/5</small></strong></div>
          </div>
        </Card>
      </section>
      {state.feedback.length ? <section className="cc-feedback-section"><h2 className="cc-type-heading-3">Trainee feedback ({state.feedback.length})</h2><div className="cc-feedback-list">{state.feedback.map((item) => <Card className="cc-feedback-card cc-feedback-submitted-card cc-trainer-feedback-card" key={item._id}>
        <div className="cc-feedback-heading cc-trainer-feedback-heading"><div><h3 className="cc-type-heading-3">{item.trainee?.fullName || 'Trainee'}</h3><span className="cc-type-caption">Trainee response</span></div>{formatDate(item.createdAt) ? <span className="cc-type-caption">{formatDate(item.createdAt)}</span> : null}</div>
        <div className="cc-feedback-ratings"><Rating label="Course" value={item.courseRating} /><Rating label="Trainer" value={item.trainerRating} /></div>
        {item.comment ? <><div className="cc-feedback-divider" /><p className="cc-type-body-sm cc-feedback-comment-text">{item.comment}</p></> : null}
        {item.status ? <span className="cc-type-caption">Status: {item.status}</span> : null}
      </Card>)}</div></section> : <EmptyState title="No feedback yet." description="Trainee feedback for this course will appear here." />}
    </> : null}
  </div>
}

export default TrainerCourseFeedbackPage
