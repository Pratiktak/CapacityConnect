import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getApiErrorMessage,
} from '../../api/client.js'
import {
  getTraineeDashboard,
  getMyEnrollments,
  getTraineeAllCourseProgress,
} from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const initialDashboard = {
  totalCourses: 0,
  completedCourses: 0,
  coursesInProgress: 0,
  averageProgress: 0,
  recentAssessments: [],
  recentCourses: [],
}

const formatDate = (value) => {
  if (!value) return 'Not available'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const formatDateTime = (value) => {
  if (!value) return 'Not available'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const getProgress = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

const TraineeDashboardPage = () => {
  const motionRef = useRef(null)
  const [dashboard, setDashboard] = useState(null)
  const [enrollments, setEnrollments] = useState(null)
  const [courseProgress, setCourseProgress] = useState(null)

  const [loading, setLoading] = useState({
    dashboard: true,
    enrollments: true,
    progress: true,
  })

  const [errors, setErrors] = useState({
    dashboard: '',
    enrollments: '',
    progress: '',
  })

  const loadDashboard = useCallback(async () => {
    setLoading((current) => ({ ...current, dashboard: true }))
    setErrors((current) => ({ ...current, dashboard: '' }))

    try {
      const response = await getTraineeDashboard()
      setDashboard(response.data?.data || initialDashboard)
    } catch (requestError) {
      setErrors((current) => ({
        ...current,
        dashboard: getApiErrorMessage(requestError),
      }))
    } finally {
      setLoading((current) => ({ ...current, dashboard: false }))
    }
  }, [])

  const loadEnrollments = useCallback(async () => {
    setLoading((current) => ({ ...current, enrollments: true }))
    setErrors((current) => ({ ...current, enrollments: '' }))

    try {
      const response = await getMyEnrollments()
      setEnrollments(
        Array.isArray(response.data?.enrollments)
          ? response.data.enrollments
          : [],
      )
    } catch (requestError) {
      setErrors((current) => ({
        ...current,
        enrollments: getApiErrorMessage(requestError),
      }))
    } finally {
      setLoading((current) => ({ ...current, enrollments: false }))
    }
  }, [])

  const loadCourseProgress = useCallback(async () => {
    setLoading((current) => ({ ...current, progress: true }))
    setErrors((current) => ({ ...current, progress: '' }))

    try {
      const response = await getTraineeAllCourseProgress()
      setCourseProgress(
        Array.isArray(response.data?.data) ? response.data.data : [],
      )
    } catch (requestError) {
      setErrors((current) => ({
        ...current,
        progress: getApiErrorMessage(requestError),
      }))
    } finally {
      setLoading((current) => ({ ...current, progress: false }))
    }
  }, [])

  useEffect(() => {
    loadDashboard()
    loadEnrollments()
    loadCourseProgress()
  }, [loadDashboard, loadEnrollments, loadCourseProgress])

  const data = dashboard || initialDashboard

  const myCourses = useMemo(
    () => (courseProgress || []).filter((item) => item?.course?._id),
    [courseProgress],
  )

  const enrolledCourses = useMemo(
    () => myCourses.filter((item) => item.enrollmentStatus === 'enrolled'),
    [myCourses],
  )

  const continueLearningCourse = useMemo(() => {
    if (!enrolledCourses.length) return null

    return [...enrolledCourses]
      .filter((item) => (
        getProgress(item.completionPercentage) < 100
      ))
      .sort((a, b) => (
        new Date(b.lastAccessedAt || 0).getTime() -
        new Date(a.lastAccessedAt || 0).getTime()
      ))[0] || null
  }, [enrolledCourses])

  const fallbackEnrolledCourse = useMemo(
    () => [...enrolledCourses].sort((a, b) => (
      new Date(b.lastAccessedAt || 0).getTime() -
      new Date(a.lastAccessedAt || 0).getTime()
    ))[0] || null,
    [enrolledCourses],
  )

  const allCoursesCompleted = Boolean(myCourses.length && !enrolledCourses.length)
  const visibleCourses = myCourses.slice(0, 6)
  const hasMoreCourses = myCourses.length > visibleCourses.length

  const enrollmentRequests = useMemo(
    () => (enrollments || []).filter((item) => (
      ['pending', 'rejected'].includes(item.status)
    )),
    [enrollments],
  )

  const recentAssessments = useMemo(
    () => [...(data.recentAssessments || [])]
      .sort((first, second) => {
        const firstDate = new Date(first.submittedAt || first.startedAt || first.createdAt || 0).getTime()
        const secondDate = new Date(second.submittedAt || second.startedAt || second.createdAt || 0).getTime()
        return secondDate - firstDate
      })
      .slice(0, 3),
    [data.recentAssessments],
  )

  const getAssessmentStatus = (attempt) => {
    if (attempt.status === 'evaluated') {
      return attempt.isPassed ? 'Passed' : 'Not passed'
    }
    if (attempt.status === 'in-progress') return 'In progress'
    if (attempt.status === 'submitted') return 'Submitted'
    if (attempt.status === 'expired') return 'Expired'
    return 'In progress'
  }

  const isNewTrainee = (
    enrollments !== null &&
    courseProgress !== null &&
    !errors.enrollments &&
    !errors.progress &&
    enrollments.length === 0 &&
    courseProgress.length === 0
  )

  const hasApprovedEnrollment = myCourses.length > 0
  const pendingEnrollmentRequests = (enrollments || []).filter((item) => item.status === 'pending')
  const isAwaitingApproval = (
    enrollments !== null &&
    courseProgress !== null &&
    !errors.enrollments &&
    !errors.progress &&
    pendingEnrollmentRequests.length > 0 &&
    !hasApprovedEnrollment
  )

  usePageMotion({
    rootRef: motionRef,
    isReady: !loading.dashboard && !loading.progress && !errors.dashboard && !errors.progress && !isNewTrainee && !isAwaitingApproval,
    spotlightKey: myCourses.map((item) => item.course._id).join('|'),
  })

  return (
    <div ref={motionRef} className="cc-page-stack cc-trainee-dashboard">
      <PageHeader
        title="Your learning overview"
        description="Track your courses, continue learning and review your assessment results."
        actions={
          <Link
            className="cc-button-secondary cc-dashboard-action"
            to="/trainee/profile"
          >
            View profile
          </Link>
        }
      />

      {isNewTrainee ? (
        <Card className="cc-trainee-welcome">
          <h2 className="cc-type-heading-2">You haven't enrolled yet</h2>
          <p className="cc-type-body-md">
            Explore available courses and find a learning path that matches your goals.
          </p>
          <div>
            <Link className="cc-button-primary cc-dashboard-action" to="/trainee/courses">
              Browse courses
            </Link>
          </div>
        </Card>
      ) : (
        <>
          {errors.dashboard ? (
            <ErrorState message={errors.dashboard} onRetry={loadDashboard} />
          ) : null}

          {isAwaitingApproval ? (
            <Card className="cc-trainee-awaiting-approval">
              <h2 className="cc-type-heading-3">Your enrollment requests are awaiting approval</h2>
              <p className="cc-type-body-md">
                You will be able to start learning here after a request is approved.
              </p>
            </Card>
          ) : null}

          {!isAwaitingApproval && loading.dashboard ? (
            <LoadingState label="Loading your learning summary…" />
          ) : !isAwaitingApproval && !errors.dashboard ? (
            <section className="cc-dashboard-stat-grid cc-page-reveal" aria-label="Learning summary">
              <Card>
                <span className="cc-type-caption cc-dashboard-stat-label">Total courses</span>
                <strong className="cc-type-display-2" data-motion-count={data.totalCourses}>{data.totalCourses}</strong>
              </Card>
              <Card>
                <span className="cc-type-caption cc-dashboard-stat-label">In progress</span>
                <strong className="cc-type-display-2" data-motion-count={data.coursesInProgress}>{data.coursesInProgress}</strong>
              </Card>
              <Card>
                <span className="cc-type-caption cc-dashboard-stat-label">Completed</span>
                <strong className="cc-type-display-2" data-motion-count={data.completedCourses}>{data.completedCourses}</strong>
              </Card>
              <Card>
                <span className="cc-type-caption cc-dashboard-stat-label">Average progress</span>
                <strong className="cc-type-display-2" data-motion-count={data.averageProgress} data-motion-suffix="%">{data.averageProgress}%</strong>
              </Card>
            </section>
          ) : null}

          <section className="cc-trainee-section" aria-labelledby="continue-learning-title">
            <div className="cc-dashboard-card-header">
              <div>
                <h2 id="continue-learning-title" className="cc-type-heading-3">
                  Continue learning
                </h2>
              </div>
            </div>

            {loading.progress ? (
              <LoadingState label="Finding your recent course…" />
            ) : errors.progress ? (
              <ErrorState message={errors.progress} onRetry={loadCourseProgress} />
            ) : continueLearningCourse ? (
              <Card className="cc-trainee-continue-card cc-page-reveal">
                <div className="cc-trainee-continue-content">
                  <div>
                    <h3 className="cc-type-heading-3">
                      {continueLearningCourse.course.title}
                    </h3>
                    <p className="cc-type-body-sm cc-trainee-muted">
                      {continueLearningCourse.course.description || 'Continue making progress in this course.'}
                    </p>
                    <p className="cc-type-caption cc-trainee-muted">
                      Last accessed: {formatDate(continueLearningCourse.lastAccessedAt)}
                    </p>
                  </div>

                  <Badge tone="primary">
                    {getProgress(continueLearningCourse.completionPercentage)}% complete
                  </Badge>
                </div>

                <div
                  className="cc-trainee-progress-track"
                  role="progressbar"
                  aria-label={`Course progress: ${continueLearningCourse.course.title}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={getProgress(continueLearningCourse.completionPercentage)}
                >
                  <span
                    data-motion-progress={getProgress(continueLearningCourse.completionPercentage)}
                    style={{
                      width: `${getProgress(continueLearningCourse.completionPercentage)}%`,
                    }}
                  />
                </div>

                <div>
                  <Link
                    className="cc-button-primary cc-dashboard-action"
                    to={`/trainee/courses/${continueLearningCourse.course._id}/learn`}
                  >
                    Resume course
                  </Link>
                </div>
              </Card>
            ) : fallbackEnrolledCourse || allCoursesCompleted ? (
              <Card className="cc-trainee-continue-card cc-trainee-caught-up-row">
                <div>
                  <h3 className="cc-type-heading-3">All caught up</h3>
                  <p className="cc-type-body-sm cc-trainee-muted">
                    You have completed your current enrolled courses.
                  </p>
                </div>
                <Link className="cc-button-secondary cc-dashboard-action" to="/trainee/courses">
                  Browse courses
                </Link>
              </Card>
            ) : allCoursesCompleted ? (
              <EmptyState
                title="All caught up"
                description="Browse courses to find your next learning opportunity."
              />
            ) : (
              <EmptyState
                title="Nothing to continue right now"
                description="Your next unfinished course will appear here when you start learning."
              />
            )}
          </section>

          <section className="cc-trainee-section" aria-labelledby="my-courses-title">
            <div className="cc-dashboard-card-header">
              <div>
                <h2 id="my-courses-title" className="cc-type-heading-3">My courses</h2>
              </div>
              <Link className="cc-auth-link" to="/trainee/courses">
                Browse courses
              </Link>
            </div>

            {loading.progress ? (
              <LoadingState label="Loading your courses…" />
            ) : errors.progress ? (
              <ErrorState message={errors.progress} onRetry={loadCourseProgress} />
            ) : myCourses.length ? (
              <>
                <div className="cc-trainee-course-grid">
                  {visibleCourses.map((item) => (
                    <Card className="cc-trainee-course-card cc-page-reveal cc-course-spotlight" key={item.course._id}>
                    <div className="cc-trainee-course-heading">
                      <h3 className="cc-type-body-md">
                        {item.course.title || 'Course unavailable'}
                      </h3>
                      <Badge tone={item.enrollmentStatus === 'completed' ? 'success' : 'primary'}>
                        {item.enrollmentStatus === 'completed' ? 'Completed' : 'Enrolled'}
                      </Badge>
                    </div>

                    <p className="cc-type-body-sm cc-trainee-muted">
                      {item.course.description || 'Continue developing your skills.'}
                    </p>

                    <div className="cc-trainee-course-progress">
                      <div className="cc-trainee-progress-label">
                        <span className="cc-type-caption">Course progress</span>
                        <strong className="cc-type-caption">
                          {getProgress(item.completionPercentage)}%
                        </strong>
                      </div>
                      <div
                        className="cc-trainee-progress-track"
                        role="progressbar"
                        aria-label={`Progress for ${item.course.title || 'course'}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={getProgress(item.completionPercentage)}
                      >
                        <span data-motion-progress={getProgress(item.completionPercentage)} style={{ width: `${getProgress(item.completionPercentage)}%` }} />
                      </div>
                    </div>

                    <div className="cc-trainee-course-actions">
                      <Link
                        className="cc-button-secondary cc-dashboard-action"
                        to={`/trainee/courses/${item.course._id}/learn`}
                      >
                        Open course
                      </Link>
                      {item.enrollmentStatus === 'completed' ? (
                        <Link
                          className="cc-button-utility cc-dashboard-action"
                          to="/trainee/certificates"
                        >
                          View certificate
                        </Link>
                      ) : null}
                    </div>
                    </Card>
                  ))}
                </div>
                {hasMoreCourses ? (
                  <Link className="cc-auth-link cc-trainee-more-courses" to="/trainee/courses">
                    View all courses
                  </Link>
                ) : null}
              </>
            ) : (
              <EmptyState
                title="No enrolled courses"
                description="Courses you're enrolled in will appear here."
              />
            )}
          </section>

          {(loading.enrollments || errors.enrollments || enrollmentRequests.length > 0) ? (
          <section className="cc-trainee-section" aria-labelledby="enrollment-requests-title">
            <div className="cc-dashboard-card-header">
              <div>
                <h2 id="enrollment-requests-title" className="cc-type-heading-3">
                  Enrollment requests
                </h2>
              </div>
            </div>

            {loading.enrollments ? (
              <LoadingState label="Loading enrollment requests…" />
            ) : errors.enrollments ? (
              <ErrorState message={errors.enrollments} onRetry={loadEnrollments} />
            ) : enrollmentRequests.length ? (
              <Card className="cc-dashboard-card">
                <div className="cc-dashboard-list">
                  {enrollmentRequests.map((item) => (
                    <div className="cc-dashboard-list-item" key={item._id}>
                      <div>
                        <strong className="cc-type-body-md">
                          {item.course?.title || 'Course unavailable'}
                        </strong>
                        <p className="cc-type-caption">
                          Requested: {formatDate(item.createdAt)}
                        </p>
                      </div>
                      <Badge tone={item.status === 'pending' ? 'warning' : 'danger'}>
                        {item.status === 'pending' ? 'Pending' : 'Rejected'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </section>
          ) : null}

          <section className="cc-trainee-section" aria-labelledby="recent-assessments-title">
            <div className="cc-dashboard-card-header">
              <div>
                <h2 id="recent-assessments-title" className="cc-type-heading-3">
                  Recent assessments
                </h2>
              </div>
            </div>

            {loading.dashboard ? (
              <LoadingState label="Loading recent assessments…" />
            ) : errors.dashboard ? (
              <ErrorState message={errors.dashboard} onRetry={loadDashboard} />
            ) : recentAssessments.length ? (
              <Card className="cc-dashboard-card">
                <div className="cc-dashboard-list">
                  {recentAssessments.map((item, index) => {
                    const assessmentId = item.assessment?._id || item.assessment
                    const courseId = item.course?._id || item.course || item.assessment?.course?._id || item.assessment?.course
                    const href = courseId && assessmentId ? `/trainee/courses/${courseId}/assessments/${assessmentId}` : ''
                    const isExpired = item.status === 'expired'
                    const score = isExpired
                      ? '—'
                      : item.status === 'evaluated' && item.score != null
                        ? `${item.score} / ${item.totalMarks ?? item.assessment?.totalMarks ?? '—'}`
                        : item.status === 'submitted'
                          ? 'Score pending'
                          : '—'
                    const badgeTone = isExpired
                      ? 'warning'
                      : item.status === 'evaluated'
                        ? (item.isPassed ? 'success' : 'danger')
                        : 'muted'
                    const content = (
                      <>
                        <div>
                          <strong className="cc-type-body-md">
                            {item.assessment?.title || 'Assessment unavailable'}
                          </strong>
                          <p className="cc-type-caption">
                            {isExpired
                              ? `Started ${formatDateTime(item.startedAt || item.createdAt)} · not submitted`
                              : `Submitted: ${formatDateTime(item.submittedAt)}`}
                          </p>
                        </div>

                        <div className="cc-trainee-assessment-result">
                          <strong className="cc-type-body-sm">{score}</strong>
                          <Badge tone={badgeTone}>{getAssessmentStatus(item)}</Badge>
                        </div>
                      </>
                    )
                    return href ? (
                      <Link
                        className="cc-dashboard-list-item cc-dashboard-assessment-link"
                        key={`${assessmentId}-${item.submittedAt || item.startedAt || item.createdAt || index}`}
                        to={href}
                      >
                        {content}
                      </Link>
                    ) : (
                      <div
                        className="cc-dashboard-list-item"
                        key={`${assessmentId}-${item.submittedAt || item.startedAt || item.createdAt || index}`}
                      >
                        {content}
                      </div>
                    )
                  })}
                </div>
              </Card>
            ) : (
              <EmptyState
                title="No submitted assessments yet"
                description="Your assessment results will appear here after you submit an attempt."
              />
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default TraineeDashboardPage
