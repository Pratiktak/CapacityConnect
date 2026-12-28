import { create } from 'zustand'
import gsap from 'gsap'

const THEME_STORAGE_KEY = 'capacity-connect-theme'
const themeColorVariables = [
  '--cc-color-primary',
  '--cc-color-primary-hover',
  '--cc-color-primary-active',
  '--cc-color-primary-focus',
  '--cc-color-on-primary',
  '--cc-color-canvas',
  '--cc-color-canvas-soft',
  '--cc-color-surface',
  '--cc-color-surface-1',
  '--cc-color-surface-2',
  '--cc-color-surface-3',
  '--cc-color-surface-4',
  '--cc-color-secondary',
  '--cc-color-ink',
  '--cc-color-ink-secondary',
  '--cc-color-ink-muted',
  '--cc-color-ink-faint',
  '--cc-color-ink-tertiary',
  '--cc-color-hairline',
  '--cc-color-hairline-strong',
  '--cc-color-hairline-tertiary',
  '--cc-color-input-border',
  '--cc-color-inverse-canvas',
  '--cc-color-inverse-surface-1',
  '--cc-color-inverse-surface-2',
  '--cc-color-inverse-ink',
  '--cc-color-brand-secure',
  '--cc-color-hero-surface',
  '--cc-color-hero-ink',
  '--cc-color-hero-muted',
]

const isTheme = (value) => value === 'light' || value === 'dark'

const getSystemTheme = () => (
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
)

const getStoredTheme = () => {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(storedTheme) ? storedTheme : null
  } catch {
    return null
  }
}

const getInitialTheme = () => {
  if (typeof document === 'undefined') return 'light'
  const documentTheme = document.documentElement.dataset.theme
  return isTheme(documentTheme) ? documentTheme : getStoredTheme() || getSystemTheme()
}

const saveTheme = (theme) => {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Persistence is optional when storage is unavailable or restricted.
  }
}

const readColorVariables = (root) => {
  const computed = window.getComputedStyle(root)
  return Object.fromEntries(
    themeColorVariables.map((variable) => [variable, computed.getPropertyValue(variable).trim()]),
  )
}

let themeTween = null

const applyTheme = (theme) => {
  const root = document.documentElement
  themeTween?.kill()

  const previousValues = readColorVariables(root)
  root.dataset.theme = theme
  const targetValues = readColorVariables(root)
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (reducedMotion) {
    themeColorVariables.forEach((variable) => root.style.removeProperty(variable))
    return
  }

  themeColorVariables.forEach((variable) => {
    root.style.setProperty(variable, previousValues[variable])
  })

  themeTween = gsap.to(root, {
    ...targetValues,
    duration: 0.5,
    ease: 'power2.inOut',
    onComplete: () => {
      themeColorVariables.forEach((variable) => root.style.removeProperty(variable))
      themeTween = null
    },
  })
}

export const useThemeStore = create((set, get) => ({
  theme: getInitialTheme(),
  initialize: () => {
    const theme = getInitialTheme()
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme
    }
    set({ theme })
  },
  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark'
    applyTheme(nextTheme)
    saveTheme(nextTheme)
    set({ theme: nextTheme })
  },
}))

