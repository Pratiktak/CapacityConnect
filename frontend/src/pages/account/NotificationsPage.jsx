import { useEffect } from 'react'
import { getApiErrorMessage } from '../../api/client.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import { useNotificationStore } from '../../stores/notification.store.js'

const formatDate = (value) => {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

const NotificationsPage = () => {
  const notifications = useNotificationStore((state) => state.notifications)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const isLoading = useNotificationStore((state) => state.isLoading)
  const error = useNotificationStore((state) => state.error)
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications)
  const markAsRead = useNotificationStore((state) => state.markAsRead)
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead)
  const isMarkingAll = useNotificationStore((state) => state.isMarkingAll)
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds)

  useEffect(() => {
    fetchNotifications().catch(() => undefined)
  }, [fetchNotifications])

  return (
    <div className="cc-page-stack">
      <PageHeader
        eyebrow="Updates"
        title="Notifications"
        description="Stay up to date with activity on your Capacity Connect account."
        actions={<Button variant="secondary" disabled={unreadCount === 0 || isMarkingAll || Object.keys(pendingReadIds).length > 0} onClick={() => markAllAsRead().catch(() => undefined)}>{isMarkingAll ? 'Marking all…' : 'Mark all as read'}</Button>}
      />
      {isLoading && !notifications.length ? <LoadingState label="Loading notifications…" /> : null}
      {error ? <ErrorState message={getApiErrorMessage(error)} onRetry={() => fetchNotifications().catch(() => undefined)} /> : null}
      {!isLoading && !error && notifications.length === 0 ? <EmptyState title="No notifications yet" description="New account and learning updates will appear here." /> : null}
      {notifications.length ? (
        <div className="cc-notification-page-list">
          {notifications.map((notification) => (
            <Card key={notification._id} className={`cc-notification-page-card ${notification.isRead ? '' : 'is-unread'}`}>
              <div className="cc-notification-page-heading">
                <div>
                  <p className="cc-type-title cc-notification-title">{notification.title}</p>
                  <p className="cc-type-caption cc-notification-date">{formatDate(notification.createdAt)}</p>
                </div>
                <Badge tone={notification.isRead ? 'muted' : 'primary'}>{notification.isRead ? 'Read' : 'Unread'}</Badge>
              </div>
              <p className="cc-type-body-md cc-notification-message">{notification.message}</p>
              {!notification.isRead ? <Button variant="utility" disabled={Boolean(pendingReadIds[notification._id]) || isMarkingAll} onClick={() => markAsRead(notification._id).catch(() => undefined)}>{pendingReadIds[notification._id] ? 'Marking…' : 'Mark as read'}</Button> : null}
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default NotificationsPage
