import { useState } from 'react'

type Referral = {
  id: string
  patientId: string
  department: string
  priority: string
  reason: string
  date: string
  status: string
}

const STORAGE_KEY = 'kc-demo-referrals'

export function ReferralManagement() {
  const [patientId, setPatientId] = useState('')
  const [department, setDepartment] = useState('General Medicine')
  const [priority, setPriority] = useState('Routine')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')

  const [referrals, setReferrals] = useState<Referral[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  function saveReferrals(updated: Referral[]) {
    setReferrals(updated)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
  }

  function createReferral(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')

    if (!patientId.trim() || !reason.trim()) {
      setMessage('Please enter the patient ID and referral reason.')
      return
    }

    const referral: Referral = {
      id: `REF-${Date.now()}`,
      patientId: patientId.trim(),
      department,
      priority,
      reason: reason.trim(),
      date: new Date().toLocaleDateString('en-IN'),
      status: 'Pending'
    }

    saveReferrals([referral, ...referrals])

    setPatientId('')
    setReason('')
    setDepartment('General Medicine')
    setPriority('Routine')
    setMessage('Demo referral created successfully.')
  }

  function updateStatus(id: string, status: string) {
    const updated = referrals.map((referral) =>
      referral.id === id ? { ...referral, status } : referral
    )

    saveReferrals(updated)
  }

  const pending = referrals.filter(
    (referral) => referral.status === 'Pending'
  ).length

  return (
    <section className="kc-referral">
      <header className="kc-referral-header">
        <div>
          <span>CARE COORDINATION</span>
          <h2>Hospital Referral Management</h2>
          <p>Manage referral requests and follow-up progress.</p>
        </div>
        <div className="kc-referral-icon">↗</div>
      </header>

      <div className="kc-referral-stats">
        <article>
          <strong>{referrals.length}</strong>
          <span>Total Referrals</span>
        </article>
        <article>
          <strong>{pending}</strong>
          <span>Pending</span>
        </article>
        <article>
          <strong>
            {referrals.filter((r) => r.status === 'Completed').length}
          </strong>
          <span>Completed</span>
        </article>
      </div>

      <form className="kc-referral-form" onSubmit={createReferral}>
        <h3>Create a Referral</h3>

        <label htmlFor="ref-patient">Patient ID</label>
        <input
          id="ref-patient"
          value={patientId}
          onChange={(e) => setPatientId(e.target.value)}
          placeholder="Enter registered patient ID"
        />

        <label htmlFor="ref-department">Hospital Department</label>
        <select
          id="ref-department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option>General Medicine</option>
          <option>Cardiology</option>
          <option>Neurology</option>
          <option>Orthopaedics</option>
          <option>Paediatrics</option>
          <option>Gynaecology</option>
          <option>Ophthalmology</option>
          <option>Dermatology</option>
          <option>Emergency</option>
        </select>

        <label htmlFor="ref-priority">Referral Priority</label>
        <select
          id="ref-priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
        >
          <option>Routine</option>
          <option>Urgent</option>
          <option>Emergency</option>
        </select>

        <label htmlFor="ref-reason">Referral Reason</label>
        <textarea
          id="ref-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Enter the reason for referral"
          rows={3}
        />

        <button type="submit">Create Demo Referral</button>

        {message && <p className="kc-referral-message">{message}</p>}
      </form>

      <div className="kc-referral-list">
        <h3>Referral Tracking</h3>

        {referrals.length === 0 ? (
          <p className="kc-referral-empty">
            No demo referrals created yet.
          </p>
        ) : (
          referrals.map((referral) => (
            <article className="kc-referral-card" key={referral.id}>
              <div>
                <strong>{referral.department}</strong>
                <p>Patient ID: {referral.patientId}</p>
                <p>{referral.reason}</p>
                <small>
                  {referral.id} · {referral.date}
                </small>
              </div>

              <div className="kc-referral-actions">
                <span className={`kc-ref-priority ${referral.priority.toLowerCase()}`}>
                  {referral.priority}
                </span>

                <select
                  aria-label={`Status for ${referral.id}`}
                  value={referral.status}
                  onChange={(e) => updateStatus(referral.id, e.target.value)}
                >
                  <option>Pending</option>
                  <option>In Progress</option>
                  <option>Completed</option>
                </select>
              </div>
            </article>
          ))
        )}
      </div>

      <div className="kc-referral-note">
        <strong>Prototype limitation:</strong> Referral records are stored
        locally in this browser. They are not transmitted to a hospital
        or Bahmni EMR. Do not enter real patient information.
      </div>
    </section>
  )
}