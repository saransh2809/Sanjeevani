import { useEffect, useState } from 'react';
import './App.css';

import { ClinicalShell } from './components/ClinicalShell';
import { StaffDashboard } from './components/StaffDashboard';
import { EMRStatus } from './components/EMRStatus';
import { EMRQueue } from './components/EMRQueue';
import { LanguageProvider } from './i18n/LanguageContext';

type AppMode = 'kiosk' | 'staff';
type Theme = 'light' | 'dark';

function AppContent() {
  const [mode, setMode] = useState<AppMode>('kiosk');

  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem('kiosksconnect-theme');
    return savedTheme === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('kiosksconnect-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === 'light' ? 'dark' : 'light'));
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-icon">✚</div>

          <div>
            <h1>KiosksConnect</h1>
            <p>Community Healthcare Platform</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            className={`nav-button ${mode === 'kiosk' ? 'active' : ''}`}
            onClick={() => setMode('kiosk')}
          >
            Patient Kiosk
          </button>

          <button
            className={`nav-button ${mode === 'staff' ? 'active' : ''}`}
            onClick={() => setMode('staff')}
          >
            Staff Dashboard
          </button>

          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'night' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'night' : 'light'} mode`}
          >
            {theme === 'light' ? '🌙 Night Mode' : '☀️ Light Mode'}
          </button>
        </div>
      </header>

      <main className="app-main">
        <EMRStatus />

        {mode === 'kiosk' ? (
          <ClinicalShell />
        ) : (
          <>
            <StaffDashboard />
            <EMRQueue />
          </>
        )}
      </main>

      <footer className="app-footer">
        <p>
          © {new Date().getFullYear()} KiosksConnect
          <span> | </span>
          Connecting Community Healthcare to Digital Health Records
        </p>
      </footer>
    </div>
  );
}

function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}

export default App;