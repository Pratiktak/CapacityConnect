import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { downloadTraineeCertificate, generateTraineeCertificate, getMyEnrollments, getTraineeCertificates } from '../../api/trainee.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const formatDate = (value) => {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const TraineeCertificatesPage = () => {
  const motionRef = useRef(null)
  const [certificates, setCertificates] = useState([])
  const [completedEnrollments, setCompletedEnrollments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState({ error: '', success: '' })
  const [activeAction, setActiveAction] = useState('')

  const loadCertificates = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [certificatesResponse, enrollmentsResponse] = await Promise.all([getTraineeCertificates(), getMyEnrollments()])
      setCertificates(certificatesResponse.data?.data || [])
      setCompletedEnrollments((enrollmentsResponse.data?.enrollments || []).filter((item) => item.status === 'completed' && item.course?._id))
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { loadCertificates() }, [loadCertificates])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error, spotlightKey: certificates.map((certificate) => certificate._id).join('|') })

  const handleGenerate = async (courseId) => {
    setActiveAction(`generate:${courseId}`)
    setFeedback({ error: '', success: '' })
    try {
      const response = await generateTraineeCertificate(courseId)
      setFeedback({ error: '', success: response.data?.message || 'Certificate generated successfully.' })
      await loadCertificates()
    } catch (requestError) {
      setFeedback({ error: getApiErrorMessage(requestError), success: '' })
      await loadCertificates()
    } finally {
      setActiveAction('')
    }
  }

  const handleDownload = async (certificate) => {
    if (certificate.status === 'revoked') return
    setActiveAction(`download:${certificate._id}`)
    setFeedback({ error: '', success: '' })
    try {
      const response = await downloadTraineeCertificate(certificate._id)
      const url = response.data?.data?.url
      if (!url) throw new Error('Certificate download is unavailable.')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (requestError) {
      setFeedback({ error: getApiErrorMessage(requestError), success: '' })
    } finally {
      setActiveAction('')
    }
  }

  const certificateCourseIds = new Set(certificates.map((certificate) => certificate.course?._id || certificate.course))

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader eyebrow="Trainee records" title="Certificates" description="View certificates issued for your completed courses." actions={<Link className="cc-button-secondary cc-dashboard-action" to="/trainee/enrollments">My enrollments</Link>} />
      {isLoading ? <LoadingState label="Loading certificates…" /> : null}
      {error ? <ErrorState message={error} onRetry={loadCertificates} /> : null}
      <FormFeedback error={feedback.error} success={feedback.success} />
      {!isLoading && !error && !certificates.length && !completedEnrollments.length ? <EmptyState title="No certificates yet" description="Certificates will appear here after a completed course has been issued a certificate." /> : null}
      {certificates.length ? <div className="cc-certificate-list">{certificates.map((certificate) => <Card className="cc-certificate-card cc-page-reveal cc-course-spotlight" key={certificate._id}><div className="cc-certificate-heading"><div><p className="cc-type-eyebrow cc-page-eyebrow">Certificate</p><h2 className="cc-type-heading-3">{certificate.course?.title || 'Course certificate'}</h2></div><Badge tone={certificate.status === 'revoked' ? 'danger' : 'success'}>{certificate.status === 'revoked' ? 'Revoked' : certificate.status || 'Issued'}</Badge></div><div className="cc-certificate-meta"><span className="cc-type-body-sm">Certificate ID: {certificate.certificateId || 'Not available'}</span><span className="cc-type-body-sm">Issued: {formatDate(certificate.issuedAt)}</span>{certificate.revokedAt ? <span className="cc-type-body-sm">Revoked: {formatDate(certificate.revokedAt)}</span> : null}</div>{certificate.revokeReason ? <p className="cc-type-body-sm">Reason: {certificate.revokeReason}</p> : null}{certificate.status === 'revoked' ? <p className="cc-type-caption">This certificate is revoked and cannot be downloaded by its owner.</p> : <Button disabled={activeAction === `download:${certificate._id}`} onClick={() => handleDownload(certificate)}>{activeAction === `download:${certificate._id}` ? 'Preparing…' : 'View certificate'}</Button>}</Card>)}</div> : null}
      {completedEnrollments.length ? <section className="cc-certificate-generation"><h2 className="cc-type-heading-3">Completed courses</h2><div className="cc-certificate-list">{completedEnrollments.filter((enrollment) => !certificateCourseIds.has(enrollment.course._id)).map((enrollment) => <Card className="cc-certificate-card cc-page-reveal cc-course-spotlight" key={enrollment._id}><div><p className="cc-type-eyebrow cc-page-eyebrow">Completed course</p><h3 className="cc-type-heading-3">{enrollment.course.title}</h3></div><p className="cc-type-body-sm">A certificate can be generated when all backend completion requirements are satisfied.</p><Button disabled={activeAction === `generate:${enrollment.course._id}`} onClick={() => handleGenerate(enrollment.course._id)}>{activeAction === `generate:${enrollment.course._id}` ? 'Generating…' : 'Generate certificate'}</Button></Card>)}</div></section> : null}
    </div>
  )
}

export default TraineeCertificatesPage
