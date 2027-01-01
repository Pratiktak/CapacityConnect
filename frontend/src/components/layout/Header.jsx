import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { useAuthStore } from '../../stores/auth.store.js'
import { useNotificationStore } from '../../stores/notification.store.js'
import Button from '../ui/Button.jsx'
import Dropdown from '../ui/Dropdown.jsx'
import ErrorState from '../ui/ErrorState.jsx'
import LoadingState from '../ui/LoadingState.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'
import FormFeedback from '../auth/FormFeedback.jsx'
import {
  Award,
  Bell,
  BookCheck,
  ChartColumn,
  ClipboardList,
  Megaphone,
  UserCheck,
  UserPlus,
} from 'lucide-react'

const notificationIcons = {
  trainer_approval: UserCheck,
  course_assignment: ClipboardList,
  course_update: BookCheck,
  assessment: ChartColumn,
  enrollment: UserPlus,
  announcement: Megaphone,
  certificate: Award,
  general: Bell,
}

const NotificationTypeIcon = ({ type }) => {
  const Icon = notificationIcons[type] || Bell

  return (
    <span className="cc-notification-type-icon" aria-hidden="true">
      <Icon size={16} strokeWidth={1.7} />
    </span>
  )
}

const formatNotificationTime = (value) => {
  if (!value) return ''

  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) return ''

  const differenceInSeconds = (timestamp - Date.now()) / 1000
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
  ]
  const [unit, secondsPerUnit] = units.find(([, seconds]) => Math.abs(differenceInSeconds) >= seconds) || units[units.length - 1]
  const valueInUnits = Math.round(differenceInSeconds / secondsPerUnit)

  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(valueInUnits, unit)
}

const Header = ({ onMenuToggle, breadcrumbs }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const notifications = useNotificationStore((state) => state.notifications)
  const isLoading = useNotificationStore((state) => state.isLoading)
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds)
  const isMarkingAll = useNotificationStore((state) => state.isMarkingAll)
  const notificationError = useNotificationStore((state) => state.error)
  const fetchUnreadCount = useNotificationStore((state) => state.fetchUnreadCount)
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications)
  const markAsRead = useNotificationStore((state) => state.markAsRead)
  const markAllAsRead = useNotificationStore((state) => state.markAllAsRead)
  const resetNotifications = useNotificationStore((state) => state.reset)
  const [activeMenu, setActiveMenu] = useState(null)
  const [logoutError, setLogoutError] = useState('')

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
    if (
      menu === 'notifications' &&
      nextMenu === 'notifications' &&
      location.pathname !== '/notifications'
    ) {
      fetchNotifications().catch(() => undefined)
    }
  }

  const handleLogout = async () => {
    setActiveMenu(null)
    setLogoutError('')
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(getApiErrorMessage(error))
    }
  }

  return (
    <header className="cc-app-header">
      {logoutError ? <div className="cc-header-logout-error"><FormFeedback error={logoutError} /></div> : null}
      <div className="cc-header-leading">
        <Button variant="icon" className="cc-mobile-menu-button" aria-label="Open navigation" onClick={onMenuToggle}>☰</Button>
        <div className="cc-header-breadcrumbs">{breadcrumbs}</div>
      </div>
      <div className="cc-header-actions">
        <ThemeToggle />
        <Dropdown
          className="cc-notification-dropdown"
          label={<span aria-label={`${unreadCount} unread notifications`}>
            <Bell size={16} strokeWidth={1.8} />
            {unreadCount > 0 ? <span className="cc-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}</span>}
          isOpen={activeMenu === 'notifications'}
          onToggle={() => toggleMenu('notifications')}
        >
          <div className="cc-notification-menu-header">
            <div className="cc-notification-menu-title">
              <strong className="cc-type-title">Notifications</strong>
              {unreadCount > 0 ? <span className="cc-notification-new-pill">{unreadCount} new</span> : null}
            </div>
            {unreadCount > 0 ? <button className="cc-auth-link cc-notification-read-all" type="button" disabled={isMarkingAll || Object.keys(pendingReadIds).length > 0} onClick={() => markAllAsRead().catch(() => undefined)}>{isMarkingAll ? 'Marking…' : 'Mark all read'}</button> : null}
          </div>
          {isLoading && !notifications.length ? <LoadingState label="Loading notifications…" /> : null}
          {notificationError ? <ErrorState message={getApiErrorMessage(notificationError)} /> : null}
          {!isLoading && !notificationError && notifications.length === 0 ? <p className="cc-type-body-sm cc-notification-empty">You&apos;re all caught up</p> : null}
          <div className="cc-notification-list" data-lenis-prevent>
            {notifications.slice(0, 5).map((notification) => (
              <button className={`cc-notification-item ${notification.isRead ? '' : 'is-unread'}`} type="button" key={notification._id} onClick={() => { setActiveMenu(null); markAsRead(notification._id).catch(() => undefined) }}>
                <NotificationTypeIcon type={notification.type} />
                <span className="cc-notification-item-content">
                  <span className="cc-notification-item-heading">
                    {!notification.isRead ? <><span className="cc-notification-unread-dot" aria-hidden="true" /><span className="cc-visually-hidden">Unread</span></> : null}
                    <span className="cc-notification-item-title">{notification.title}</span>
                  </span>
                  <span className="cc-notification-item-message">{notification.message}</span>
                  <time className="cc-type-caption cc-notification-item-time" dateTime={notification.createdAt}>{formatNotificationTime(notification.createdAt)}</time>
                </span>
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
