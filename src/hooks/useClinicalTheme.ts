import { useEffect, useState } from 'react'

export type ClinicalTheme = 'light' | 'dark'

const STORAGE_KEY = 'kiosksconnect-theme'
const THEME_EVENT = 'kiosksconnect-theme-change'

function getSavedTheme(): ClinicalTheme {
  if (typeof window === 'undefined') return 'light'

  const savedTheme = localStorage.getItem(STORAGE_KEY)

  return savedTheme === 'dark' ? 'dark' : 'light'
}

export function useClinicalTheme() {
  const [theme, setThemeState] = useState<ClinicalTheme>(getSavedTheme)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    const syncTheme = (event: Event) => {
      const customEvent = event as CustomEvent<ClinicalTheme>
      setThemeState(customEvent.detail)
    }

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setThemeState(event.newValue === 'dark' ? 'dark' : 'light')
      }
    }

    window.addEventListener(THEME_EVENT, syncTheme)
    window.addEventListener('storage', handleStorageChange)

    return () => {
      window.removeEventListener(THEME_EVENT, syncTheme)
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [])

  const setTheme = (newTheme: ClinicalTheme) => {
    localStorage.setItem(STORAGE_KEY, newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
    setThemeState(newTheme)

    window.dispatchEvent(
      new CustomEvent(THEME_EVENT, { detail: newTheme }),
    )
  }

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light')
  }

  return {
    theme,
    setTheme,
    toggleTheme,
    isDark: theme === 'dark',
    background: 'var(--color-bg)',
    accent: 'var(--color-accent)',
    panel: 'var(--color-panel)',
  }
}