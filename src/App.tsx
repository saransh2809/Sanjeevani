import { useState } from 'react'

import { ClinicalShell } from './components/ClinicalShell'
import { StaffDashboard } from './components/StaffDashboard'
import { StaffOverview } from './components/StaffOverview'
import { EMRStatus } from './components/EMRStatus'
import { useSystemStatus } from './hooks/useSystemStatus'
import { EMRQueue } from './components/EMRQueue'
import { EMRIntegrationCentre } from './components/EMRIntegrationCentre'
import { AccessibilityControls } from './components/AccessibilityControls'
import { StaffAuthGate } from './components/StaffAuthGate'
import {
  ActivityIcon,
  DatabaseIcon,
  HomeIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
  UserPlusIcon,
} from './components/Icons'

import { LanguageProvider, useLanguage } from './i18n/LanguageContext'
import { CentreProvider } from './contexts/CentreContext'
import { useClinicalTheme } from './hooks/useClinicalTheme'

type NavRoute = 'home' | 'register' | 'search' | 'staff' | 'emr'

function AppContent() {
  const [route, setRoute] = useState<NavRoute>('home')
  const [shellKey, setShellKey] = useState(0)

  const { isDark, toggleTheme } = useClinicalTheme()
  const { language, setLanguage } = useLanguage()
  const { status } = useSystemStatus()
  const hi = language === 'hi'

  const navigate = (next: NavRoute) => {
    setRoute(next)
    if (next === 'home' || next === 'register' || next === 'search') {
      setShellKey((prev) => prev + 1)
    }
  }

  const navItems: { id: NavRoute; label: string; shortLabel: string; icon: typeof HomeIcon }[] = [
    { id: 'home', label: hi ? 'होम' : 'Home', shortLabel: hi ? 'होम' : 'Home', icon: HomeIcon },
    { id: 'register', label: hi ? 'पंजीकरण' : 'Patient Registration', shortLabel: hi ? 'पंजीकरण' : 'Register', icon: UserPlusIcon },
    { id: 'search', label: hi ? 'मरीज़ खोजें' : 'Patient Search', shortLabel: hi ? 'खोजें' : 'Search', icon: SearchIcon },
    { id: 'staff', label: hi ? 'स्टाफ डैशबोर्ड' : 'Staff Dashboard', shortLabel: hi ? 'स्टाफ' : 'Staff', icon: ActivityIcon },
    { id: 'emr', label: hi ? 'EMR एकीकरण' : 'EMR Integration', shortLabel: 'EMR', icon: DatabaseIcon },
  ]

  const kioskInitialScreen = route === 'register' ? 'new' : route === 'search' ? 'existing' : 'home'
  const showKioskShell = route === 'home' || route === 'register' || route === 'search'

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Unified Horizontal Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-panel)] shadow-[var(--shadow-soft)]">
        <div className="mx-auto flex min-h-[64px] max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 xl:flex-nowrap">
          {/* Left: Actual JSS Logo + App Identification */}
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Jan Swasthya Sahyog Home"
            className="flex shrink-0 items-center gap-3"
          >
            <img
              src="/jss-logo.jpg"
              alt="Jan Swasthya Sahyog — People's Health Support Group"
              className="h-8 w-auto rounded-[5px] object-contain sm:h-9"
            />
            <span className="hidden h-7 w-px bg-[var(--color-border)] 2xl:block" aria-hidden="true" />
            <span className="hidden text-left leading-tight 2xl:block">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-accent)]">
                {hi ? 'पंजीकरण प्रणाली' : 'Registration System'}
              </span>
              <span className="block text-[10px] text-[var(--color-muted)]">
                {hi ? 'Bahmni EMR से जुड़ा' : 'Bahmni EMR Bridge'}
              </span>
            </span>
          </button>

          {/* Centre: Primary Horizontal Navigation */}
          <nav
            aria-label="Primary navigation"
            className="flex max-w-full items-center gap-1 overflow-x-auto py-0.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon
              const active = route === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs transition-colors xl:px-3 xl:text-[12.5px] ${
                    active
                      ? 'bg-[var(--color-accent)] font-semibold text-[var(--color-accent-fg)] shadow-[var(--shadow-soft)]'
                      : 'font-medium text-[var(--color-text)] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent)]'
                  }`}
                >
                  <Icon size={14} />
                  <span className="whitespace-nowrap lg:hidden">{item.shortLabel}</span>
                  <span className="hidden whitespace-nowrap lg:inline">{item.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Right: Live System Status Dots + Language + Accessibility + Theme */}
          <div className="flex shrink-0 items-center gap-1.5">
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
                className={`h-[30px] border-r border-[var(--color-border)] px-2 text-xs transition-colors ${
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
                className={`h-[30px] px-2 text-xs transition-colors ${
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
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent)]"
            >
              {isDark ? <SunIcon size={14} /> : <MoonIcon size={14} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col px-4 py-6 sm:px-7 sm:py-8">
        {showKioskShell && (
          <ClinicalShell
            key={shellKey}
            initialScreen={kioskInitialScreen}
            onScreenChange={(screen) => {
              if (screen === 'home') setRoute('home')
              else if (screen === 'new') setRoute('register')
              else if (screen === 'existing') setRoute('search')
            }}
          />
        )}

        {route === 'staff' && (
          <StaffAuthGate>
            <div className="space-y-6">
              <StaffOverview />
              <StaffDashboard />
            </div>
          </StaffAuthGate>
        )}

        {route === 'emr' && (
          <StaffAuthGate>
            <div className="space-y-6">
              <EMRIntegrationCentre />
              <EMRQueue />
            </div>
          </StaffAuthGate>
        )}
      </main>

      {/* Minimal Institutional Footer */}
      <footer className="border-t border-[var(--color-border)] bg-[var(--color-panel)] px-4 py-4 sm:px-7">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
          <span>
            <strong className="font-semibold text-[var(--color-accent)]">Jan Swasthya Sahyog (JSS)</strong>
            <span className="mx-2 text-[var(--color-border-strong)]">|</span>
            People&apos;s Health Support Group
            <span className="mx-2 text-[var(--color-border-strong)]">·</span>
            Patient Registration &amp; Identification System
          </span>
          <span className="text-[var(--color-muted)]">
            Healthcare information system — authorised staff use only.
          </span>
        </div>
      </footer>
    </div>
  )
}

function App() {
  return (
    <LanguageProvider>
      <CentreProvider>
        <AppContent />
      </CentreProvider>
    </LanguageProvider>
  )
}

export default App
