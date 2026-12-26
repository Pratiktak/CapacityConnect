import { useRef } from 'react'
import gsap from 'gsap'
import { useThemeStore } from '../../stores/theme.store.js'

const ThemeToggle = () => {
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const iconRef = useRef(null)
  const isDark = theme === 'dark'

  const handleToggle = () => {
    toggleTheme()

    if (!iconRef.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    gsap.killTweensOf(iconRef.current)
    gsap.fromTo(
      iconRef.current,
      { rotation: -120, scale: 0.3, opacity: 0, transformOrigin: '50% 50%' },
      { rotation: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.6)' },
    )
  }

  return (
    <button
      className="cc-theme-toggle"
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      <svg
        ref={iconRef}
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {isDark ? (
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
              <line
                key={angle}
                x1="12"
                y1="2"
                x2="12"
                y2="4.5"
                transform={`rotate(${angle} 12 12)`}
              />
            ))}
          </>
        )}
      </svg>
    </button>
  )
}

export default ThemeToggle
