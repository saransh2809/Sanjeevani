import { useCallback, useState, type FormEvent } from 'react'
import { PatientQR } from './PatientQR'
import { QRScanner } from './QRScanner'
import { AlertIcon, CheckIcon, PlusIcon, QrIcon, RefreshIcon, SearchIcon } from './Icons'

interface Patient {
  patient_id: string
  name: string
  age: number
  gender: string
  mobile: string
  village: string
  dob?: string | null
  aadhaar_last4?: string | null
  abha_id?: string | null
  abha_address?: string | null
}

interface Visit {
  visit_id: string
  patient_id: string
  symptoms: string
  temperature: number | null
  systolic_bp: number | null
  diastolic_bp: number | null
  pulse: number | null
  spo2: number | null
  weight: number | null
  status: string
  created_at: string
}

interface VisitForm {
  symptoms: string; temperature: string; systolic_bp: string; diastolic_bp: string; pulse: string; spo2: string; weight: string
}

const EMPTY_FORM: VisitForm = { symptoms: '', temperature: '', systolic_bp: '', diastolic_bp: '', pulse: '', spo2: '', weight: '' }

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'referred', label: 'Referred' },
]

function parseApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback
  const detail = (data as Record<string, unknown>).detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => (item && typeof item === 'object' && typeof (item as Record<string, unknown>).msg === 'string' ? String((item as Record<string, unknown>).msg) : null))
      .filter((m): m is string => m !== null)
    if (msgs.length > 0) return msgs.join('. ')
  }
  return fallback
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'completed': return 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
    case 'in_progress': return 'border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info)]'
    case 'pending': return 'border-[var(--color-warn-border)] bg-[var(--color-warn-bg)] text-[var(--color-warn)]'
    default: return 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
  }
}

const inputClass =
  'h-10 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20'

export function StaffDashboard() {
  const [mobile, setMobile] = useState('')
  const [patient, setPatient] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [form, setForm] = useState<VisitForm>({ ...EMPTY_FORM })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [showScanner, setShowScanner] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  const notify = (text: string, error = false) => { setMessage(text); setIsError(error) }

  const loadPatientVisits = async (patientId: string) => {
    try {
      const res = await fetch(`/api/visits/patient/${encodeURIComponent(patientId)}`)
      if (!res.ok) { setVisits([]); return }
      const data = await res.json()
      setVisits(Array.isArray(data) ? data : [])
    } catch {
      setVisits([])
    }
  }

  const displayPatient = useCallback(async (raw: Patient | Record<string, unknown>) => {
    const p = raw as Patient
    setPatient(p)
    setMobile(p.mobile)
    setShowScanner(false)
    setShowForm(false)
    setShowQr(false)
    setForm({ ...EMPTY_FORM })
    notify(`Loaded record for ${p.name}.`)
    await loadPatientVisits(p.patient_id)
  }, [])

  const searchPatient = async () => {
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      notify('Enter a valid 10-digit mobile number starting with 6–9.', true)
      return
    }
    setLoading(true); setMessage(''); setPatient(null); setVisits([]); setShowForm(false); setShowQr(false)
    try {
      const res = await fetch(`/api/patients/lookup?mobile=${encodeURIComponent(mobile)}`)
      if (res.status === 404) { notify('No patient record found for that mobile number.', true); return }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      await displayPatient(await res.json())
    } catch {
      notify('Unable to connect to the backend server.', true)
    } finally {
      setLoading(false)
    }
  }

  const createVisit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!patient) return
    if (!form.symptoms.trim()) { notify('Please enter the reported symptoms.', true); return }

    setSaving(true); setMessage('')
    const payload = {
      patient_id: patient.patient_id,
      symptoms: form.symptoms.trim(),
      temperature: form.temperature ? Number(form.temperature) : null,
      systolic_bp: form.systolic_bp ? Number(form.systolic_bp) : null,
      diastolic_bp: form.diastolic_bp ? Number(form.diastolic_bp) : null,
      pulse: form.pulse ? Number(form.pulse) : null,
      spo2: form.spo2 ? Number(form.spo2) : null,
      weight: form.weight ? Number(form.weight) : null,
    }

    try {
      const res = await fetch('/api/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(parseApiError(errData, 'Visit record could not be saved.'))
      }
      notify('Visit record saved successfully.')
      setForm({ ...EMPTY_FORM })
      setShowForm(false)
      await loadPatientVisits(patient.patient_id)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save visit record.', true)
    } finally {
      setSaving(false)
    }
  }

  const updateVisitStatus = async (visitId: string, status: string) => {
    try {
      const res = await fetch(`/api/visits/${encodeURIComponent(visitId)}/status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(parseApiError(errData, 'Visit status update failed.'))
      }
      setVisits((prev) => prev.map((v) => (v.visit_id === visitId ? { ...v, status } : v)))
      notify('Visit status updated.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update visit status.', true)
    }
  }

  const latestVisit = visits[0] ?? null

  const vitalsFields: { field: keyof VisitForm; label: string; unit: string; min: number; max: number }[] = [
    { field: 'temperature', label: 'Temperature', unit: '°C', min: 25, max: 45 },
    { field: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg', min: 40, max: 300 },
    { field: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg', min: 20, max: 200 },
    { field: 'pulse', label: 'Pulse', unit: 'bpm', min: 20, max: 250 },
    { field: 'spo2', label: 'SpO₂', unit: '%', min: 50, max: 100 },
    { field: 'weight', label: 'Weight', unit: 'kg', min: 1, max: 500 },
  ]

  return (
    <div className="space-y-5">
      {showScanner && (
        <QRScanner onPatientFound={displayPatient} onClose={() => setShowScanner(false)} />
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[380px_1fr]">
        {/* Left column: Patient lookup + active profile */}
        <div className="space-y-4">
          <section className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold text-[var(--color-text)]">Patient Lookup</h2>
              <button
                type="button"
                onClick={() => { setMessage(''); setShowScanner((s) => !s) }}
                className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-[11.5px] font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
              >
                <QrIcon size={13} />
                <span>{showScanner ? 'Hide Scanner' : 'Scan QR'}</span>
              </button>
            </div>

            <div className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <SearchIcon size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  onKeyDown={(e) => { if (e.key === 'Enter') void searchPatient() }}
                  placeholder="10-digit mobile number"
                  aria-label="Patient mobile number"
                  className="font-mono-num h-10 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] pl-9 pr-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
                />
              </div>
              <button
                type="button"
                onClick={() => void searchPatient()}
                disabled={loading}
                className="inline-flex h-10 items-center rounded-[7px] bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-60"
              >
                {loading ? '…' : 'Search'}
              </button>
            </div>

            <p className="mt-2 text-[11.5px] text-[var(--color-muted)]">
              Enter a registered 10-digit mobile number (starts with 6–9) or scan a patient QR card.
            </p>

            {message && (
              <div
                role={isError ? 'alert' : 'status'}
                className={`mt-3 flex items-start gap-2 rounded-[7px] border px-3 py-2 text-xs font-medium ${
                  isError
                    ? 'border-[var(--color-err-border)] bg-[var(--color-err-bg)] text-[var(--color-err)]'
                    : 'border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] text-[var(--color-ok)]'
                }`}
              >
                {isError ? <AlertIcon size={14} className="mt-0.5 shrink-0" /> : <CheckIcon size={14} className="mt-0.5 shrink-0" />}
                <span>{message}</span>
              </div>
            )}
          </section>

          {patient ? (
            <section className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-[var(--color-text)]">{patient.name}</h3>
                  <p className="font-mono-num mt-0.5 truncate text-[11.5px] text-[var(--color-muted)]">
                    {patient.patient_id.slice(0, 12)} · {patient.village}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--color-ok-border)] bg-[var(--color-ok-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-ok)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-ok)]" />
                  Active
                </span>
              </div>

              <div className="grid grid-cols-2 divide-x divide-[var(--color-border)] border-b border-[var(--color-border)]">
                <div className="px-5 py-3">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">Age / Gender</p>
                  <p className="mt-0.5 text-[13.5px] font-medium capitalize text-[var(--color-text)]">{patient.age} yrs · {patient.gender}</p>
                </div>
                <div className="px-5 py-3">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">Mobile</p>
                  <p className="font-mono-num mt-0.5 text-[13px] font-medium text-[var(--color-text)]">{patient.mobile}</p>
                </div>
              </div>

              {(patient.abha_id || patient.aadhaar_last4 || patient.abha_address) && (
                <div className="space-y-1 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2.5 text-[11.5px]">
                  {patient.abha_id && (
                    <p className="font-mono-num text-[var(--color-text)]">
                      <span className="text-[var(--color-muted)]">ABHA ID: </span>{patient.abha_id}
                    </p>
                  )}
                  {patient.abha_address && (
                    <p className="font-mono-num text-[var(--color-text-secondary)]">
                      <span className="text-[var(--color-muted)]">ABHA Addr: </span>{patient.abha_address}
                    </p>
                  )}
                  {patient.aadhaar_last4 && (
                    <p className="font-mono-num text-[var(--color-text-secondary)]">
                      <span className="text-[var(--color-muted)]">Aadhaar: </span>XXXX-XXXX-{patient.aadhaar_last4}
                    </p>
                  )}
                </div>
              )}

              <div className="p-5">
                <p className="mb-2.5 text-xs font-semibold text-[var(--color-text-secondary)]">Latest Triage Vitals</p>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5">
                    <p className="text-[10px] font-medium uppercase text-[var(--color-muted)]">Temp</p>
                    <p className="font-mono-num mt-0.5 text-[13.5px] font-semibold">{latestVisit?.temperature != null ? `${latestVisit.temperature}°C` : '—'}</p>
                  </div>
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5">
                    <p className="text-[10px] font-medium uppercase text-[var(--color-muted)]">BP</p>
                    <p className="font-mono-num mt-0.5 text-[13.5px] font-semibold">{latestVisit?.systolic_bp != null && latestVisit?.diastolic_bp != null ? `${latestVisit.systolic_bp}/${latestVisit.diastolic_bp}` : '—'}</p>
                  </div>
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5">
                    <p className="text-[10px] font-medium uppercase text-[var(--color-muted)]">SpO₂</p>
                    <p className="font-mono-num mt-0.5 text-[13.5px] font-semibold text-[var(--color-ok)]">{latestVisit?.spo2 != null ? `${latestVisit.spo2}%` : '—'}</p>
                  </div>
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5">
                    <p className="text-[10px] font-medium uppercase text-[var(--color-muted)]">Pulse</p>
                    <p className="font-mono-num mt-0.5 text-[13.5px] font-semibold">{latestVisit?.pulse != null ? `${latestVisit.pulse}` : '—'}</p>
                  </div>
                  <div className="rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5">
                    <p className="text-[10px] font-medium uppercase text-[var(--color-muted)]">Weight</p>
                    <p className="font-mono-num mt-0.5 text-[13.5px] font-semibold">{latestVisit?.weight != null ? `${latestVisit.weight} kg` : '—'}</p>
                  </div>
                  <button type="button" onClick={() => setShowQr((s) => !s)} className="rounded-[7px] border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] p-2.5 text-center text-[11.5px] font-semibold text-[var(--color-accent)] hover:brightness-95">
                    {showQr ? 'Hide QR' : 'View QR'}
                  </button>
                </div>

                {showQr && <div className="mt-4"><PatientQR patientId={patient.patient_id} name={patient.name} age={patient.age} gender={patient.gender} mobile={patient.mobile} village={patient.village} abhaId={patient.abha_id ?? undefined} aadhaarLast4={patient.aadhaar_last4 ?? undefined} /></div>}

                <button
                  type="button"
                  onClick={() => { setMobile(''); setPatient(null); setVisits([]); setShowForm(false); setShowQr(false); setMessage('') }}
                  className="mt-4 h-9 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]"
                >
                  Clear Active Patient
                </button>
              </div>
            </section>
          ) : (
            <section className="rounded-[12px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-panel)] px-5 py-8 text-center">
              <p className="text-sm font-medium text-[var(--color-text)]">No patient selected</p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">Search by mobile number or scan a QR card to load profile and vitals.</p>
            </section>
          )}
        </div>

        {/* Right column: Visit History Table + New Visit Form */}
        <section className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
            <div>
              <h2 className="text-[14.5px] font-semibold text-[var(--color-text)]">Visit History &amp; Clinical Notes</h2>
              <p className="text-xs text-[var(--color-muted)]">
                {patient ? `${visits.length} recorded visit${visits.length === 1 ? '' : 's'} for ${patient.name}` : 'Select a patient to view or create visits'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {patient && (
                <>
                  <button type="button" onClick={() => void loadPatientVisits(patient.patient_id)} className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)]">
                    <RefreshIcon size={12} /> Refresh
                  </button>
                  <button type="button" onClick={() => setShowForm((s) => !s)} className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[var(--color-accent)] px-3 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]">
                    <PlusIcon size={13} /> {showForm ? 'Close Form' : 'New Visit'}
                  </button>
                </>
              )}
            </div>
          </div>

          {patient && showForm && (
            <form onSubmit={createVisit} noValidate className="space-y-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div>
                <label htmlFor="visit-symptoms" className="mb-1.5 block text-xs font-semibold text-[var(--color-text)]">
                  Reported Symptoms / Chief Complaint <span className="text-[var(--color-err)]">*</span>
                </label>
                <textarea
                  id="visit-symptoms"
                  rows={3}
                  value={form.symptoms}
                  onChange={(e) => setForm((prev) => ({ ...prev, symptoms: e.target.value }))}
                  placeholder="Describe symptoms reported by the patient…"
                  className="w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {vitalsFields.map(({ field, label, unit, min, max }) => (
                  <div key={field}>
                    <label htmlFor={`v-${field}`} className="mb-1 block text-xs font-medium text-[var(--color-text-secondary)]">
                      {label} ({unit})
                    </label>
                    <input
                      id={`v-${field}`}
                      type="number"
                      step="any"
                      min={min}
                      max={max}
                      placeholder={`${min}–${max}`}
                      value={form[field]}
                      onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
                      className={`${inputClass} font-mono-num`}
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowForm(false)} className="h-9 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-4 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-bg)]">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="h-9 rounded-[7px] bg-[var(--color-accent)] px-5 text-xs font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-60">
                  {saving ? 'Saving…' : 'Save Visit Record'}
                </button>
              </div>
            </form>
          )}

          {visits.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-[var(--color-text)]">
                {patient ? 'No visits recorded yet' : 'Waiting for patient selection'}
              </p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                {patient ? 'Click "New Visit" above to record symptoms and triage vitals.' : 'Patient visit history will appear here once a record is loaded.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
                    <th className="px-5 py-2.5">Visit ID</th>
                    <th className="px-3 py-2.5">Symptoms</th>
                    <th className="px-3 py-2.5">Vitals</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {visits.map((visit) => (
                    <tr key={visit.visit_id} className="hover:bg-[var(--color-surface)]/50">
                      <td className="font-mono-num px-5 py-3.5 text-xs font-medium text-[var(--color-text)]">
                        {visit.visit_id.slice(0, 8)}
                      </td>
                      <td className="max-w-[260px] px-3 py-3.5 text-[var(--color-text)]">
                        <p className="line-clamp-2">{visit.symptoms}</p>
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-3 py-3.5 text-xs text-[var(--color-text-secondary)]">
                        {[
                          visit.temperature != null ? `${visit.temperature}°C` : null,
                          visit.systolic_bp != null && visit.diastolic_bp != null ? `${visit.systolic_bp}/${visit.diastolic_bp}` : null,
                          visit.spo2 != null ? `${visit.spo2}%` : null,
                        ].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-xs text-[var(--color-muted)]">
                        {visit.created_at ? new Date(visit.created_at).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <select
                          aria-label={`Update status for visit ${visit.visit_id}`}
                          value={visit.status}
                          onChange={(e) => void updateVisitStatus(visit.visit_id, e.target.value)}
                          className={`h-7 rounded-full border px-2.5 text-[11.5px] font-medium focus:outline-none ${statusBadgeClass(visit.status)}`}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value} className="bg-[var(--color-panel)] text-[var(--color-text)]">
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default StaffDashboard