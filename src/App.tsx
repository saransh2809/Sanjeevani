import { useState, useEffect } from 'react'

import './App.css'
import './kiosks-theme.css'

import { LanguageProvider } from './i18n/LanguageContext'

import { ClinicalShell } from './components/ClinicalShell'
import { StaffDashboard } from './components/StaffDashboard'
import { StaffOverview } from './components/StaffOverview'
import { EMRStatus } from './components/EMRStatus'
import { EMRQueue } from './components/EMRQueue'
import { AccessibilityControls } from './components/AccessibilityControls'
import { OfflineMode } from './components/OfflineMode'
import { EMRIntegrationCentre } from './components/EMRIntegrationCentre'
import { PatientJourney } from './components/PatientJourney'
import { PatientQR } from './components/PatientQR'
import { HealthcareAnalytics } from './components/HealthcareAnalytics'
import { PatientVisitHistory } from './components/PatientVisitHistory'
import { ReferralManagement } from './components/ReferralManagement'

type AppMode = 'kiosk' | 'staff'

type StaffTab = 'overview' | 'patients' | 'integration' | 'offline'

function AppContent() {
  const [mode, setMode] = useState<AppMode>('kiosk')

  const [staffTab, setStaffTab] = useState<StaffTab>('overview')

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('kiosksconnect-theme') === 'dark'
  })

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-theme',
      darkMode ? 'dark' : 'light'
    )

    localStorage.setItem(
      'kiosksconnect-theme',
      darkMode ? 'dark' : 'light'
    )
  }, [darkMode])

  const tabs: { id: StaffTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'patients', label: 'Patient Management' },
    { id: 'integration', label: 'EMR Integration' },
    { id: 'offline', label: 'Offline Mode' },
  ]

  return (
    <div className={`kc-app ${darkMode ? 'dark' : 'light'}`}>
      <header className="kc-header">
        <div className="kc-header-inner">
          <div className="kc-brand">
            <div className="kc-logo">K+</div>

            <div>
              <h1>KiosksConnect</h1>
              <span>Community Healthcare Platform</span>
            </div>
          </div>

          <div className="kc-header-actions">
            <button
              className="kc-nav-button"
              onClick={() => setMode('kiosk')}
              type="button"
            >
              Patient Kiosk
            </button>

            <button
              className="kc-nav-button"
              onClick={() => setMode('staff')}
              type="button"
            >
              Staff Portal
            </button>

            <button
              className="kc-nav-button"
              onClick={() => setDarkMode((previous) => !previous)}
              type="button"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? '☀ Light' : '☾ Dark'}
            </button>
          </div>
        </div>
      </header>

      <main className="kc-main">
        {mode === 'kiosk' ? (
          <ClinicalShell />
        ) : (
          <>
            <section className="kc-section">
              <div className="kc-section-heading">
                <span className="kc-eyebrow">
                  ADMINISTRATION & MONITORING
                </span>

                <h2>Healthcare Staff Portal</h2>

                <p>
                  Manage patient services, monitor system health and
                  oversee EMR integration workflows.
                </p>
              </div>
            </section>

            <nav
              className="kc-staff-tabs"
              aria-label="Staff dashboard sections"
            >
              {tabs.map((tab) => (
                <button
                  type="button"
                  key={tab.id}
                  className={`kc-staff-tab ${
                    staffTab === tab.id ? 'active' : ''
                  }`}
                  onClick={() => setStaffTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            {staffTab === 'overview' && (
              <>
                <StaffOverview />
                <EMRStatus />
                <PatientJourney />
                <HealthcareAnalytics />
              </>
            )}

            {staffTab === 'patients' && (
              <>
                <StaffDashboard />
                <PatientQR />
                <PatientVisitHistory />
                <ReferralManagement />
              </>
            )}

            {staffTab === 'integration' && (
              <>
                <EMRIntegrationCentre />
                <EMRQueue />
              </>
            )}

            {staffTab === 'offline' && (
              <OfflineMode />
            )}
          </>
        )}

        <AccessibilityControls />
      </main>

      <footer className="kc-footer">
        <strong>KiosksConnect</strong>

        <span>
          Connecting Community Healthcare to Digital Health Records.
        </span>

        <small>
          Prototype demonstration · Not for clinical diagnosis
        </small>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  )
}