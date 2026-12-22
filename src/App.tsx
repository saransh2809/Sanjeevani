import { useState } from 'react'

import { ClinicalShell } from './components/ClinicalShell'
import { StaffDashboard } from './components/StaffDashboard'
import { StaffOverview } from './components/StaffOverview'
import { EMRStatus } from './components/EMRStatus'
import { EMRQueue } from './components/EMRQueue'
import { AccessibilityControls } from './components/AccessibilityControls'
import { LanguageProvider } from './i18n/LanguageContext'
import { useClinicalTheme } from './hooks/useClinicalTheme'

type AppMode = 'kiosk' | 'staff'

function AppContent() {
  const [mode, setMode] = useState<AppMode>('kiosk')
  const { isDark, toggleTheme } = useClinicalTheme()

  const navClass = (active: boolean) =>
    `rounded-xl border px-4 py-3 text-sm font-bold transition ${
      active
        ? 'border-teal-700 bg-teal-700 text-white shadow'
        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-teal-500'
    }`

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">

      <header className="sticky top-0 z-50 border-b-2 border-[var(--color-border)] bg-[var(--color-panel)] shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4">

          <div>
            <h1 className="text-2xl font-extrabold text-[var(--color-accent)]">
              KiosksConnect
            </h1>
            <p className="text-xs text-[var(--color-muted)]">
              Connecting Community Healthcare to Digital Health Records
            </p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">

            <button
              type="button"
              onClick={() => setMode('kiosk')}
              className={navClass(mode === 'kiosk')}
            >
              Home
            </button>

            <button
              type="button"
              onClick={() => setMode('kiosk')}
              className={navClass(false)}
            >
              Patient Kiosk
            </button>

            <button
              type="button"
              onClick={() => setMode('staff')}
              className={navClass(mode === 'staff')}
            >
              Staff Dashboard
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              className="flex min-w-[145px] items-center justify-center gap-2 rounded-xl border-2 border-amber-400 bg-slate-900 px-5 py-3 text-sm font-extrabold text-white shadow-lg transition hover:scale-105 hover:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-amber-300"
            >
              <span className="text-xl" aria-hidden="true">
                {isDark ? '☀️' : '🌙'}
              </span>
              <span>
                {isDark ? 'Light Mode' : 'Dark Mode'}
              </span>
            </button>

          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pt-4">
        <AccessibilityControls />
      </div>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <EMRStatus />

        {mode === 'kiosk' ? (
          <ClinicalShell />
        ) : (
          <div className="space-y-6">
            <StaffOverview />
            <StaffDashboard />
            <EMRQueue />
          </div>
        )}
      </main>

      <footer className="mt-10 border-t border-[var(--color-border)] bg-[var(--color-panel)] px-4 py-6 text-center text-sm text-[var(--color-muted)]">
        KiosksConnect — Community Healthcare Digital Connectivity
      </footer>

    </div>
  )
}

function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  )
}

export default App