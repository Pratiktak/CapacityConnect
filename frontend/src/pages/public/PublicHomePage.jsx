import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getPublicHome } from '../../api/publicHome.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'

const initialData = {
  announcements: [],
  courses: [],
  achievements: [],
  counts: {},
}

const formatDate = (value) => {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
}

const PublicHomePage = () => {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const loadHome = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await getPublicHome()
      setData(response.data?.data || initialData)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHome()
  }, [loadHome])

  const home = data || initialData
  const counts = home.counts || {}
  const hasCounts = [counts.publishedCourses, counts.trainees, counts.issuedCertificates].some((value) => typeof value === 'number')

  return (
    <>
      <section className="cc-public-hero" aria-labelledby="public-home-title">
        <div className="cc-public-container cc-public-hero-inner">
          <div className="cc-public-hero-copy">
            <Badge>Capacity Connect</Badge>
            <h1 id="public-home-title" className="cc-type-display-1">Build capability with learning that connects.</h1>
            <p className="cc-type-body-md">A competency-based training and learning management platform for discovering relevant courses, developing practical skills, and tracking progress.</p>
            <div className="cc-public-hero-actions">
              <Link className="cc-button-primary cc-public-action" to="/register">Create your account</Link>
              <Link className="cc-button-secondary cc-public-action" to="/login">Log in</Link>
            </div>
          </div>
          <div className="cc-public-hero-art" aria-hidden="true">
            <span className="cc-sticker cc-sticker-purple" />
            <span className="cc-sticker cc-sticker-pink" />
            <span className="cc-sticker cc-sticker-orange" />
            <span className="cc-sticker cc-sticker-teal" />
            <div className="cc-hero-note"><span>Learn</span><strong>Apply</strong><span>Grow</span></div>
          </div>
        </div>
      </section>

      <section className="cc-public-section" aria-labelledby="overview-title">
        <div className="cc-public-container cc-public-two-column">
          <div>
            <p className="cc-type-eyebrow cc-page-eyebrow">Platform overview</p>
            <h2 id="overview-title" className="cc-type-heading-1">Turn training goals into measurable capability.</h2>
          </div>
            <p className="cc-type-body-md cc-public-section-copy">Capacity Connect supports IMD/MoES competency-based learning by bringing course discovery, competency development, and training coordination into one focused experience.</p>
        </div>
      </section>

      <section className="cc-public-section cc-public-section-soft" aria-labelledby="courses-title">
        <div className="cc-public-container">
          <div className="cc-public-section-heading">
            <div>
              <p className="cc-type-eyebrow cc-page-eyebrow">Discover learning</p>
              <h2 id="courses-title" className="cc-type-heading-1">Published courses</h2>
            </div>
            <p className="cc-type-body-md">Find a course that matches your current learning direction.</p>
          </div>
          {isLoading ? <LoadingState label="Loading published courses…" /> : null}
          {error ? <ErrorState message={error} onRetry={loadHome} /> : null}
          {!isLoading && !error && !home.courses.length ? <EmptyState title="No published courses yet" description="Published course highlights will appear here when available." /> : null}
          {home.courses.length ? (
            <div className="cc-public-card-grid">
              {home.courses.slice(0, 6).map((course) => (
                <Card key={course._id} className="cc-public-course-card">
                  <div className="cc-public-card-accent cc-public-accent-sky" aria-hidden="true" />
                  <p className="cc-type-eyebrow cc-page-eyebrow">{course.level || 'Course'}</p>
                  <h3 className="cc-type-heading-3">{course.title || 'Untitled course'}</h3>
                  <p className="cc-type-body-sm">{course.description || 'Course details will be available soon.'}</p>
                  {course.trainerName ? <p className="cc-type-caption cc-public-muted">Trainer: {course.trainerName}</p> : null}
                </Card>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {hasCounts ? (
        <section className="cc-public-section" aria-labelledby="stats-title">
          <div className="cc-public-container">
            <p className="cc-type-eyebrow cc-page-eyebrow">Platform at a glance</p>
            <h2 id="stats-title" className="cc-type-heading-2">Learning activity, made visible.</h2>
            <div className="cc-public-stat-grid">
              {typeof counts.publishedCourses === 'number' ? <Card><strong className="cc-type-display-2">{counts.publishedCourses}</strong><span className="cc-type-body-sm">Published courses</span></Card> : null}
              {typeof counts.trainees === 'number' ? <Card><strong className="cc-type-display-2">{counts.trainees}</strong><span className="cc-type-body-sm">Active trainees</span></Card> : null}
              {typeof counts.issuedCertificates === 'number' ? <Card><strong className="cc-type-display-2">{counts.issuedCertificates}</strong><span className="cc-type-body-sm">Certificates issued</span></Card> : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className="cc-public-section cc-public-section-soft" aria-labelledby="achievements-title">
        <div className="cc-public-container">
          <div className="cc-public-section-heading">
            <div>
              <p className="cc-type-eyebrow cc-page-eyebrow">Recognition</p>
              <h2 id="achievements-title" className="cc-type-heading-1">Recent achievements</h2>
            </div>
            <Link className="cc-auth-link" to="/achievements">View all achievements</Link>
          </div>
          {!isLoading && !error && !home.achievements.length ? <EmptyState title="No public achievements yet" description="Published achievements will appear here when available." /> : null}
          {home.achievements.length ? (
            <div className="cc-public-card-grid">
              {home.achievements.slice(0, 3).map((achievement) => (
                <Card key={achievement._id} className="cc-public-achievement-card">
                  {achievement.imageUrl ? <img src={achievement.imageUrl} alt={achievement.title || 'Achievement'} className="cc-public-achievement-image" /> : <div className="cc-public-image-placeholder" aria-hidden="true" />}
                  <p className="cc-type-caption cc-public-muted">{formatDate(achievement.createdAt)}</p>
                  <h3 className="cc-type-heading-3">{achievement.title || 'Achievement'}</h3>
                  <p className="cc-type-body-sm">{achievement.description || 'Achievement details will be available soon.'}</p>
                </Card>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {home.announcements.length ? (
        <section className="cc-public-section" aria-labelledby="announcements-title">
          <div className="cc-public-container">
            <p className="cc-type-eyebrow cc-page-eyebrow">Latest updates</p>
            <h2 id="announcements-title" className="cc-type-heading-2">From Capacity Connect</h2>
            <div className="cc-public-announcements">
              {home.announcements.slice(0, 3).map((announcement) => (
                <Card key={`${announcement.title}-${announcement.publishedAt}`}>
                  <p className="cc-type-caption cc-public-muted">{formatDate(announcement.publishedAt)}</p>
                  <h3 className="cc-type-heading-3">{announcement.title}</h3>
                  <p className="cc-type-body-sm">{announcement.message}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="cc-public-cta" aria-labelledby="cta-title">
        <div className="cc-public-container cc-public-cta-inner">
          <div>
            <p className="cc-type-eyebrow">Start with your next capability</p>
            <h2 id="cta-title" className="cc-type-heading-2">Ready to keep learning connected?</h2>
          </div>
          <Link className="cc-button-primary cc-public-action" to="/register">Create your account</Link>
        </div>
      </section>
    </>
  )
}

export default PublicHomePage
