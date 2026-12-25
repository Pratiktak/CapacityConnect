import { useAuthStore } from '../../stores/auth.store.js'
import RoleLayout from './RoleLayout.jsx'

const TrainerLayout = () => {
  const user = useAuthStore((state) => state.user)
  const navigation = [
    ...(user?.approvalStatus === 'approved' ? [{ to: '/trainer', label: 'Overview', icon: '⌂' }, { to: '/trainer/courses', label: 'My courses', icon: '□' }, { to: '/trainer/requirements', label: 'Requirements', icon: '≡' }, { to: '/trainer/profile', label: 'Profile', icon: '○' }] : []),
    { to: '/notifications', label: 'Notifications', icon: '♢' },
    { to: '/account', label: 'Account', icon: '○' },
  ]

  return <RoleLayout role="Trainer" navigation={navigation} />
}

export default TrainerLayout
