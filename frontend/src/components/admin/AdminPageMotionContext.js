import { createContext, useContext } from 'react'

export const AdminPageMotionContext = createContext(false)
export const useAdminPageMotion = () => useContext(AdminPageMotionContext)
