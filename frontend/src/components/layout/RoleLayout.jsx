import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Breadcrumbs from '../ui/Breadcrumbs.jsx'
import Header from './Header.jsx'
import Sidebar from './Sidebar.jsx'

const getBreadcrumbs = (pathname, role) => {
  const items = [{ label: role, to: `/${role.toLowerCase()}` }]
  if (pathname === '/account') return [{ label: 'Account' }]
  if (pathname === '/notifications') return [...items, { label: 'Notifications' }]
  if (pathname === '/admin') return [{ label: 'Admin', to: '/admin' }, { label: 'Overview' }]
  if (pathname.startsWith('/admin/')) return [{ label: 'Admin', to: '/admin' }, { label: pathname.split('/')[2].replace('-', ' ') }]
  if (pathname === '/trainer') return [{ label: 'Trainer', to: '/trainer' }, { label: 'Overview' }]
  if (pathname === '/trainer/profile') return [{ label: 'Trainer', to: '/trainer' }, { label: 'Profile' }]
  if (pathname === '/trainer/courses') return [{ label: 'Trainer', to: '/trainer' }, { label: 'Courses' }]
  if (pathname === '/trainer/requirements') return [{ label: 'Trainer', to: '/trainer' }, { label: 'Requirements' }]
  if (pathname === '/trainer/announcements') return [{ label: 'Trainer', to: '/trainer' }, { label: 'Announcements' }]
  if (pathname.startsWith('/trainer/announcements/')) return [{ label: 'Trainer', to: '/trainer' }, { label: 'Announcements', to: '/trainer/announcements' }, { label: 'Announcement' }]
  if (pathname.startsWith('/trainer/course/')) return [{ label: 'Trainer', to: '/trainer' }, { label: 'Courses', to: '/trainer/courses' }, { label: pathname.endsWith('/monitoring') ? 'Monitoring' : 'Course workspace' }]
  if (pathname === '/trainee/profile') return [{ label: 'Trainee', to: '/trainee' }, { label: 'Profile' }]
  if (pathname === '/trainee/courses') return [{ label: 'Trainee', to: '/trainee' }, { label: 'Courses' }]
  if (pathname === '/trainee/enrollments') return [{ label: 'Trainee', to: '/trainee' }, { label: 'Enrollments' }]
  if (pathname === '/trainee/certificates') return [{ label: 'Trainee', to: '/trainee' }, { label: 'Certificates' }]
  if (pathname === '/trainee/feedback') return [{ label: 'Trainee', to: '/trainee' }, { label: 'Feedback' }]
  if (pathname === '/trainee/announcements') return [{ label: 'Trainee', to: '/trainee' }, { label: 'Announcements' }]
  if (pathname.startsWith('/trainee/announcements/')) return [{ label: 'Trainee', to: '/trainee' }, { label: 'Announcements', to: '/trainee/announcements' }, { label: 'Announcement' }]
  if (pathname.startsWith('/trainee/courses/')) return [{ label: 'Trainee', to: '/trainee' }, { label: 'Courses', to: '/trainee/courses' }, { label: 'Course details' }]
  if (pathname === '/account/change-password') return [{ label: 'Account', to: '/account' }, { label: 'Change password' }]
  if (pathname.endsWith('/pending-approval')) return [{ label: 'Account', to: '/account' }, { label: 'Approval pending' }]
  if (pathname.endsWith('/rejected')) return [{ label: 'Account', to: '/account' }, { label: 'Account not approved' }]
  return items
}

const RoleLayout = ({ role, navigation }) => {
  const location = useLocation()
  const [isSidebarOpen, setSidebarOpen] = useState(false)
  const breadcrumbs = getBreadcrumbs(location.pathname, role)

  return (
    <div className="cc-application-layout">
      <Sidebar role={role} navigation={navigation} isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="cc-application-main">
        <Header onMenuToggle={() => setSidebarOpen(true)} breadcrumbs={<Breadcrumbs items={breadcrumbs} />} />
        <main className="cc-content-area" aria-label={`${role} application area`} onClick={() => isSidebarOpen && setSidebarOpen(false)}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default RoleLayout
