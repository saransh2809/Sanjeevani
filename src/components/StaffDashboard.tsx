import { useCallback, useState, type FormEvent } from 'react'
import { PatientQR } from './PatientQR'
import { QRScanner } from './QRScanner'

interface Patient {
  patient_id: string
  name: string
  age: number
  gender: string
  mobile: string
  village: string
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
  symptoms: string
  temperature: string
  systolic_bp: string
  diastolic_bp: string
  pulse: string
  spo2: string
  weight: string
}

const API = '/api'

const EMPTY_FORM: VisitForm = {
  symptoms: '',
  temperature: '',
  systolic_bp: '',
  diastolic_bp: '',
  pulse: '',
  spo2: '',
  weight: '',
}

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'referred', label: 'Referred' },
]

const inputClass =
  'min-h-12 w-full rounded-xl border border-(--color-border) bg-(--color-panel) px-4 py-3 text-sm text-(--color-text) outline-none transition placeholder:text-(--color-muted) focus:border-(--color-accent) focus:ring-2 focus:ring-(--color-accent)/20'

const cardClass =
  'rounded-2xl border border-(--color-border) bg-(--color-panel) p-5 shadow-(--shadow-soft) sm:p-7'

export function StaffDashboard() {
  const [mobile, setMobile] = useState('')
  const [patient, setPatient] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [form, setForm] = useState<VisitForm>({ ...EMPTY_FORM })

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [showScanner, setShowScanner] = useState(false)

  const [message, setMessage] = useState('')
  const [totalSearches, setTotalSearches] = useState(0)

  const loadPatientVisits = async (patientId: string) => {
    try {
      const response = await fetch(
        `${API}/visits/patient/${encodeURIComponent(patientId)}`
      )

      if (!response.ok) {
        setVisits([])
        return
      }

      const data: Visit[] = await response.json()
      setVisits(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Visit history error:', error)
      setVisits([])
    }
  }

  const displayPatient = useCallback(async (foundPatient: Patient) => {
    setPatient(foundPatient)
    setMobile(foundPatient.mobile)
    setShowScanner(false)
    setShowForm(false)
    setForm({ ...EMPTY_FORM })
    setMessage('Patient successfully identified.')
    setTotalSearches((count) => count + 1)

    await loadPatientVisits(foundPatient.patient_id)
  }, [])

  const searchPatient = async () => {
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setMessage('Enter a valid 10-digit demo mobile number.')
      return
    }

    setLoading(true)
    setMessage('')
    setPatient(null)
    setVisits([])
    setShowForm(false)

    try {
      const response = await fetch(
        `${API}/patients/lookup?mobile=${encodeURIComponent(mobile)}`
      )

      if (response.status === 404) {
        setMessage('No patient record found.')
        return
      }

      if (!response.ok) {
        throw new Error(`Patient search failed: ${response.status}`)
      }

      const data: Patient = await response.json()

      await displayPatient(data)
    } catch (error) {
      console.error('Patient search error:', error)
      setMessage('Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  const handleFormChange = (
    field: keyof VisitForm,
    value: string
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))
  }

  const createVisit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!patient) return

    if (!form.symptoms.trim()) {
      setMessage('Please enter the reported symptoms.')
      return
    }

    setSaving(true)
    setMessage('')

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
      const response = await fetch(`${API}/visits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        throw new Error(
          errorData?.detail || 'Visit record could not be saved.'
        )
      }

      setMessage('Visit record created successfully.')
      setForm({ ...EMPTY_FORM })
      setShowForm(false)

      await loadPatientVisits(patient.patient_id)
    } catch (error) {
      console.error('Create visit error:', error)
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save visit record.'
      )
    } finally {
      setSaving(false)
    }
  }

  const updateVisitStatus = async (
    visitId: string,
    status: string
  ) => {
    try {
      const response = await fetch(
        `${API}/visits/${encodeURIComponent(visitId)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        }
      )

      if (!response.ok) {
        throw new Error('Visit status update failed.')
      }

      setVisits((previous) =>
        previous.map((visit) =>
          visit.visit_id === visitId
            ? { ...visit, status }
            : visit
        )
      )

      setMessage('Visit status updated successfully.')
    } catch (error) {
      console.error('Status update error:', error)
      setMessage('Could not update visit status.')
    }
  }

  const resetDashboard = () => {
    setMobile('')
    setPatient(null)
    setVisits([])
    setForm({ ...EMPTY_FORM })
    setShowForm(false)
    setShowScanner(false)
    setMessage('')
  }

  const measurementFields: {
    field: keyof VisitForm
    label: string
    unit: string
  }[] = [
    { field: 'temperature', label: 'Temperature', unit: '°C' },
    { field: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg' },
    { field: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg' },
    { field: 'pulse', label: 'Pulse', unit: 'bpm' },
    { field: 'spo2', label: 'Oxygen saturation', unit: '%' },
    { field: 'weight', label: 'Weight', unit: 'kg' },
  ]

  const statusLabel = (status: string) =>
    STATUS_OPTIONS.find((option) => option.value === status)?.label ??
    status.replace('_', ' ')

  const statCards = [
    {
      label: 'Current patient',
      value: patient ? '01' : '00',
      detail: patient ? 'Patient identified' : 'No patient selected',
      icon: '◉',
    },
    {
      label: 'Visits loaded',
      value: String(visits.length).padStart(2, '0'),
      detail: 'Patient visit history',
      icon: '▤',
    },
    {
      label: 'Successful searches',
      value: String(totalSearches).padStart(2, '0'),
      detail: 'This session',
      icon: '⌕',
    },
  ]

  return (
    <main className="min-h-screen bg-(--color-bg) px-4 py-6 text-(--color-text) sm:px-7 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-7">

        {/* HEADER */}

        <header className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-(--color-accent)/10 text-2xl font-bold text-(--color-accent)">
              K
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-(--color-accent)">
                KiosksConnect
              </p>

              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                Staff Dashboard
              </h1>

              <p className="mt-1 text-sm text-(--color-muted)">
                Patient records and clinical visit management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-(--color-border) bg-(--color-panel) px-4 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-(--color-accent)/10 text-lg text-(--color-accent)">
              ♙
            </span>

            <div>
              <p className="text-xs text-(--color-muted)">
                Workspace
              </p>
              <p className="text-sm font-semibold">
                Staff Session
              </p>
            </div>

            <span className="ml-2 h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </div>
        </header>

        {/* WELCOME BANNER */}

        <section className="overflow-hidden rounded-3xl border border-(--color-border) bg-(--color-panel) p-6 shadow-(--shadow-soft) sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-(--color-accent)">
                Clinical workspace
              </p>

              <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
                Community Healthcare Management
              </h2>

              <p className="mt-3 text-sm leading-7 text-(--color-muted)">
                Access patient records, review visit history and maintain
                structured healthcare information from one workspace.
              </p>
            </div>

            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-(--color-accent)/10 text-4xl text-(--color-accent)">
              ✚
            </div>
          </div>
        </section>

        {/* STATISTICS */}

        <section className="grid gap-4 sm:grid-cols-3">
          {statCards.map((stat) => (
            <article
              key={stat.label}
              className={cardClass}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-(--color-muted)">
                  {stat.label}
                </p>

                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-(--color-accent)/10 text-xl text-(--color-accent)">
                  {stat.icon}
                </span>
              </div>

              <p className="mt-5 text-3xl font-bold tracking-tight">
                {stat.value}
              </p>

              <p className="mt-2 text-xs text-(--color-muted)">
                {stat.detail}
              </p>
            </article>
          ))}
        </section>

        {/* PATIENT SEARCH */}

        <section className={cardClass}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-(--color-accent)">
                Patient directory
              </p>

              <h2 className="mt-2 text-xl font-bold">
                Find a Patient
              </h2>

              <p className="mt-1 text-sm text-(--color-muted)">
                Search using a registered mobile number or scan a patient QR code.
              </p>
            </div>

            <span className="rounded-xl bg-(--color-accent)/10 px-3 py-2 text-xs font-semibold text-(--color-accent)">
              Patient Lookup
            </span>
          </div>

          <div className="mt-6 grid gap-3 lg:grid-cols-[1fr_auto_auto]">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={mobile}
              onChange={(event) =>
                setMobile(event.target.value.replace(/\D/g, ''))
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void searchPatient()
                }
              }}
              placeholder="Enter 10-digit mobile number"
              aria-label="Patient mobile number"
              className={inputClass}
            />

            <button
              type="button"
              onClick={() => void searchPatient()}
              disabled={loading}
              className="min-h-12 rounded-xl bg-(--color-accent) px-7 font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Searching...' : '⌕  Search Patient'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMessage('')
                setShowScanner(true)
              }}
              className="min-h-12 rounded-xl border border-(--color-accent) px-6 font-semibold text-(--color-accent) transition hover:bg-(--color-accent)/10"
            >
              ▦  Scan QR Code
            </button>
          </div>

          {message && (
            <p
              role="status"
              aria-live="polite"
              className="mt-4 rounded-xl border border-(--color-border) bg-(--color-surface) px-4 py-3 text-sm text-(--color-text)"
            >
              {message}
            </p>
          )}
        </section>

        {/* QR SCANNER */}

        {showScanner && (
          <QRScanner
            onPatientFound={displayPatient}
            onClose={() => setShowScanner(false)}
          />
        )}

        {/* PATIENT INFORMATION */}

        {patient && (
          <>
            <section className={cardClass}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-(--color-accent)/10 text-2xl font-bold text-(--color-accent)">
                    {patient.name.charAt(0).toUpperCase()}
                  </div>

                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-(--color-accent)">
                      Patient Record
                    </p>

                    <h2 className="mt-1 text-2xl font-bold">
                      {patient.name}
                    </h2>

                    <p className="mt-1 text-xs text-(--color-muted)">
                      Registered patient information
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={resetDashboard}
                  className="rounded-xl border border-(--color-border) px-4 py-2.5 text-sm font-semibold transition hover:bg-(--color-surface)"
                >
                  Clear Patient
                </button>
              </div>

              <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Patient ID', patient.patient_id],
                  ['Age', `${patient.age} years`],
                  ['Gender', patient.gender],
                  ['Mobile', patient.mobile],
                  ['Village', patient.village],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-(--color-border) bg-(--color-surface) p-4"
                  >
                    <p className="text-xs font-medium text-(--color-muted)">
                      {label}
                    </p>

                    <p className="mt-2 break-words text-sm font-semibold">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 border-t border-(--color-border) pt-6">
                <p className="mb-4 text-sm font-semibold">
                  Patient QR Identity
                </p>

                <PatientQR patientId={patient.patient_id} />
              </div>
            </section>

            {/* VISIT MANAGEMENT */}

            <section className={cardClass}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-(--color-accent)">
                    Clinical records
                  </p>

                  <h2 className="mt-2 text-xl font-bold">
                    Visit Management
                  </h2>

                  <p className="mt-1 text-sm text-(--color-muted)">
                    Create and review patient visit records.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm((value) => !value)}
                  className="rounded-xl bg-(--color-accent) px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
                >
                  {showForm ? 'Close Form' : '+ New Visit'}
                </button>
              </div>

              {/* NEW VISIT FORM */}

              {showForm && (
                <form
                  onSubmit={createVisit}
                  className="mt-7 space-y-6 rounded-2xl border border-(--color-border) bg-(--color-surface) p-5 sm:p-6"
                >
                  <div>
                    <h3 className="text-lg font-bold">
                      New Visit Information
                    </h3>

                    <p className="mt-1 text-sm text-(--color-muted)">
                      Record the information collected during the patient visit.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="visit-symptoms"
                      className="mb-2 block text-sm font-semibold"
                    >
                      Reported Symptoms *
                    </label>

                    <textarea
                      id="visit-symptoms"
                      value={form.symptoms}
                      onChange={(event) =>
                        handleFormChange('symptoms', event.target.value)
                      }
                      rows={4}
                      required
                      placeholder="Enter information reported by the patient..."
                      className={`${inputClass} min-h-28 resize-y`}
                    />
                  </div>

                  <div>
                    <h4 className="mb-4 text-sm font-bold">
                      Clinical Measurements
                    </h4>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {measurementFields.map(({ field, label, unit }) => (
                        <div key={field}>
                          <label
                            htmlFor={`visit-${field}`}
                            className="mb-2 block text-sm font-semibold"
                          >
                            {label}
                          </label>

                          <div className="relative">
                            <input
                              id={`visit-${field}`}
                              type="number"
                              step="any"
                              min="0"
                              value={form[field]}
                              onChange={(event) =>
                                handleFormChange(field, event.target.value)
                              }
                              className={`${inputClass} pr-16`}
                            />

                            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-(--color-muted)">
                              {unit}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-(--color-border) bg-(--color-panel) p-4">
                    <p className="text-xs leading-6 text-(--color-muted)">
                      Record only measurements collected by authorized staff.
                      This form supports clinical information collection and
                      does not independently provide a medical diagnosis or
                      treatment advice.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-12 rounded-xl bg-(--color-accent) px-7 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? 'Saving Visit...' : 'Save Visit Record'}
                  </button>
                </form>
              )}

              {/* VISIT HISTORY */}

              <div className="mt-8 border-t border-(--color-border) pt-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-bold">
                    Previous Visits
                  </h3>

                  <span className="rounded-lg bg-(--color-accent)/10 px-3 py-1.5 text-xs font-semibold text-(--color-accent)">
                    {visits.length} Records
                  </span>
                </div>

                {visits.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-dashed border-(--color-border) bg-(--color-surface) p-9 text-center">
                    <div className="text-3xl text-(--color-muted)">
                      ▤
                    </div>

                    <p className="mt-3 font-semibold">
                      No visit records found
                    </p>

                    <p className="mt-2 text-sm text-(--color-muted)">
                      Visit history will appear here after a record is created.
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    {visits.map((visit) => (
                      <article
                        key={visit.visit_id}
                        className="rounded-2xl border border-(--color-border) bg-(--color-panel) p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs text-(--color-muted)">
                              Visit ID
                            </p>

                            <p className="mt-1 break-all text-sm font-semibold">
                              {visit.visit_id}
                            </p>
                          </div>

                          <span className="rounded-full border border-(--color-accent)/30 bg-(--color-accent)/10 px-3 py-1.5 text-xs font-bold text-(--color-accent)">
                            {statusLabel(visit.status)}
                          </span>
                        </div>

                        <div className="mt-5 rounded-xl bg-(--color-surface) p-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-(--color-muted)">
                            Reported symptoms
                          </p>

                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                            {visit.symptoms || 'Not recorded'}
                          </p>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                          {[
                            {
                              label: 'Temperature',
                              value: visit.temperature,
                              unit: '°C',
                            },
                            {
                              label: 'Blood pressure',
                              value:
                                visit.systolic_bp != null &&
                                visit.diastolic_bp != null
                                  ? `${visit.systolic_bp}/${visit.diastolic_bp}`
                                  : null,
                              unit: '',
                            },
                            {
                              label: 'Pulse',
                              value: visit.pulse,
                              unit: ' bpm',
                            },
                            {
                              label: 'SpO₂',
                              value: visit.spo2,
                              unit: '%',
                            },
                            {
                              label: 'Weight',
                              value: visit.weight,
                              unit: ' kg',
                            },
                          ].map((item) => (
                            <div
                              key={item.label}
                              className="rounded-xl border border-(--color-border) bg-(--color-surface) p-3"
                            >
                              <p className="text-xs text-(--color-muted)">
                                {item.label}
                              </p>

                              <p className="mt-2 text-base font-bold">
                                {item.value ?? '—'}
                                {item.value != null ? item.unit : ''}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-(--color-border) pt-4">
                          <p className="text-xs text-(--color-muted)">
                            {visit.created_at
                              ? new Date(visit.created_at).toLocaleString()
                              : 'Date unavailable'}
                          </p>

                          <label className="flex items-center gap-2">
                            <span className="text-xs font-medium text-(--color-muted)">
                              Status
                            </span>

                            <select
                              aria-label={`Update status for visit ${visit.visit_id}`}
                              value={visit.status}
                              onChange={(event) =>
                                void updateVisitStatus(
                                  visit.visit_id,
                                  event.target.value
                                )
                              }
                              className="min-h-10 rounded-lg border border-(--color-border) bg-(--color-panel) px-3 py-2 text-sm text-(--color-text) outline-none focus:border-(--color-accent)"
                            >
                              {STATUS_OPTIONS.map((option) => (
                                <option
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* FOOTER */}

        <footer className="border-t border-(--color-border) pb-5 pt-5 text-center">
          <p className="text-xs font-semibold text-(--color-muted)">
            KiosksConnect · Community Healthcare Management
          </p>

          <p className="mt-1 text-xs text-(--color-muted)">
            Local staff workspace · Development prototype
          </p>
        </footer>
      </div>
    </main>
  )
}

export default StaffDashboard