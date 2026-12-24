import { useState } from 'react'

import { ClinicalShell } from './components/ClinicalShell'
import { StaffDashboard } from './components/StaffDashboard'
import { StaffOverview } from './components/StaffOverview'
import { EMRStatus } from './components/EMRStatus'
import { EMRQueue } from './components/EMRQueue'
import { EMRIntegrationCentre } from './components/EMRIntegrationCentre'
import { AccessibilityControls } from './components/AccessibilityControls'

import { LanguageProvider } from './i18n/LanguageContext'
import { useClinicalTheme } from './hooks/useClinicalTheme'

type AppMode = 'kiosk' | 'staff' | 'emr'

function AppContent() {
  const [mode, setMode] = useState<AppMode>('kiosk')
  const [kioskResetKey, setKioskResetKey] = useState(0)

  const { isDark, toggleTheme } = useClinicalTheme()

  const openPatientKiosk = () => {
    setMode('kiosk')
    setKioskResetKey((previous) => previous + 1)
  }

  const navClass = (active: boolean) =>
    `rounded-xl border px-4 py-3 text-sm font-bold transition-all duration-200
    ${
      active
        ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-slate-950 shadow-md'
        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-accent)] hover:bg-[var(--color-panel)]'
    }`

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">

      {/* MAIN NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-[var(--color-panel)] shadow-md">

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4">

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--color-accent)]">
              KiosksConnect
            </h1>

            <p className="text-xs text-[var(--color-muted)]">
              Connecting Community Healthcare to Digital Health Records
            </p>
          </div>

          <nav className="relative z-[100001] flex flex-wrap items-center gap-2">

            <button
              type="button"
              onClick={openPatientKiosk}
              className={navClass(mode === 'kiosk')}
            >
              Home
            </button>

            <button
              type="button"
              onClick={openPatientKiosk}
              className={navClass(false)}
              aria-label="Open Patient Kiosk"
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
              onClick={() => setMode('emr')}
              className={navClass(mode === 'emr')}
            >
              EMR Integration
            </button>

            {/* THEME TOGGLE */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              className="flex min-h-[46px] min-w-[145px] items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm font-bold text-[var(--color-text)] shadow-sm transition-all duration-200 hover:border-[var(--color-accent)] hover:bg-[var(--color-panel)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            >
              <span className="text-lg" aria-hidden="true">
                {isDark ? '☀️' : '🌙'}
              </span>

              <span>
                {isDark ? 'Light Mode' : 'Dark Mode'}
              </span>
            </button>

          </nav>
        </div>
      </header>

      {/* ACCESSIBILITY */}
      <div className="mx-auto max-w-7xl px-4 pt-4">
        <AccessibilityControls />
      </div>

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-7xl px-4 py-6">

        <EMRStatus />

        {mode === 'kiosk' && (
          <ClinicalShell key={kioskResetKey} />
        )}

        {mode === 'staff' && (
          <div className="space-y-6">
            <StaffOverview />
            <StaffDashboard />
          </div>
        )}

        {mode === 'emr' && (
          <div className="space-y-6">
            <EMRQueue />
            <EMRIntegrationCentre />
          </div>
        )}

      </main>

      {/* FOOTER */}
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