import { useAuthStore } from '../../stores/auth.store.js'
import AdminLayout from './AdminLayout.jsx'
import TrainerLayout from './TrainerLayout.jsx'
import TraineeLayout from './TraineeLayout.jsx'

const ApplicationLayout = () => {
  const role = useAuthStore((state) => state.user?.role)

  if (role === 'admin') return <AdminLayout />
  if (role === 'trainer') return <TrainerLayout />
  return <TraineeLayout />
}

export default ApplicationLayout
