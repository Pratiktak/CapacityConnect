
import { useEffect, useRef } from 'react'
import { BrowserRouter, useLocation } from 'react-router-dom'
import LocomotiveScroll from 'locomotive-scroll'
import AppRouter from './app/router.jsx'
import AuthBootstrap from './components/routing/AuthBootstrap.jsx'
import { setLocomotiveScroll } from './lib/locomotive.js'
import { useThemeStore } from './stores/theme.store.js'

const AppContent = () => {
  const location = useLocation()
  const locomotiveRef = useRef(null)
  const initializeTheme = useThemeStore((state) => state.initialize)

  useEffect(() => {
    initializeTheme()
  }, [initializeTheme])

  useEffect(() => {
    const isPublicPage = location.pathname === '/' || location.pathname === '/achievements'
    if (!isPublicPage) {
      setLocomotiveScroll(null)
      locomotiveRef.current = null
      return undefined
    }

    const instance = new LocomotiveScroll()

    locomotiveRef.current = instance
    setLocomotiveScroll(instance)

    return () => {
      setLocomotiveScroll(null)
      locomotiveRef.current = null
      instance.destroy()
    }
  }, [location.pathname])


  useEffect(() => {
    let frameId
    let attempts = 0

    const handleNavigationScroll = () => {
      if (!location.hash) {
        window.scrollTo({ top: 0, behavior: 'instant' })
        return
      }

      const targetId = decodeURIComponent(location.hash.slice(1))
      const target = document.getElementById(targetId)

      if (!target) {
        if (attempts < 60) {
          attempts += 1
          frameId = requestAnimationFrame(handleNavigationScroll)
        }
        return
      }

      const targetPosition =
        target.getBoundingClientRect().top + window.scrollY - 88

      window.scrollTo({
        top: targetPosition,
        behavior: 'smooth',
      })
    }

    frameId = requestAnimationFrame(() => {
      frameId = requestAnimationFrame(handleNavigationScroll)
    })

    return () => cancelAnimationFrame(frameId)
  }, [location.pathname, location.hash])


  return (
    <AuthBootstrap>
      <AppRouter />
    </AuthBootstrap>
  )
}

const App = () => (
  <BrowserRouter>
    <AppContent />
  </BrowserRouter>
)

export default App
