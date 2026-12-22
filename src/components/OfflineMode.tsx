import { useEffect, useState } from 'react'

type ConnectionStatus = 'online' | 'offline'

export function OfflineMode() {
  const [connection, setConnection] = useState<ConnectionStatus>(
    navigator.onLine ? 'online' : 'offline'
  )

  const [pendingCount, setPendingCount] = useState(() => {
    const saved = localStorage.getItem('kc-demo-pending-count')
    return saved ? Number(saved) : 0
  })

  useEffect(() => {
    const updateConnection = () => {
      setConnection(navigator.onLine ? 'online' : 'offline')
    }

    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)

    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
    }
  }, [])

  const addDemoActivity = () => {
    const updated = pendingCount + 1
    setPendingCount(updated)
    localStorage.setItem('kc-demo-pending-count', String(updated))
  }

  const clearDemoActivities = () => {
    setPendingCount(0)
    localStorage.setItem('kc-demo-pending-count', '0')
  }

  return (
    <section className="kc-section">
      <div className="kc-offline-card">
        <div className="kc-offline-heading">
          <div>
            <span className="kc-eyebrow">CONNECTIVITY MONITOR</span>
            <h2>Offline-Ready Mode</h2>
            <p>
              Connectivity monitoring for community healthcare kiosks.
            </p>
          </div>

          <span
            className={`kc-connection-badge ${
              connection === 'online' ? 'is-online' : 'is-offline'
            }`}
          >
            <span className="kc-status-dot" />
            {connection === 'online' ? 'Online' : 'Offline'}
          </span>
        </div>

        <div className="kc-offline-grid">
          <div className="kc-offline-stat">
            <span className="kc-stat-icon">◉</span>
            <div>
              <strong>
                {connection === 'online' ? 'Connected' : 'Disconnected'}
              </strong>
              <small>Network status</small>
            </div>
          </div>

          <div className="kc-offline-stat">
            <span className="kc-stat-icon">▤</span>
            <div>
              <strong>{pendingCount}</strong>
              <small>Demo pending activities</small>
            </div>
          </div>
        </div>

        <div className="kc-offline-message">
          {connection === 'online' ? (
            <p>
              Internet connection is available. The kiosk can communicate
              with its configured backend.
            </p>
          ) : (
            <p>
              Internet connection is unavailable. Live backend communication
              may not work until connectivity is restored.
            </p>
          )}
        </div>

        <div className="kc-offline-actions">
          <button
            type="button"
            className="kc-primary-button"
            onClick={addDemoActivity}
          >
            + Add Demo Activity
          </button>

          <button
            type="button"
            className="kc-secondary-button"
            onClick={clearDemoActivities}
          >
            Clear Demo Queue
          </button>
        </div>

        <small className="kc-offline-note">
          Prototype demonstration only: demo activities are stored locally
          in this browser and are not patient records or Bahmni sync jobs.
        </small>
      </div>
    </section>
  )
}