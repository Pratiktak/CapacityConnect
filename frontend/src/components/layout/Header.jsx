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
  const [activeMenu, setActiveMenu] = useState(null)

  useEffect(() => {
    if (!activeMenu) return undefined

    const handlePointerDown = (event) => {
      if (!event.target.closest('.cc-dropdown')) setActiveMenu(null)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setActiveMenu(null)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeMenu])

  useEffect(() => {
    setActiveMenu(null)
    resetNotifications()
    fetchUnreadCount().catch(() => undefined)
  }, [fetchUnreadCount, location.pathname, resetNotifications, user?._id])

  const toggleMenu = (menu) => {
    const nextMenu = activeMenu === menu ? null : menu
    setActiveMenu(nextMenu)
    if (menu === 'notifications' && nextMenu === 'notifications') fetchNotifications().catch(() => undefined)
  }

  const handleLogout = async () => {
    setActiveMenu(null)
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
          label={<span aria-label={`${unreadCount} unread notifications`}>
            <svg
              className="cc-bell-icon"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" />
              <path d="M10 20a2.2 2.2 0 0 0 4 0" />
            </svg>
            {unreadCount > 0 ? <span className="cc-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}</span>}
          isOpen={activeMenu === 'notifications'}
          onToggle={() => toggleMenu('notifications')}
        >
          <div className="cc-notification-menu-header">
            <strong className="cc-type-title">Notifications</strong>
            <button className="cc-auth-link cc-notification-read-all" type="button" disabled={unreadNotifications.length === 0 || isMarkingAll || Object.keys(pendingReadIds).length > 0} onClick={() => markAllAsRead().catch(() => undefined)}>{isMarkingAll ? 'Marking…' : 'Mark all read'}</button>
          </div>
          {notificationError ? <ErrorState message={getApiErrorMessage(notificationError)} /> : null}
          {!notificationError && unreadNotifications.length === 0 ? <p className="cc-type-body-sm cc-notification-empty">No unread notifications.</p> : null}
          <div className="cc-notification-list">
            {unreadNotifications.slice(0, 5).map((notification) => (
              <button className={`cc-notification-item ${notification.isRead ? '' : 'is-unread'}`} type="button" key={notification._id} onClick={() => { setActiveMenu(null); markAsRead(notification._id).catch(() => undefined) }}>
                <span className="cc-notification-item-title">{notification.title}</span>
                <span className="cc-type-body-sm">{notification.message}</span>
                <span className="cc-type-caption">{formatNotificationDate(notification.createdAt)}</span>
              </button>
            ))}
          </div>
          <Link className="cc-notification-view-all" to="/notifications" onClick={() => setActiveMenu(null)}>View all notifications</Link>
        </Dropdown>
        <Dropdown
          className="cc-account-dropdown"
          label={<span className="cc-account-trigger"><span className="cc-avatar" aria-hidden="true">{user?.profileImage ? <img src={user.profileImage} alt="" /> : user?.fullName?.charAt(0) || '?'}</span><span className="cc-account-name">{user?.fullName || 'Account'}</span></span>}
          isOpen={activeMenu === 'profile'}
          onToggle={() => toggleMenu('profile')}
        >
          <div className="cc-account-menu-name"><strong>{user?.fullName}</strong><span>{user?.email}</span></div>
          <Link className="cc-dropdown-item" to="/account" role="menuitem" onClick={() => setActiveMenu(null)}>Account</Link>
          <Link className="cc-dropdown-item" to="/account/change-password" role="menuitem" onClick={() => setActiveMenu(null)}>Change password</Link>
          <button className="cc-dropdown-item" type="button" role="menuitem" onClick={handleLogout}>Sign out</button>
        </Dropdown>
      </div>
    </header>
  )
}

export default Header
