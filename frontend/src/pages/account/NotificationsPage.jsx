import { useEffect, useRef } from 'react'
import { getApiErrorMessage } from '../../api/client.js'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import { useNotificationStore } from '../../stores/notification.store.js'
import usePageMotion from '../../hooks/usePageMotion.js'

const formatDate = (value) => {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

const NotificationsPage = () => {
  const motionRef = useRef(null)
  const notifications = useNotificationStore((state) => state.notifications)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const isLoading = useNotificationStore((state) => state.isLoading)
  const error = useNotificationStore((state) => state.error)
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications)
  const markAsRead = useNotificationStore((state) => state.markAsRead)
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead)
  const isMarkingAll = useNotificationStore((state) => state.isMarkingAll)
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds)

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error })

  useEffect(() => {
    fetchNotifications().catch(() => undefined)
  }, [fetchNotifications])

  return (
    <div ref={motionRef} className="cc-page-stack cc-notifications-page">
      <PageHeader
        title="Notifications"
        description="Stay up to date with activity on your Capacity Connect account."
        actions={unreadCount > 0 ? <Button variant="secondary" disabled={isMarkingAll || Object.keys(pendingReadIds).length > 0} onClick={() => markAllAsRead().catch(() => undefined)}>{isMarkingAll ? 'Marking all…' : 'Mark all as read'}</Button> : null}
      />
      <div className="cc-page-reveal">
        {isLoading && !notifications.length ? <LoadingState label="Loading notifications…" /> : null}
        {error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => fetchNotifications().catch(() => undefined)} /> : null}
        {!isLoading && !error && notifications.length === 0 ? <EmptyState title="No notifications yet" description="New account and learning updates will appear here." /> : null}
        {notifications.length ? (
          <div className="cc-notification-page-list">
            {notifications.map((notification) => (
              <Card key={notification._id} className={`cc-notification-page-card ${notification.isRead ? '' : 'is-unread'}`}>
                <div className="cc-notification-page-heading">
                  <div className="cc-notification-page-title-row">
                    {!notification.isRead ? <><span className="cc-notification-unread-dot" aria-hidden="true" /><span className="cc-visually-hidden">Unread</span></> : null}
                    <div>
                      <p className="cc-type-title cc-notification-title">{notification.title}</p>
                      <p className="cc-type-caption cc-notification-date">{formatDate(notification.createdAt)}</p>
                    </div>
                  </div>
                </div>
                <p className="cc-type-body-md cc-notification-message">{notification.message}</p>
                {!notification.isRead ? <Button variant="utility" disabled={Boolean(pendingReadIds[notification._id]) || isMarkingAll} onClick={() => markAsRead(notification._id).catch(() => undefined)}>{pendingReadIds[notification._id] ? 'Marking…' : 'Mark as read'}</Button> : null}
              </Card>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default NotificationsPage
