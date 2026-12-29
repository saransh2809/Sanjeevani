import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { AlertIcon, LockIcon } from './Icons'

const SESSION_KEY = 'kc-staff-verified'

export function StaffAuthGate({ children }: { children: ReactNode }) {
  const [checking, setChecking] = useState(true)
  const [pinRequired, setPinRequired] = useState(false)
  const [verified, setVerified] = useState(() => sessionStorage.getItem(SESSION_KEY) === 'true')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : { pin_required: false }))
      .then((data) => {
        if (!active) return
        const required = Boolean(data?.pin_required)
        setPinRequired(required)
        if (!required) setVerified(true)
      })
      .catch(() => {
        if (active) setPinRequired(false)
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => { active = false }
  }, [])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!pin.trim()) { setError('Please enter the staff access PIN.'); return }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(typeof data?.detail === 'string' ? data.detail : 'Invalid staff access PIN.')
        return
      }
      sessionStorage.setItem(SESSION_KEY, 'true')
      setVerified(true)
      setPin('')
    } catch {
      setError('Unable to reach backend to verify PIN.')
    } finally {
      setSubmitting(false)
    }
  }

  if (checking) {
    return (
      <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)] px-6 py-12 text-center text-sm text-[var(--color-muted)]">
        Checking workspace access…
      </div>
    )
  }

  if (!pinRequired || verified) {
    return <>{children}</>
  }

  return (
    <div className="mx-auto w-full max-w-md py-10">
      <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
        <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-5 text-center">
          <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <LockIcon size={18} />
          </span>
          <h2 className="mt-3 text-lg font-semibold text-[var(--color-text)]">Staff Access Required</h2>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Enter the clinic PIN configured in <span className="font-mono-num">STAFF_ACCESS_PIN</span> to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label htmlFor="staff-pin" className="mb-1.5 block text-[13px] font-medium text-[var(--color-text)]">
              Access PIN
            </label>
            <input
              id="staff-pin"
              type="password"
              autoFocus
              value={pin}
              onChange={(e) => { setPin(e.target.value); setError('') }}
              placeholder="Enter PIN"
              className="font-mono-num h-11 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
            />
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-[7px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-3 py-2 text-xs text-[var(--color-err)]">
              <AlertIcon size={14} className="shrink-0" /><span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-10 w-full rounded-[7px] bg-[var(--color-accent)] text-sm font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-60"
          >
            {submitting ? 'Verifying…' : 'Unlock Workspace'}
          </button>
        </form>
      </div>
    </div>
  )
}