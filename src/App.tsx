import { useState } from 'react'

import { ClinicalShell } from './components/ClinicalShell'
import { StaffDashboard } from './components/StaffDashboard'
import { StaffOverview } from './components/StaffOverview'
import { EMRStatus } from './components/EMRStatus'
import { useSystemStatus } from './hooks/useSystemStatus'
import { EMRQueue } from './components/EMRQueue'
import { EMRIntegrationCentre } from './components/EMRIntegrationCentre'
import { AccessibilityControls } from './components/AccessibilityControls'
import {
  ActivityIcon,
  DatabaseIcon,
  MonitorIcon,
  MoonIcon,
  PlusIcon,
  SunIcon,
} from './components/Icons'

import { LanguageProvider, useLanguage } from './i18n/LanguageContext'
import { useClinicalTheme } from './hooks/useClinicalTheme'

type AppMode = 'kiosk' | 'staff' | 'emr'

function AppContent() {
  const [mode, setMode] = useState<AppMode>('kiosk')
  const [kioskResetKey, setKioskResetKey] = useState(0)

  const { isDark, toggleTheme } = useClinicalTheme()
  const { language, setLanguage } = useLanguage()
  const { status } = useSystemStatus()

  const openPatientKiosk = () => {
    setMode('kiosk')
    setKioskResetKey((previous) => previous + 1)
  }

  const navItems: { id: AppMode; label: string; shortLabel: string; icon: typeof MonitorIcon; onClick: () => void }[] = [
    { id: 'kiosk', label: language === 'hi' ? 'मरीज़ कियोस्क' : 'Patient Kiosk', shortLabel: language === 'hi' ? 'कियोस्क' : 'Kiosk', icon: MonitorIcon, onClick: openPatientKiosk },
    { id: 'staff', label: language === 'hi' ? 'स्टाफ डैशबोर्ड' : 'Staff Dashboard', shortLabel: language === 'hi' ? 'स्टाफ' : 'Staff', icon: ActivityIcon, onClick: () => setMode('staff') },
    { id: 'emr', label: language === 'hi' ? 'EMR एकीकरण' : 'EMR Integration', shortLabel: 'EMR', icon: DatabaseIcon, onClick: () => setMode('emr') },
  ]

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Unified 58px Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-panel)]">
        <div className="mx-auto flex min-h-[58px] max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-7">
          {/* Brand */}
          <button
            type="button"
            onClick={openPatientKiosk}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[var(--color-accent)] text-[var(--color-accent-fg)]">
              <PlusIcon size={15} strokeWidth={2.5} />
            </span>
            <span className="text-[15px] font-bold tracking-[-0.02em] text-[var(--color-text)]">
              KiosksConnect
            </span>
            <span className="hidden border-l border-[var(--color-border)] pl-2.5 text-[11.5px] font-medium text-[var(--color-muted)] md:inline">
              Sanjeevani Health Network
            </span>
          </button>

          {/* Primary Segmented Navigation */}
          <nav
            aria-label="Primary navigation"
            className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-[3px]"
          >
            {navItems.map((item) => {
              const Icon = item.icon
              const active = mode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-xs transition-colors sm:px-3 sm:text-[13px] ${
                    active
                      ? 'border border-[var(--color-border)] bg-[var(--color-panel)] font-semibold text-[var(--color-text)] shadow-[var(--shadow-soft)]'
                      : 'border border-transparent font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Icon size={14} />
                  <span className="whitespace-nowrap sm:hidden">{item.shortLabel}</span><span className="hidden whitespace-nowrap sm:inline">{item.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Utilities */}
          <div className="flex items-center gap-2">
            <EMRStatus status={status} />

            {/* Language Switcher */}
            <div
              role="group"
              aria-label="Language selection"
              className="inline-flex overflow-hidden rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)]"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                className={`h-[30px] border-r border-[var(--color-border)] px-2.5 text-xs transition-colors ${
                  language === 'en'
                    ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]'
                    : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                aria-pressed={language === 'hi'}
                className={`h-[30px] px-2.5 text-xs transition-colors ${
                  language === 'hi'
                    ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]'
                    : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                }`}
              >
                हि
              </button>
            </div>

            <AccessibilityControls />

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface)]"
            >
              {isDark ? <SunIcon size={14} /> : <MoonIcon size={14} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area — Single semantic <main> landmark */}
      <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col px-4 py-7 sm:px-7">
        {mode === 'kiosk' && <ClinicalShell key={kioskResetKey} />}

        {mode === 'staff' && (
          <div className="space-y-6">
            <StaffOverview />
            <StaffDashboard />
          </div>
        )}

        {mode === 'emr' && (
          <div className="space-y-6">
            <EMRIntegrationCentre />
            <EMRQueue />
          </div>
        )}
      </main>

      {/* Compact Status Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-panel)] px-4 py-3.5 sm:px-7">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
          <span>
            KiosksConnect · Prototype healthcare interface (not for emergency or clinical diagnosis)
          </span>
          <span className="font-mono-num">
            API: {status.backend ? 'online' : 'offline'} · DB: {status.database ? 'SQLite connected' : 'unavailable'} · Bahmni: {status.bahmniConnected ? 'connected' : 'standby'}
          </span>
        </div>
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