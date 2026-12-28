import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import RoleLayout from './RoleLayout.jsx'
import { AdminWorkspaceStateContext, emptyAchievementForm } from './AdminWorkspaceState.js'
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Certificate,
  CircleCheck,
  ClipboardList,
  Database,
  House,
  Megaphone,
  MessageSquareMore,
  Trash2,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react'

const iconProps = { size: 16, strokeWidth: 1.8 }

const AdminLayout = () => {
  const location = useLocation()
  const previousPathRef = useRef(location.pathname)
  const [achievementForm, setAchievementForm] = useState(emptyAchievementForm)
  const [editingAchievement, setEditingAchievement] = useState('')

  useEffect(() => {
    const leftAchievements = previousPathRef.current === '/admin/achievements' && location.pathname !== '/admin/achievements'
    if (leftAchievements && !editingAchievement) setAchievementForm(emptyAchievementForm())
    previousPathRef.current = location.pathname
  }, [editingAchievement, location.pathname])

  return (
    <AdminWorkspaceStateContext.Provider value={{ achievementForm, setAchievementForm, editingAchievement, setEditingAchievement }}>
    <RoleLayout
      role="Admin"
      navigation={[
      { to: '/admin', label: 'Overview', icon: <House {...iconProps} />, end: true },
      { to: '/admin/users', label: 'Users', icon: <Users {...iconProps} /> },
      { to: '/admin/trainers', label: 'Trainers', icon: <UserCheck {...iconProps} /> },
      { to: '/admin/courses', label: 'Courses', icon: <BookOpen {...iconProps} /> },
      { to: '/admin/enrollments', label: 'Enrollments', icon: <CircleCheck {...iconProps} /> },
      { to: '/admin/requirements', label: 'Requirements', icon: <ClipboardList {...iconProps} /> },
      { to: '/admin/master-data', label: 'Master data', icon: <Database {...iconProps} /> },
      { to: '/admin/reports', label: 'Reports', icon: <BarChart3 {...iconProps} /> },
      { to: '/admin/announcements', label: 'Announcements', icon: <Megaphone {...iconProps} /> },
      { to: '/admin/achievements', label: 'Achievements', icon: <Award {...iconProps} /> },
      { to: '/admin/cleanup', label: 'Cleanup', icon: <Trash2 {...iconProps} /> },
      { to: '/admin/certificates', label: 'Certificates', icon: <Certificate {...iconProps} /> },
      { to: '/admin/feedback', label: 'Feedback', icon: <MessageSquareMore {...iconProps} /> },
      { to: '/notifications', label: 'Notifications', icon: <Bell {...iconProps} /> },
      { to: '/account', label: 'Account', icon: <UserRound {...iconProps} /> },
      ]}
    />
    </AdminWorkspaceStateContext.Provider>
  )
}

export default AdminLayout
