import { useAuthStore } from '../../stores/auth.store.js'
import { Bell, BookOpen, ClipboardList, House, Megaphone, UserRound, UserRoundPen } from 'lucide-react'
import RoleLayout from './RoleLayout.jsx'

const TrainerLayout = () => {
  const user = useAuthStore((state) => state.user)
  const iconProps = { size: 16, strokeWidth: 1.8 }
  const navigation = [
    ...(user?.approvalStatus === 'approved' ? [
      { to: '/trainer', label: 'Overview', icon: <House {...iconProps} />, end: true },
      { to: '/trainer/courses', label: 'My courses', icon: <BookOpen {...iconProps} /> },
      { to: '/trainer/requirements', label: 'Requirements', icon: <ClipboardList {...iconProps} /> },
      { to: '/trainer/announcements', label: 'Announcements', icon: <Megaphone {...iconProps} /> },
    ] : []),
    { to: '/trainer/profile', label: 'Profile', icon: <UserRoundPen {...iconProps} /> },
    { to: '/notifications', label: 'Notifications', icon: <Bell {...iconProps} /> },
    { to: '/account', label: 'Account', icon: <UserRound {...iconProps} /> },
  ]

  return <RoleLayout role="Trainer" navigation={navigation} />
}

export default TrainerLayout
