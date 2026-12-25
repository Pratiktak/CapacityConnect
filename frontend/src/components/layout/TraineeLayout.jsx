import RoleLayout from './RoleLayout.jsx'

const TraineeLayout = () => <RoleLayout role="Trainee" navigation={[{ to: '/trainee', label: 'Dashboard', icon: '⌂' }, { to: '/trainee/courses', label: 'Courses', icon: '▦' }, { to: '/trainee/enrollments', label: 'Enrollments', icon: '✓' }, { to: '/trainee/certificates', label: 'Certificates', icon: '◇' }, { to: '/trainee/feedback', label: 'Feedback', icon: '✦' }, { to: '/trainee/profile', label: 'Profile', icon: '○' }, { to: '/notifications', label: 'Notifications', icon: '♢' }, { to: '/account', label: 'Account', icon: '◉' }]} />

export default TraineeLayout
