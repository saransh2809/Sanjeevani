import { useCallback, useState } from 'react'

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

const statusLabels: Record<string, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
  referred: 'Referred',
}

const statusStyles: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  referred: 'bg-purple-50 text-purple-700 border-purple-200',
}

function StaffDashboard() {
  const [mobile, setMobile] = useState('')
  const [patient, setPatient] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showForm, setShowForm] = useState(false)

  const [form, setForm] = useState({
    symptoms: '',
    temperature: '',
    systolic_bp: '',
    diastolic_bp: '',
    pulse: '',
    spo2: '',
    weight: '',
  })

  const loadVisits = useCallback(async (patientId: string) => {
    try {
      const response = await fetch(
        `/api/visits/patient/${encodeURIComponent(patientId)}`
      )

      if (!response.ok) {
        throw new Error('Unable to load visit history.')
      }

      const data = await response.json()
      setVisits(Array.isArray(data) ? data : data.visits || [])
    } catch (err) {
      setVisits([])
      setError(err instanceof Error ? err.message : 'Unable to load visits.')
    }
  }, [])

  const searchPatient = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!/^\d{10}$/.test(mobile.trim())) {
      setError('Enter a valid 10-digit mobile number.')
      return
    }

    setLoading(true)
    setError('')
    setMessage('')
    setPatient(null)
    setVisits([])
    setShowForm(false)

    try {
      const response = await fetch(
        `/api/patients/lookup?mobile=${encodeURIComponent(mobile.trim())}`
      )

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('No patient registration was found for this number.')
        }
        throw new Error('Unable to search for this patient.')
      }

      const data: Patient = await response.json()
      setPatient(data)
      await loadVisits(data.patient_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Patient search failed.')
    } finally {
      setLoading(false)
    }
  }

  const updateForm = (field: keyof typeof form, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  const createVisit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!patient) return

    if (!form.symptoms.trim()) {
      setError('Please enter the patient-reported symptoms.')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')

    const numericValue = (value: string) =>
      value.trim() === '' ? null : Number(value)

    try {
      const response = await fetch('/api/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: patient.patient_id,
          symptoms: form.symptoms.trim(),
          temperature: numericValue(form.temperature),
          systolic_bp: numericValue(form.systolic_bp),
          diastolic_bp: numericValue(form.diastolic_bp),
          pulse: numericValue(form.pulse),
          spo2: numericValue(form.spo2),
          weight: numericValue(form.weight),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to create visit.')
      }

      setMessage('Visit record created successfully.')
      setForm({
        symptoms: '',
        temperature: '',
        systolic_bp: '',
        diastolic_bp: '',
        pulse: '',
        spo2: '',
        weight: '',
      })
      setShowForm(false)
      await loadVisits(patient.patient_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visit creation failed.')
    } finally {
      setSaving(false)
    }
  }

  const updateStatus = async (visitId: string, status: string) => {
    setError('')
    setMessage('')

    try {
      const response = await fetch(
        `/api/visits/${encodeURIComponent(visitId)}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update visit status.')
      }

      setMessage('Visit status updated.')
      if (patient) await loadVisits(patient.patient_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.')
    }
  }

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'

  const labelClass =
    'mb-2 block text-sm font-semibold text-slate-600'

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm font-semibold uppercase tracking-widest text-emerald-700">
            Healthcare Administration
          </p>
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-800">
            Staff Dashboard
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Manage patient records, clinical visits and patient history.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-5 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            System
          </p>
          <p className="mt-1 font-bold text-emerald-800">Staff Workspace</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <div className="mb-5">
          <h3 className="text-lg font-bold text-slate-800">
            Find Existing Patient
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Search using the mobile number registered at the healthcare kiosk.
          </p>
        </div>

        <form onSubmit={searchPatient} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="tel"
            value={mobile}
            onChange={(event) => setMobile(event.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="Enter 10-digit mobile number"
            maxLength={10}
            className={`${inputClass} flex-1`}
          />

          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-emerald-700 px-7 py-3 font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? 'Searching...' : 'Search Patient'}
          </button>
        </form>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-700">
          {message}
        </div>
      )}

      {patient && (
        <>
          <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm md:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                  Patient Information
                </p>
                <h3 className="mt-2 text-2xl font-extrabold text-slate-800">
                  {patient.name}
                </h3>
              </div>

              <span className="rounded-full bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-700">
                Registered Patient
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Patient ID', patient.patient_id],
                ['Age', `${patient.age} years`],
                ['Gender', patient.gender],
                ['Mobile', patient.mobile],
                ['Village', patient.village || 'Not provided'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {label}
                  </p>
                  <p className="mt-2 break-all font-bold text-slate-700">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <button
              onClick={() => setShowForm((previous) => !previous)}
              className="mt-6 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800"
            >
              {showForm ? 'Close Visit Form' : '+ Create New Visit'}
            </button>
          </div>

          {showForm && (
            <form
              onSubmit={createVisit}
              className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                  Clinical Record
                </p>
                <h3 className="mt-2 text-xl font-extrabold text-slate-800">
                  New Patient Visit
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Enter observations and information collected by healthcare staff.
                </p>
              </div>

              <div>
                <label className={labelClass}>Patient-reported Symptoms *</label>
                <textarea
                  required
                  rows={3}
                  value={form.symptoms}
                  onChange={(event) => updateForm('symptoms', event.target.value)}
                  placeholder="Enter symptoms reported by the patient..."
                  className={inputClass}
                />
              </div>

              <div>
                <h4 className="mb-4 font-bold text-slate-700">
                  Vital Measurements
                </h4>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ['temperature', 'Temperature (°C)'],
                    ['systolic_bp', 'Systolic BP (mmHg)'],
                    ['diastolic_bp', 'Diastolic BP (mmHg)'],
                    ['pulse', 'Pulse (bpm)'],
                    ['spo2', 'SpO₂ (%)'],
                    ['weight', 'Weight (kg)'],
                  ].map(([field, label]) => (
                    <div key={field}>
                      <label className={labelClass}>{label}</label>
                      <input
                        type="number"
                        step="any"
                        value={form[field as keyof typeof form]}
                        onChange={(event) =>
                          updateForm(field as keyof typeof form, event.target.value)
                        }
                        placeholder="Enter value"
                        className={inputClass}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-700 px-7 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Visit Record'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-6 py-3 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 md:p-7">
              <div>
                <h3 className="text-xl font-extrabold text-slate-800">
                  Visit History
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Previously recorded patient visits and their workflow status.
                </p>
              </div>

              <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-bold text-slate-600">
                {visits.length} Records
              </span>
            </div>

            {visits.length === 0 ? (
              <div className="p-10 text-center">
                <p className="font-semibold text-slate-600">No visits recorded yet.</p>
                <p className="mt-2 text-sm text-slate-400">
                  Create a new visit to add the first record.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">Date</th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">Symptoms</th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">Vitals</th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">Status</th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">Update</th>
                    </tr>
                  </thead>

                  <tbody>
                    {visits.map((visit) => (
                      <tr key={visit.visit_id} className="border-t border-slate-100">
                        <td className="px-5 py-4 text-sm text-slate-600">
                          {visit.created_at
                            ? new Date(visit.created_at).toLocaleString()
                            : '—'}
                        </td>

                        <td className="max-w-xs px-5 py-4 text-sm text-slate-700">
                          {visit.symptoms || '—'}
                        </td>

                        <td className="px-5 py-4 text-xs leading-6 text-slate-600">
                          <div>Temp: {visit.temperature ?? '—'} °C</div>
                          <div>
                            BP: {visit.systolic_bp ?? '—'}/
                            {visit.diastolic_bp ?? '—'}
                          </div>
                          <div>Pulse: {visit.pulse ?? '—'} bpm</div>
                          <div>SpO₂: {visit.spo2 ?? '—'}%</div>
                          <div>Weight: {visit.weight ?? '—'} kg</div>
                        </td>

                        <td className="px-5 py-4">
                          <span className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold ${statusStyles[visit.status] || 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                            {statusLabels[visit.status] || visit.status}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <select
                            value={visit.status}
                            onChange={(event) =>
                              updateStatus(visit.visit_id, event.target.value)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                            aria-label={`Update status for visit ${visit.visit_id}`}
                          >
                            <option value="pending">Pending</option>
                            <option value="in_progress">In Progress</option>
                            <option value="completed">Completed</option>
                            <option value="referred">Referred</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <strong>Clinical review:</strong> This dashboard records patient information and observations. Clinical interpretation and care decisions must be made by qualified healthcare professionals.
      </div>
    </section>
  )
}

export { StaffDashboard }