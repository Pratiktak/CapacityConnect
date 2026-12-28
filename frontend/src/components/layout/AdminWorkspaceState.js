import { createContext, useContext } from 'react'

export const emptyAchievementForm = () => ({
  title: '',
  description: '',
  imageUrl: '',
  imageMode: 'url',
  imageFile: null,
})

export const AdminWorkspaceStateContext = createContext(null)

export const useAdminWorkspaceState = () => {
  const context = useContext(AdminWorkspaceStateContext)
  if (!context) throw new Error('useAdminWorkspaceState must be used within AdminWorkspaceStateContext')
  return context
}
