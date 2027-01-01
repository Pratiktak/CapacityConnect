import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getAnnouncement, getAnnouncements } from '../../api/announcements.js'
import { getApiErrorMessage } from '../../api/client.js'
import usePageMotion from '../../hooks/usePageMotion.js'
import Card from '../ui/Card.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import ErrorState from '../ui/ErrorState.jsx'
import LoadingState from '../ui/LoadingState.jsx'
import PageHeader from '../ui/PageHeader.jsx'

const idOf = (value) => value?._id || value?.id || value
const formatDate = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const AnnouncementMessage = ({ text }) => {
  const messageRef = useRef(null)
  const [expanded, setExpanded] = useState(false)
  const [isCutOff, setIsCutOff] = useState(false)

  useEffect(() => {
    if (expanded) return undefined
    const element = messageRef.current
    if (!element) return undefined
    const measure = () => setIsCutOff(element.scrollHeight > element.clientHeight + 1)
    measure()
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(measure)
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [expanded, text])

  return <>
    <p
      ref={messageRef}
      className={`cc-type-body-md cc-announcement-description ${expanded ? '' : 'is-clamped'}`}
    >
      {text}
    </p>
    {isCutOff ? <button
      type="button"
      className="cc-announcement-read-more"
      onClick={() => setExpanded((current) => !current)}
    >
      {expanded ? 'Read less' : 'Read more'}
    </button> : null}
  </>
}

const AnnouncementWorkspace = ({
  basePath,
  audienceLabel,
  description,
}) => {
  const { announcementId } = useParams()
  const motionRef = useRef(null)
  const [state, setState] = useState({
    loading: true,
    error: '',
    rows: [],
    detail: null,
  })

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = announcementId
        ? await getAnnouncement(announcementId)
        : await getAnnouncements()
      const body = response.data || {}
      setState({
        loading: false,
        error: '',
        rows: announcementId ? [] : (body.data || []),
        detail: announcementId ? body.data : null,
      })
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: getApiErrorMessage(error),
      }))
    }
  }, [announcementId])

  useEffect(() => {
    load()
  }, [load])

  usePageMotion({
    rootRef: motionRef,
    isReady: !state.loading && !state.error,
    revealSelector: '.cc-announcement-card',
    replayOnReady: false,
  })

  return (
    <div ref={motionRef} className="cc-page-stack cc-announcement-page">
      <PageHeader
        title={announcementId ? state.detail?.title || 'Announcement' : 'Announcements'}
        description={announcementId
          ? 'Published announcement details.'
          : description || `Published announcements for ${audienceLabel}.`}
        actions={announcementId
          ? <Link className="cc-button-secondary" to={basePath}>All announcements</Link>
          : null}
      />
      {state.loading
        ? <LoadingState label={announcementId ? 'Loading announcement…' : 'Loading announcements…'} />
        : null}
      {state.error ? <ErrorState message={state.error} onRetry={load} /> : null}
      {!state.loading && !state.error && announcementId && state.detail
        ? <Card className="cc-announcement-card cc-announcement-detail-card">
          <div className="cc-announcement-detail-heading">
            <h2 className="cc-type-heading-2">{state.detail.title}</h2>
            {formatDate(state.detail.publishedAt)
              ? <span className="cc-type-caption cc-announcement-date">Published {formatDate(state.detail.publishedAt)}</span>
              : null}
          </div>
          <p className="cc-type-body-md cc-announcement-description">{state.detail.message}</p>
          {state.detail.createdBy?.fullName
            ? <p className="cc-type-caption cc-announcement-author">From {state.detail.createdBy.fullName}</p>
            : null}
        </Card>
        : null}
      {!state.loading && !state.error && !announcementId
        ? <div className="cc-page-stack cc-announcement-list">
          {state.rows.length
            ? state.rows.map((item) => (
              <Card key={idOf(item)} className="cc-announcement-card">
                <div className="cc-announcement-card-header">
                  <h2 className="cc-type-heading-3">{item.title}</h2>
                  {formatDate(item.publishedAt)
                    ? <span className="cc-type-caption cc-announcement-date">{formatDate(item.publishedAt)}</span>
                    : null}
                </div>
                <AnnouncementMessage text={item.message} />
              </Card>
            ))
            : <EmptyState title="No announcements." description={`No published announcements are available for ${audienceLabel} right now.`} />}
        </div>
        : null}
    </div>
  )
}

export default AnnouncementWorkspace
