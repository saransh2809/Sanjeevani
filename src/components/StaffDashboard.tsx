import { useState } from 'react'
import { PatientQR } from './PatientQR'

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
  symptoms?: string
  temperature?: number
  systolic_bp?: number
  diastolic_bp?: number
  pulse?: number
  spo2?: number
  weight?: number
  status: string
  created_at?: string
}

const API = '/api'

const emptyVisit = {
  symptoms: '',
  temperature: '',
  systolic_bp: '',
  diastolic_bp: '',
  pulse: '',
  spo2: '',
  weight: '',
}

export function StaffDashboard() {
  const [mobile, setMobile] = useState('')
  const [patient, setPatient] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [form, setForm] = useState(emptyVisit)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [totalSearches, setTotalSearches] = useState(0)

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

      if (!response.ok) throw new Error('Patient search failed.')

      const data: Patient = await response.json()
      setPatient(data)
      setTotalSearches((count) => count + 1)

      const historyResponse = await fetch(
        `${API}/visits/patient/${encodeURIComponent(data.patient_id)}`
      )

      if (historyResponse.ok) {
        const history = await historyResponse.json()
        setVisits(Array.isArray(history) ? history : history.visits ?? [])
      }
    } catch (error) {
      console.error(error)
      setMessage('Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  const updateForm = (field: keyof typeof emptyVisit, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  const createVisit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!patient) return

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
      status: 'pending',
    }

    try {
      const response = await fetch(`${API}/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) throw new Error('Visit could not be saved.')

      setMessage('Visit record created successfully.')
      setForm(emptyVisit)
      setShowForm(false)

      const historyResponse = await fetch(
        `${API}/visits/patient/${encodeURIComponent(patient.patient_id)}`
      )

      if (historyResponse.ok) {
        const history = await historyResponse.json()
        setVisits(Array.isArray(history) ? history : history.visits ?? [])
      }
    } catch (error) {
      console.error(error)
      setMessage('Unable to save visit. Check the backend.')
    } finally {
      setSaving(false)
    }
  }

  const updateVisitStatus = async (visitId: string, status: string) => {
    try {
      const response = await fetch(
        `${API}/visits/${encodeURIComponent(visitId)}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }
      )

      if (!response.ok) throw new Error('Status update failed.')

      setVisits((previous) =>
        previous.map((visit) =>
          visit.visit_id === visitId ? { ...visit, status } : visit
        )
      )

      setMessage('Visit status updated.')
    } catch (error) {
      console.error(error)
      setMessage('Could not update visit status.')
    }
  }

  const resetDashboard = () => {
    setMobile('')
    setPatient(null)
    setVisits([])
    setMessage('')
    setShowForm(false)
    setForm(emptyVisit)
  }

  const statusStyle = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return 'bg-emerald-100 text-emerald-800'
      case 'processing':
      case 'in_progress':
        return 'bg-blue-100 text-blue-800'
      case 'failed':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-amber-100 text-amber-800'
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-7">
      <div className="mx-auto max-w-6xl space-y-7">

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-teal-700">
              KiosksConnect
            </p>
            <h1 className="mt-2 text-3xl font-bold">Staff Dashboard</h1>
            <p className="mt-1 text-sm text-slate-500">
              Patient records and visit management
            </p>
          </div>

          <div className="rounded-xl border bg-white px-4 py-3">
            <p className="text-xs text-slate-500">Session</p>
            <p className="font-semibold text-teal-700">Staff Workspace</p>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Current Patient</p>
            <p className="mt-2 text-3xl font-bold">{patient ? '1' : '0'}</p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Visits Loaded</p>
            <p className="mt-2 text-3xl font-bold">{visits.length}</p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Successful Searches</p>
            <p className="mt-2 text-3xl font-bold">{totalSearches}</p>
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-bold">Find Patient</h2>
          <p className="mt-1 text-sm text-slate-500">
            Search using a registered demo mobile number.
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
                if (event.key === 'Enter') void searchPatient()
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
          </div>

          {message && (
            <p role="status" className="mt-4 rounded-xl bg-slate-100 p-3 text-sm">
              {message}
            </p>
          )}
        </section>

        {patient && (
          <>
            <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    Patient Record
                  </p>
                  <h2 className="mt-2 text-2xl font-bold">{patient.name}</h2>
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
                  ['Age', patient.age],
                  ['Gender', patient.gender],
                  ['Mobile', patient.mobile],
                  ['Village', patient.village],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-1 break-words font-semibold">{value}</p>
                  </div>
                ))}
              </div>

              <PatientQR patientId={patient.patient_id} />
            </section>

            <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">Visit Management</h2>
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
                <form onSubmit={createVisit} className="mt-6 space-y-5 rounded-xl bg-slate-50 p-5">
                  <h3 className="font-bold">New Visit Information</h3>

                  <div>
                    <label className="mb-2 block text-sm font-semibold">
                      Reported Symptoms
                    </label>
                    <textarea
                      value={form.symptoms}
                      onChange={(event) => updateForm('symptoms', event.target.value)}
                      rows={3}
                      placeholder="Enter information reported by the patient"
                      className="w-full rounded-xl border bg-white p-3"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      ['temperature', 'Temperature (°C)'],
                      ['systolic_bp', 'Systolic BP'],
                      ['diastolic_bp', 'Diastolic BP'],
                      ['pulse', 'Pulse'],
                      ['spo2', 'SpO₂ (%)'],
                      ['weight', 'Weight (kg)'],
                    ].map(([field, label]) => (
                      <div key={field}>
                        <label className="mb-2 block text-sm font-semibold">
                          {label}
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={form[field as keyof typeof form]}
                          onChange={(event) =>
                            updateForm(field as keyof typeof form, event.target.value)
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

              <div className="mt-7">
                <h3 className="font-bold">Previous Visits</h3>

                {visits.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed p-7 text-center text-sm text-slate-500">
                    No visit records found for this patient.
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {visits.map((visit) => (
                      <article key={visit.visit_id} className="rounded-xl border p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">Visit ID</p>
                            <p className="font-semibold">{visit.visit_id}</p>
                          </div>

                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(visit.status || 'pending')}`}>
                            {visit.status || 'pending'}
                          </span>
                        </div>

                        <p className="mt-3 text-sm">
                          <strong>Reported symptoms: </strong>
                          {visit.symptoms || 'Not recorded'}
                        </p>

                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                          {[
                            ['Temperature', visit.temperature, '°C'],
                            ['Blood pressure', visit.systolic_bp && visit.diastolic_bp ? `${visit.systolic_bp}/${visit.diastolic_bp}` : null, ''],
                            ['Pulse', visit.pulse, ''],
                            ['SpO₂', visit.spo2, '%'],
                            ['Weight', visit.weight, 'kg'],
                          ].map(([label, value, unit]) => (
                            <div key={String(label)} className="rounded-lg bg-slate-50 p-3">
                              <p className="text-xs text-slate-500">{label}</p>
                              <p className="mt-1 font-semibold">
                                {value ?? '—'}{value != null ? unit : ''}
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
                            value={visit.status || 'pending'}
                            onChange={(event) =>
                              void updateVisitStatus(visit.visit_id, event.target.value)
                            }
                            className="rounded-lg border bg-white px-3 py-2 text-sm"
                          >
                            <option value="pending">Pending</option>
                            <option value="processing">Processing</option>
                            <option value="completed">Completed</option>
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