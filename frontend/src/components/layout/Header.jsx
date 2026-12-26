import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { useAuthStore } from '../../stores/auth.store.js'
import { useNotificationStore } from '../../stores/notification.store.js'
import Button from '../ui/Button.jsx'
import Dropdown from '../ui/Dropdown.jsx'
import ErrorState from '../ui/ErrorState.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'

const formatNotificationDate = (value) => {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
}

const Header = ({ onMenuToggle, breadcrumbs }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const notifications = useNotificationStore((state) => state.notifications)
  const unreadNotifications = notifications.filter((notification) => !notification.isRead)
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds)
  const isMarkingAll = useNotificationStore((state) => state.isMarkingAll)
  const notificationError = useNotificationStore((state) => state.error)
  const fetchUnreadCount = useNotificationStore((state) => state.fetchUnreadCount)
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications)
  const markAsRead = useNotificationStore((state) => state.markAsRead)
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead)
  const resetNotifications = useNotificationStore((state) => state.reset)
  const [isAccountOpen, setAccountOpen] = useState(false)
  const [isNotificationOpen, setNotificationOpen] = useState(false)

  useEffect(() => {
    resetNotifications()
    fetchUnreadCount().catch(() => undefined)
  }, [fetchUnreadCount, location.pathname, resetNotifications, user?._id])

  const handleNotificationToggle = () => {
    const nextOpen = !isNotificationOpen
    setNotificationOpen(nextOpen)
    if (nextOpen) fetchNotifications().catch(() => undefined)
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="cc-app-header">
      <div className="cc-header-leading">
        <Button variant="icon" className="cc-mobile-menu-button" aria-label="Open navigation" onClick={onMenuToggle}>☰</Button>
        <div className="cc-header-breadcrumbs">{breadcrumbs}</div>
      </div>
      <div className="cc-header-actions">
        <ThemeToggle />
        <Dropdown
          className="cc-notification-dropdown"
          label={<span aria-label={`${unreadCount} unread notifications`}>♢{unreadCount > 0 ? <span className="cc-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}</span>}
          isOpen={isNotificationOpen}
          onToggle={handleNotificationToggle}
        >
          <div className="cc-notification-menu-header">
            <strong className="cc-type-title">Notifications</strong>
            <button className="cc-auth-link cc-notification-read-all" type="button" disabled={unreadNotifications.length === 0 || isMarkingAll || Object.keys(pendingReadIds).length > 0} onClick={() => markAllAsRead().catch(() => undefined)}>{isMarkingAll ? 'Marking…' : 'Mark all read'}</button>
          </div>
          {notificationError ? <ErrorState message={getApiErrorMessage(notificationError)} /> : null}
          {!notificationError && unreadNotifications.length === 0 ? <p className="cc-type-body-sm cc-notification-empty">No unread notifications.</p> : null}
          <div className="cc-notification-list">
            {unreadNotifications.slice(0, 5).map((notification) => (
              <button className={`cc-notification-item ${notification.isRead ? '' : 'is-unread'}`} type="button" key={notification._id} onClick={() => markAsRead(notification._id).catch(() => undefined)}>
                <span className="cc-notification-item-title">{notification.title}</span>
                <span className="cc-type-body-sm">{notification.message}</span>
                <span className="cc-type-caption">{formatNotificationDate(notification.createdAt)}</span>
              </button>
            ))}
          </div>
          <Link className="cc-notification-view-all" to="/notifications" onClick={() => setNotificationOpen(false)}>View all notifications</Link>
        </Dropdown>
        <Dropdown
          className="cc-account-dropdown"
          label={<span className="cc-account-trigger"><span className="cc-avatar" aria-hidden="true">{user?.profileImage ? <img src={user.profileImage} alt="" /> : user?.fullName?.charAt(0) || '?'}</span><span className="cc-account-name">{user?.fullName || 'Account'}</span></span>}
          isOpen={isAccountOpen}
          onToggle={() => setAccountOpen((current) => !current)}
        >
          <div className="cc-account-menu-name"><strong>{user?.fullName}</strong><span>{user?.email}</span></div>
          <Link className="cc-dropdown-item" to="/account" role="menuitem" onClick={() => setAccountOpen(false)}>Account</Link>
          <Link className="cc-dropdown-item" to="/account/change-password" role="menuitem" onClick={() => setAccountOpen(false)}>Change password</Link>
          <button className="cc-dropdown-item" type="button" role="menuitem" onClick={handleLogout}>Sign out</button>
        </Dropdown>
      </div>
    </header>
  )
}

export default Header
