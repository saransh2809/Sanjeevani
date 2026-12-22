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

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-100 text-emerald-800'
      case 'in_progress':
        return 'bg-blue-100 text-blue-800'
      case 'referred':
        return 'bg-purple-100 text-purple-800'
      default:
        return 'bg-amber-100 text-amber-800'
    }
  }

  const measurementFields: {
    field: keyof VisitForm
    label: string
  }[] = [
    { field: 'temperature', label: 'Temperature (°C)' },
    { field: 'systolic_bp', label: 'Systolic BP' },
    { field: 'diastolic_bp', label: 'Diastolic BP' },
    { field: 'pulse', label: 'Pulse' },
    { field: 'spo2', label: 'SpO₂ (%)' },
    { field: 'weight', label: 'Weight (kg)' },
  ]

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-7">
      <div className="mx-auto max-w-6xl space-y-7">

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-teal-700">
              KiosksConnect
            </p>

            <h1 className="mt-2 text-3xl font-bold">
              Staff Dashboard
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Patient records and visit management
            </p>
          </div>

          <div className="rounded-xl border bg-white px-4 py-3">
            <p className="text-xs text-slate-500">Session</p>
            <p className="font-semibold text-teal-700">
              Staff Workspace
            </p>
          </div>
        </header>

        {/* DASHBOARD STATISTICS */}

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Current Patient</p>
            <p className="mt-2 text-3xl font-bold">
              {patient ? 1 : 0}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Visits Loaded</p>
            <p className="mt-2 text-3xl font-bold">
              {visits.length}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Successful Searches</p>
            <p className="mt-2 text-3xl font-bold">
              {totalSearches}
            </p>
          </div>
        </section>

        {/* PATIENT SEARCH */}

        <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-bold">Find Patient</h2>

          <p className="mt-1 text-sm text-slate-500">
            Search by registered demo mobile number or scan a patient QR code.
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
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
              className="min-h-12 flex-1 rounded-xl border px-4 outline-none focus:border-teal-600"
            />

            <button
              type="button"
              onClick={() => void searchPatient()}
              disabled={loading}
              className="min-h-12 rounded-xl bg-teal-700 px-7 font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? 'Searching...' : 'Search Patient'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMessage('')
                setShowScanner(true)
              }}
              className="min-h-12 rounded-xl border-2 border-teal-700 px-6 font-semibold text-teal-700 hover:bg-teal-50"
            >
              Scan QR Code
            </button>
          </div>

          {message && (
            <p
              role="status"
              className="mt-4 rounded-xl bg-slate-100 p-3 text-sm"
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
            <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    Patient Record
                  </p>

                  <h2 className="mt-2 text-2xl font-bold">
                    {patient.name}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={resetDashboard}
                  className="rounded-lg border px-4 py-2 text-sm font-semibold"
                >
                  Clear Patient
                </button>
              </div>

              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Patient ID', patient.patient_id],
                  ['Age', String(patient.age)],
                  ['Gender', patient.gender],
                  ['Mobile', patient.mobile],
                  ['Village', patient.village],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-1 break-words font-semibold">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

              <PatientQR patientId={patient.patient_id} />
            </section>

            {/* VISIT MANAGEMENT */}

            <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">
                    Visit Management
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Create and review visit records.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm((value) => !value)}
                  className="rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white"
                >
                  {showForm ? 'Close Form' : '+ New Visit'}
                </button>
              </div>

              {showForm && (
                <form
                  onSubmit={createVisit}
                  className="mt-6 space-y-5 rounded-xl bg-slate-50 p-5"
                >
                  <h3 className="font-bold">
                    New Visit Information
                  </h3>

                  <div>
                    <label className="mb-2 block text-sm font-semibold">
                      Reported Symptoms
                    </label>

                    <textarea
                      value={form.symptoms}
                      onChange={(event) =>
                        handleFormChange('symptoms', event.target.value)
                      }
                      rows={3}
                      required
                      placeholder="Enter information reported by the patient"
                      className="w-full rounded-xl border bg-white p-3"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {measurementFields.map(({ field, label }) => (
                      <div key={field}>
                        <label className="mb-2 block text-sm font-semibold">
                          {label}
                        </label>

                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={form[field]}
                          onChange={(event) =>
                            handleFormChange(field, event.target.value)
                          }
                          className="w-full rounded-xl border bg-white p-3"
                        />
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-slate-500">
                    Record only measurements collected by authorized staff.
                    This form does not provide diagnosis or treatment advice.
                  </p>

                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save Visit Record'}
                  </button>
                </form>
              )}

              {/* VISIT HISTORY */}

              <div className="mt-7">
                <h3 className="font-bold">Previous Visits</h3>

                {visits.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed p-7 text-center text-sm text-slate-500">
                    No visit records found for this patient.
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {visits.map((visit) => (
                      <article
                        key={visit.visit_id}
                        className="rounded-xl border p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">
                              Visit ID
                            </p>

                            <p className="font-semibold">
                              {visit.visit_id}
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyle(visit.status)}`}
                          >
                            {visit.status.replace('_', ' ')}
                          </span>
                        </div>

                        <p className="mt-3 text-sm">
                          <strong>Reported symptoms: </strong>
                          {visit.symptoms || 'Not recorded'}
                        </p>

                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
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
                              unit: '',
                            },
                            {
                              label: 'SpO₂',
                              value: visit.spo2,
                              unit: '%',
                            },
                            {
                              label: 'Weight',
                              value: visit.weight,
                              unit: 'kg',
                            },
                          ].map((item) => (
                            <div
                              key={item.label}
                              className="rounded-lg bg-slate-50 p-3"
                            >
                              <p className="text-xs text-slate-500">
                                {item.label}
                              </p>

                              <p className="mt-1 font-semibold">
                                {item.value ?? '—'}
                                {item.value != null ? item.unit : ''}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-slate-500">
                            {visit.created_at
                              ? new Date(visit.created_at).toLocaleString()
                              : 'Date unavailable'}
                          </p>

                          <select
                            aria-label={`Update status for visit ${visit.visit_id}`}
                            value={visit.status}
                            onChange={(event) =>
                              void updateVisitStatus(
                                visit.visit_id,
                                event.target.value
                              )
                            }
                            className="rounded-lg border bg-white px-3 py-2 text-sm"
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
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        <footer className="pb-4 text-center text-xs text-slate-400">
          KiosksConnect · Local Staff Workspace · Demo records only
        </footer>
      </div>
    </main>
  )
}

export default StaffDashboard