import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client.js'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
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
  const deleteNotification = useNotificationStore((state) => state.deleteNotification)
  const isMarkingAll = useNotificationStore((state) => state.isMarkingAll)
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds)
  const pendingDeleteIds = useNotificationStore((state) => state.pendingDeleteIds)
  const [notificationToDelete, setNotificationToDelete] = useState(null)

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error })

  useEffect(() => {
    fetchNotifications().catch(() => undefined)
  }, [fetchNotifications])

  const confirmDelete = async () => {
    if (!notificationToDelete) return

    try {
      await deleteNotification(notificationToDelete._id)
      setNotificationToDelete(null)
    } catch {
      // The store keeps the notification and exposes the existing page error.
    }
  }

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
                {!notification.isRead ? <button
                  type="button"
                  className="cc-notification-open-action"
                  aria-label={`Mark notification as read: ${notification.title || 'Untitled notification'}`}
                  disabled={Boolean(pendingReadIds[notification._id]) || isMarkingAll}
                  onClick={() => markAsRead(notification._id).catch(() => undefined)}
                /> : null}
                <div className="cc-notification-page-heading">
                  <div className="cc-notification-page-title-row">
                    {!notification.isRead ? <><span className="cc-notification-unread-dot" aria-hidden="true" /><span className="cc-visually-hidden">Unread</span></> : null}
                    <div>
                      <p className="cc-type-title cc-notification-title">{notification.title}</p>
                      <p className="cc-type-caption cc-notification-date">{formatDate(notification.createdAt)}</p>
                    </div>
                  </div>
                  <Button
                    variant="icon"
                    className="cc-notification-delete-action"
                    aria-label={`Delete notification: ${notification.title || 'Untitled notification'}`}
                    title="Delete notification"
                    disabled={Boolean(pendingDeleteIds[notification._id]) || isMarkingAll}
                    onClick={(event) => {
                      event.stopPropagation()
                      setNotificationToDelete(notification)
                    }}
                  >
                    <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
                  </Button>
                </div>
                <p className="cc-type-body-md cc-notification-message">{notification.message}</p>
              </Card>
            ))}
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        isOpen={Boolean(notificationToDelete)}
        title="Delete notification?"
        message={notificationToDelete ? `Delete “${notificationToDelete.title || 'Untitled notification'}”? This notification will be removed from your account.` : ''}
        confirmLabel="Delete notification"
        submitting={Boolean(notificationToDelete && pendingDeleteIds[notificationToDelete._id])}
        onConfirm={confirmDelete}
        onCancel={() => setNotificationToDelete(null)}
      />
    </div>
  )
}

export default NotificationsPage
