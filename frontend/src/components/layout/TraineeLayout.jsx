import RoleLayout from './RoleLayout.jsx'
import { House, BookOpen, CircleCheck, Certificate, MessageSquareMore, Megaphone, Bell, UserRound, UserRoundPen} from 'lucide-react'

const iconProps = { size: 16, strokeWidth: 1.8 }

const TraineeLayout = () => (
  <RoleLayout
    role="Trainee"
    navigation={[
      { to: '/trainee', label: 'Dashboard', icon: <House {...iconProps} />, end: true },
      { to: '/trainee/courses', label: 'Courses', icon: <BookOpen {...iconProps} /> },
      { to: '/trainee/enrollments', label: 'Enrollments', icon: <CircleCheck {...iconProps} /> },
      { to: '/trainee/certificates', label: 'Certificates', icon: <Certificate {...iconProps} /> },
      { to: '/trainee/feedback', label: 'Feedback', icon: <MessageSquareMore {...iconProps} /> },
      { to: '/trainee/announcements', label: 'Announcements', icon: <Megaphone {...iconProps} /> },
      { to: '/trainee/profile', label: 'Profile', icon: <UserRoundPen {...iconProps} /> },
      { to: '/notifications', label: 'Notifications', icon: <Bell {...iconProps} /> },
      { to: '/account', label: 'Account', icon: <UserRound {...iconProps} /> },
    ]}
  />
)

export default TraineeLayout
