import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { getApiErrorMessage } from '../../api/client.js'
import { getPublicHome } from '../../api/publicHome.js'
import { verifyCertificate } from '../../api/certificates.js'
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
  if (!value) return 'Not available'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const getCount = (value) => (
  typeof value === 'number' && Number.isFinite(value) ? value : 0
)

// Reusable placeholder for future images.
const IllustrationPlaceholder = ({ label, variant = 'default' }) => (
  <div
    className={`cc-public-image-placeholder cc-public-illustration-placeholder ${variant === 'small' ? 'cc-public-illustration-placeholder--small' : ''}`.trim()}
    role="img"
    aria-label={label}
    style={{
      width: '100%',
      minHeight: '350px',
      aspectRatio: '4 / 3',
      boxSizing: 'border-box',
      display: 'grid',
      placeItems: 'center',
      padding: '24px',
      borderRadius: '14px',
    }}
  >
    <span className="cc-type-caption">{label}</span>
  </div>
)

const PublicHomePage = () => {
  const [data, setData] = useState(initialData)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const [certificateId, setCertificateId] = useState('')
  const [verification, setVerification] = useState({
    status: 'idle',
    data: null,
    message: '',
  })

  const [showBackToTop, setShowBackToTop] = useState(false)
  const statsSectionRef = useRef(null)
  const statisticValueRefs = useRef([])
  const faqRef = useRef(null)

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 450)
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })

    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const handleBackToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const loadHome = useCallback(async () => {
    setError('')
    setIsLoading(true)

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

  const handleVerifyCertificate = async (event) => {
    event.preventDefault()

    const normalizedId = certificateId.trim()

    if (!normalizedId) {
      setVerification({
        status: 'error',
        data: null,
        message: 'Enter a certificate ID to verify.',
      })
      return
    }

    setVerification({ status: 'loading', data: null, message: '' })

    try {
      const response = await verifyCertificate(normalizedId)

      setVerification({
        status: 'success',
        data: response.data?.data || null,
        message: response.data?.message || '',
      })
    } catch (requestError) {
      setVerification({
        status: 'error',
        data: null,
        message: requestError.status === 404
          ? 'No certificate was found with this ID.'
          : getApiErrorMessage(requestError),
      })
    }
  }

  const home = data || initialData
  const counts = home.counts || initialData.counts

  const statistics = useMemo(() => [
    { value: getCount(counts.publishedCourses), label: 'Published courses' },
    { value: getCount(counts.trainees), label: 'Active trainees' },
    { value: getCount(counts.issuedCertificates), label: 'Certificates issued' },
  ], [counts])
  const hasStatistics = !isLoading && !error && statistics.some((stat) => stat.value > 0)
  const statisticValuesKey = statistics.map((stat) => stat.value).join('|')

  const renderVerificationResult = () => {
    if (verification.status === 'error') {
      return <p className="cc-public-verification-error" role="alert">{verification.message}</p>
    }

    if (verification.status !== 'success' || !verification.data) return null

    const result = verification.data
    const revoked = result.status === 'revoked' || result.isValid === false

    return (
      <div className={`cc-public-verification-result ${revoked ? 'is-revoked' : 'is-valid'}`}>
        <Badge tone={revoked ? 'danger' : 'success'}>
          {revoked ? 'Revoked certificate' : 'Valid certificate'}
        </Badge>

        <dl className="cc-public-verification-details">
          <div><dt>Certificate ID</dt><dd>{result.certificateId || certificateId.trim()}</dd></div>
          <div><dt>Trainee</dt><dd>{result.traineeName || 'Not available'}</dd></div>
          <div><dt>Course</dt><dd>{result.courseName || 'Not available'}</dd></div>
          <div><dt>Issue date</dt><dd>{formatDate(result.issuedAt)}</dd></div>
          {revoked && result.revokedAt ? <div><dt>Revoked date</dt><dd>{formatDate(result.revokedAt)}</dd></div> : null}
          {revoked && result.revokeReason ? <div><dt>Revocation reason</dt><dd>{result.revokeReason}</dd></div> : null}
        </dl>
      </div>
    )
  }

  const heroRef = useRef(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const context = gsap.context(() => {
      gsap.from('.cc-public-hero-copy > *', {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.12,
        ease: 'power3.out',
      })

      gsap.from('.cc-public-hero-art', {
        y: 30,
        opacity: 0,
        scale: 0.97,
        duration: 0.9,
        delay: 0.2,
        ease: 'power3.out',
      })
    }, heroRef)

    return () => context.revert()
  }, [])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const root = document.querySelector('.cc-public-main')
    if (!root) return undefined

    const animations = []
    const observers = []
    const spotlightCleanups = []
    const revealItems = [...root.querySelectorAll('.cc-public-reveal')]

    if (reducedMotion) {
      revealItems.forEach((item) => {
        item.style.opacity = '1'
        item.style.transform = 'none'
      })
    } else if ('IntersectionObserver' in window) {
      const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return

          animations.push(gsap.fromTo(entry.target,
            { opacity: 0, y: 18 },
            { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
          ))
          observer.unobserve(entry.target)
        })
      }, { threshold: 0.12 })

      revealItems.forEach((item) => revealObserver.observe(item))
      observers.push(revealObserver)
    }

    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      root.querySelectorAll('.cc-public-spotlight-card').forEach((card) => {
        const handlePointerMove = (event) => {
          const bounds = card.getBoundingClientRect()
          card.style.setProperty('--cc-spotlight-x', `${event.clientX - bounds.left}px`)
          card.style.setProperty('--cc-spotlight-y', `${event.clientY - bounds.top}px`)
          card.classList.add('is-spotlight-active')
        }
        const handlePointerLeave = () => card.classList.remove('is-spotlight-active')

        card.addEventListener('pointermove', handlePointerMove)
        card.addEventListener('pointerleave', handlePointerLeave)
        spotlightCleanups.push(() => {
          card.removeEventListener('pointermove', handlePointerMove)
          card.removeEventListener('pointerleave', handlePointerLeave)
          card.classList.remove('is-spotlight-active')
        })
      })
    }

    const details = faqRef.current ? [...faqRef.current.querySelectorAll('details')] : []
    const animateDetails = (detail, opening) => {
      const summary = detail.querySelector('summary')
      if (!summary) return

      gsap.killTweensOf(detail)
      const startHeight = detail.getBoundingClientRect().height

      if (opening) {
        const endHeight = detail.scrollHeight
        gsap.set(detail, { height: startHeight, overflow: 'hidden' })
        animations.push(gsap.to(detail, {
          height: endHeight,
          duration: 0.28,
          ease: 'power2.out',
          onComplete: () => gsap.set(detail, { height: 'auto', overflow: '' }),
        }))
      } else {
        gsap.set(detail, { height: startHeight, overflow: 'hidden' })
        detail.removeAttribute('open')
        animations.push(gsap.to(detail, {
          height: summary.offsetHeight,
          duration: 0.24,
          ease: 'power2.inOut',
          onComplete: () => gsap.set(detail, { clearProps: 'height,overflow' }),
        }))
      }
    }

    const detailCleanups = details.map((detail) => {
      const summary = detail.querySelector('summary')
      if (!summary) return () => {}

      const handleSummaryClick = (event) => {
        if (reducedMotion) return
        if (detail.open) {
          event.preventDefault()
          animateDetails(detail, false)
          return
        }

        window.requestAnimationFrame(() => {
          if (detail.open) animateDetails(detail, true)
        })
      }

      summary.addEventListener('click', handleSummaryClick)
      return () => summary.removeEventListener('click', handleSummaryClick)
    })

    let statsObserver
    if (hasStatistics && statsSectionRef.current) {
      const animateStatistics = () => {
        statistics.forEach((stat, index) => {
          const element = statisticValueRefs.current[index]
          if (!element) return
          if (reducedMotion) {
            element.textContent = String(stat.value)
            return
          }

          const counter = { value: 0 }
          animations.push(gsap.to(counter, {
            value: stat.value,
            duration: 0.85,
            ease: 'power2.out',
            onUpdate: () => {
              element.textContent = String(Math.round(counter.value))
            },
          }))
        })
      }

      if (reducedMotion || !('IntersectionObserver' in window)) {
        animateStatistics()
      } else {
        statsObserver = new IntersectionObserver((entries, observer) => {
          if (!entries.some((entry) => entry.isIntersecting)) return
          animateStatistics()
          observer.disconnect()
        }, { threshold: 0.25 })
        statsObserver.observe(statsSectionRef.current)
      }
    }

    return () => {
      observers.forEach((observer) => observer.disconnect())
      statsObserver?.disconnect()
      detailCleanups.forEach((cleanup) => cleanup())
      spotlightCleanups.forEach((cleanup) => cleanup())
      animations.forEach((animation) => animation.kill())
    }
  }, [hasStatistics, statisticValuesKey, statistics])

  return (
    <>
      {/* 1. Hero */}
      <section ref={heroRef} className="cc-public-hero" aria-labelledby="public-home-title">
        <div className="cc-public-container cc-public-hero-inner">
          <div className="cc-public-hero-copy">
            <Badge>Capacity Connect</Badge>
            <h1 id="public-home-title" className="cc-type-display-1">
              Competency-based training, from requirement to certificate.
            </h1>
            <p className="cc-type-body-md">
              Match qualified trainers to training needs, deliver structured courses and verify what learners complete.
            </p>
            <div className="mt-2.5 cc-public-hero-actions">
              <a className="cc-button-primary cc-public-action" href="#courses">Explore courses</a>
              <Link className="cc-button-secondary cc-public-action" to="/register?role=trainer">Join as trainer</Link>
            </div>
          </div>

          <div className="cc-public-hero-art">
            <IllustrationPlaceholder label="Dashboard placeholder" />
          </div>
        </div>
      </section>

      {/* 2. Intro */}
      <section className="cc-public-intro" aria-labelledby="public-intro-title">
        <div className="cc-public-container cc-public-intro-inner">
          <h2 id="public-intro-title" className="cc-type-heading-1 cc-public-intro-title">What we do: </h2>
          <div className="cc-public-intro-block">
            <span className="cc-public-intro-brace" aria-hidden="true">{'{'}</span>
            <div className="cc-public-intro-body">
              <span className="cc-public-intro-guide" aria-hidden="true" />
              <div className="cc-public-intro-lines">
                <p>Matches qualified trainers to training needs.</p>
                <p>Delivers structured courses and assessments.</p>
                <p>Lets anyone verify what learners completed.</p>
              </div>
            </div>
            <span className="cc-public-intro-brace" aria-hidden="true">{'}'}</span>
          </div>
        </div>
      </section>

      {/* 2. Platform statistics */}
      {hasStatistics ? <section ref={statsSectionRef} className="cc-public-section" aria-labelledby="stats-title">
        <div className="cc-public-container">
          <p className="cc-type-eyebrow cc-page-eyebrow cc-public-reveal">Platform statistics</p>
          <h2 id="stats-title" className="cc-type-heading-2 cc-public-reveal">Learning activity, made visible.</h2>
          <div className="cc-public-stat-grid">
            {statistics.map((stat, index) => (
              <Card key={stat.label} className="cc-public-reveal cc-public-spotlight-card">
                <strong ref={(element) => { statisticValueRefs.current[index] = element }} className="cc-type-display-2">{stat.value}</strong>
                <span className="cc-type-body-sm">{stat.label}</span>
              </Card>
            ))}
          </div>
        </div>
      </section> : null}

      {/* 3. How it works */}
      <section className="cc-public-section cc-public-section-soft" aria-labelledby="how-it-works-title">
        <div className="cc-public-container">
          <p className="cc-type-eyebrow cc-page-eyebrow cc-public-reveal">The process</p>
          <h2 id="how-it-works-title" className="cc-type-heading-1 cc-public-reveal">From requirement to certificate.</h2>

          <div className="cc-public-process-grid">
            {[
              ['01', 'Requirement posted', 'Admin defines the skills, competencies and qualifications needed for a training requirement.'],
              ['02', 'Trainer matched', 'Trainers are scored using their profiles and supporting evidence. Admin reviews the results and selects a trainer.'],
              ['03', 'Course published', 'The selected trainer builds the course and its learning materials. Admin reviews it before publication.'],
              ['04', 'Trainee certified', 'Trainees complete published topics and required assessments to earn a certificate.'],
            ].map(([number, title, description]) => (
              <Card key={number} className="cc-public-process-card cc-public-spotlight-card cc-public-reveal">
                <span className="cc-public-process-number" aria-hidden="true">{number}</span>
                <h3 className="cc-type-heading-3">{title}</h3>
                <p className="cc-type-body-sm">{description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Roles */}
      <section className="cc-public-section" aria-labelledby="roles-title">
        <div className="cc-public-container">
          <p className="cc-type-eyebrow cc-page-eyebrow cc-public-reveal">Built around your role</p>
          <h2 id="roles-title" className="cc-type-heading-1 cc-public-reveal">One platform, connected responsibilities.</h2>

          <div className="cc-public-role-list" style={{ display: 'flex', flexDirection: 'column', gap: '64px', marginTop: '40px' }}>
            <div className="cc-public-two-column cc-public-role-row" style={{ alignItems: 'center', gap: '48px' }}>
              <div className="cc-public-role-copy" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '16px' }}>
                <Badge>Trainee</Badge>
                <h3 className="cc-type-heading-2">Take charge of your learning journey.</h3>
                <p className="cc-type-body-md">
                  Request course enrollment, learn through structured topics, take assessments, track progress, receive certificates and share feedback.
                </p>
                <Link className="cc-button-primary cc-public-action" to="/register">Start learning</Link>
              </div>
              <IllustrationPlaceholder label="Trainee image" />
            </div>

            <div className="cc-public-two-column cc-public-role-row cc-public-role-row-reverse" style={{ alignItems: 'center', gap: '48px' }}>
              <IllustrationPlaceholder label="Trainer image" />
              <div className="cc-public-role-copy" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '16px' }}>
                <Badge>Trainer</Badge>
                <h3 className="cc-type-heading-2">Turn your expertise into structured training.</h3>
                <p className="cc-type-body-md">
                  Build your profile with supporting documents, receive assignments, create modules, topics, resources and assessments, and monitor trainee progress.
                </p>
                <Link className="cc-button-primary cc-public-action" to="/register?role=trainer">Become a trainer</Link>
              </div>
            </div>

            <div className="cc-public-two-column cc-public-role-row" style={{ alignItems: 'center', gap: '48px' }}>
              <div className="cc-public-role-copy" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '16px' }}>
                <Badge>Admin</Badge>
                <h3 className="cc-type-heading-2">Coordinate training from one workspace.</h3>
                <p className="cc-type-body-md">
                  Approve trainers, define training requirements, run trainer matching, review courses and monitor reports and platform activity.
                </p>
              </div>
              <IllustrationPlaceholder label="Admin dashboard image" />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Trainer matching */}
      <section className="cc-public-section cc-public-section-soft" aria-labelledby="matching-title">
        <div className="cc-public-container cc-public-two-column" style={{ alignItems: 'center', gap: '48px' }}>
          <div className="cc-public-role-copy" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '16px' }}>
            <p className="cc-type-eyebrow cc-page-eyebrow cc-public-reveal">Evidence-based selection</p>
            <h2 id="matching-title" className="cc-type-heading-1 cc-public-reveal">Match the right expertise to every requirement.</h2>
            <p className="cc-type-body-md">
              Trainer matching scores skills, qualifications and certifications using profile evidence.
            </p>
            <ul className="cc-public-feature-list">
              <li><strong>Strong Match</strong><span>High alignment with the requirement.</span></li>
              <li><strong>Partial Match</strong><span>Some requirements are met, but gaps remain.</span></li>
              <li><strong>No Match</strong><span>The requirement is not sufficiently matched.</span></li>
            </ul>
            <p className="cc-type-body-sm">
              Mandatory conditions determine eligibility; a high score cannot override a failed requirement.
            </p>
          </div>
          <IllustrationPlaceholder label="Trainer matching screen" />
        </div>
      </section>

      {/* 6. Published courses */}
      <section id="courses" className="cc-public-section" aria-labelledby="courses-title">
        <div className="cc-public-container">
          <div className="cc-public-section-heading cc-public-reveal">
            <div>
              <p className="cc-type-eyebrow cc-page-eyebrow">Discover learning</p>
              <h2 id="courses-title" className="cc-type-heading-1">Published courses</h2>
            </div>
            <p className="cc-type-body-md">Explore available courses and find your next learning opportunity.</p>
          </div>

          {isLoading ? <LoadingState label="Loading published courses…" /> : null}
          {error ? <ErrorState message={error} onRetry={loadHome} /> : null}

          {!isLoading && !error && !home.courses.length ? (
            <EmptyState title="No published courses yet." description="Published course details will appear here when available." />
          ) : null}

          {!error && home.courses.length > 0 ? (
            <div className="cc-public-card-grid">
              {home.courses.slice(0, 6).map((course) => (
                <Card key={course._id} className="cc-public-course-card cc-public-spotlight-card cc-public-reveal">
                  <div className="cc-public-card-accent cc-public-accent-sky" aria-hidden="true" />
                  <p className="cc-type-eyebrow cc-page-eyebrow">{course.level || 'Course'}</p>
                  <h3 className="cc-type-heading-3">{course.title || 'Untitled course'}</h3>
                  <p className="cc-type-body-sm">{course.description || 'Course details will be available soon.'}</p>
                  <p className="cc-type-caption cc-public-muted">Trainer: {course.trainerName || 'Not available'}</p>
                </Card>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* 7. Certificate verification */}
      <section id="verify-certificate" className="cc-public-section cc-public-section-soft" aria-labelledby="verify-certificate-title">
        <div className="cc-public-container cc-public-verify-grid">
          <div>
            <p className="cc-type-eyebrow cc-page-eyebrow">Certificate verification</p>
            <h2 id="verify-certificate-title" className="cc-type-heading-1">Verify a Capacity Connect certificate.</h2>
            <p className="cc-type-body-md cc-public-section-copy">
              Enter a certificate ID to check its validity and view the available certificate details.
            </p>
          </div>

          <Card className="cc-public-verify-card">
            <form onSubmit={handleVerifyCertificate} noValidate>
              <label className="cc-type-body-sm cc-public-form-label" htmlFor="certificate-id">Certificate ID</label>
              <div className="cc-public-verify-form">
                <input
                  id="certificate-id"
                  name="certificateId"
                  type="text"
                  value={certificateId}
                  onChange={(event) => {
                    setCertificateId(event.target.value)
                    setVerification({ status: 'idle', data: null, message: '' })
                  }}
                  placeholder="Enter certificate ID"
                  autoComplete="off"
                  aria-describedby="certificate-verification-message"
                />
                <Button type="submit" disabled={verification.status === 'loading'}>
                  {verification.status === 'loading' ? 'Verifying…' : 'Verify'}
                </Button>
              </div>
            </form>

            <div id="certificate-verification-message" aria-live="polite">
              {verification.status === 'loading' ? <LoadingState label="Verifying certificate…" /> : null}
              {renderVerificationResult()}
            </div>
          </Card>
        </div>
      </section>

      {/* 8. Announcements */}
      <section id="announcements" className="cc-public-section" aria-labelledby="announcements-title">
        <div className="cc-public-container">
          <div className="cc-public-section-heading cc-public-reveal">
            <div>
              <p className="cc-type-eyebrow cc-page-eyebrow">Latest updates</p>
              <h2 id="announcements-title" className="cc-type-heading-1">Announcements</h2>
            </div>
            <p className="cc-type-body-md">
              Stay updated with the latest platform news and important notices.
            </p>
          </div>

          {isLoading ? <LoadingState label="Loading announcements…" /> : null}
          {!isLoading && !error && home.announcements.length > 0 ? (
            <div className="cc-public-announcements">
              {home.announcements.slice(0, 3).map((announcement) => (
                <Card key={announcement._id || `${announcement.title}-${announcement.publishedAt}`}>
                  <p className="cc-type-caption cc-public-muted">
                    {formatDate(announcement.publishedAt)}
                  </p>
                  <h3 className="cc-type-heading-3">{announcement.title}</h3>
                  <p className="cc-type-body-sm">{announcement.message}</p>
                </Card>
              ))}
            </div>
          ) : null}
          {!isLoading && !error && home.announcements.length === 0 ? (
            <EmptyState
              title="No announcements right now."
              description="Important platform updates and notices will appear here."
            />
          ) : null}
        </div>
      </section>

      {/* 9. Achievements */}
      <section className="cc-public-section cc-public-section-soft" aria-labelledby="achievements-title">
        <div className="cc-public-container">
          <div className="cc-public-section-heading cc-public-reveal">
            <div>
              <p className="cc-type-eyebrow cc-page-eyebrow">Recognition</p>
              <h2 id="achievements-title" className="cc-type-heading-1">Recent achievements</h2>
            </div>
            <Link className="cc-auth-link" to="/achievements">View all</Link>
          </div>

          {isLoading ? <LoadingState label="Loading achievements…" /> : null}
          {!isLoading && !error && home.achievements.length > 0 ? (
            <div className="cc-public-card-grid">
              {home.achievements.slice(0, 3).map((achievement) => (
                <Card key={achievement._id} className="cc-public-achievement-card">
                  {achievement.imageUrl ? (
                    <img src={achievement.imageUrl} alt={achievement.title || 'Achievement'} className="cc-public-achievement-image" loading="lazy" />
                  ) : (
                    <IllustrationPlaceholder label="Achievement image" variant="small" />
                  )}
                  <p className="cc-type-caption cc-public-muted">{formatDate(achievement.createdAt)}</p>
                  <h3 className="cc-type-heading-3">{achievement.title || 'Achievement'}</h3>
                  <p className="cc-type-body-sm">{achievement.description || 'Achievement details will be available soon.'}</p>
                </Card>
              ))}
            </div>
          ) : null}
          {!isLoading && !error && home.achievements.length === 0 ? (
            <EmptyState title="No public achievements yet." description="Published achievements will appear here when available." />
          ) : null}
        </div>
      </section>

      {/* 10. Frequently asked questions */}
      <section ref={faqRef} className="cc-public-section cc-public-section-soft cc-public-faq" aria-labelledby="faq-title">
        <div className="cc-public-container">
          <p className="cc-type-eyebrow cc-page-eyebrow cc-public-reveal">Helpful answers</p>
          <h2 id="faq-title" className="cc-type-heading-1 cc-public-reveal">Frequently asked questions</h2>

          <div className="cc-public-faq-list">
            <details className="cc-public-faq-item">
              <summary className="cc-public-faq-summary">Who can sign up?</summary>
              <p className="cc-type-body-sm">Trainees and trainers can register. Admin accounts are set up separately.</p>
            </details>
            <details className="cc-public-faq-item">
              <summary className="cc-public-faq-summary">Can trainers start immediately?</summary>
              <p className="cc-type-body-sm">No. Trainers need to verify their email and be approved by an admin.</p>
            </details>
            <details className="cc-public-faq-item">
              <summary className="cc-public-faq-summary">How are trainers selected?</summary>
              <p className="cc-type-body-sm">Trainers are scored against the training requirement. An admin reviews the results and makes the selection.</p>
            </details>
            <details className="cc-public-faq-item">
              <summary className="cc-public-faq-summary">How do I earn a certificate?</summary>
              <p className="cc-type-body-sm">Complete the published topics and pass the required assessments. Once the course is completed, use the certificate-generation action to request your certificate.</p>
            </details>
            <details className="cc-public-faq-item">
              <summary className="cc-public-faq-summary">How can a certificate be checked?</summary>
              <p className="cc-type-body-sm">Enter the certificate ID in the <a href="#verify-certificate">verification section</a> on this page.</p>
            </details>
          </div>
        </div>
      </section>

    {/* 11. Final call to action */}
      <section className="cc-public-cta" aria-labelledby="cta-title">
        <div className="cc-public-container cc-public-cta-inner">
          <div>
            <p className="cc-type-eyebrow">Your next learning opportunity starts here</p>
            <h2 id="cta-title" className="cc-type-heading-2">Ready to build your next skill?</h2>
          </div>
          <div className="cc-public-hero-actions">
            <Link className="cc-button-primary cc-public-action" to="/register">Create account</Link>
            <Link className="cc-button-secondary cc-public-action" to="/login">Log in</Link>
          </div>
        </div>
      </section>

      {showBackToTop && (
        <button
          type="button"
          className="cc-back-to-top"
          onClick={handleBackToTop}
          aria-label="Back to top"
          title="Back to top"
        >
          ↑
        </button>
      )}
    </>
  )
}

export default PublicHomePage
