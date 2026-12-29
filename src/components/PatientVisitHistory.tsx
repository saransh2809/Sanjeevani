import { useState } from 'react'

type LabResult = {
  id: string
  testName: string
  value: string
  unit: string
  flag: string
  referenceRange: string
  sourceMachine: string
}

type Visit = {
  id: string
  date: string
  status: string
  description: string
  labResults: LabResult[]
}

export function PatientVisitHistory() {
  const [patientId, setPatientId] = useState('')
  const [visits, setVisits] = useState<Visit[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')

  async function searchHistory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!patientId.trim()) {
      setError('Please enter a patient ID.')
      return
    }

    setLoading(true)
    setError('')
    setSearched(false)
    setVisits([])

    try {
      const response = await fetch(
        `/api/visits/patient/${encodeURIComponent(patientId.trim())}`
      )

      if (!response.ok) {
        throw new Error('Unable to retrieve visit history.')
      }

      const data = await response.json()

      const records = Array.isArray(data)
        ? data
        : Array.isArray(data.visits)
          ? data.visits
          : Array.isArray(data.records)
            ? data.records
            : []

      const formatted: Visit[] = records.map(
        (record: Record<string, unknown>, index: number) => {
          const rawLabResults = Array.isArray(record.lab_results)
            ? record.lab_results
            : []

          return {
            id: String(record.id ?? record.visit_id ?? index + 1),
            date: String(
              record.visit_date ??
              record.date ??
              record.created_at ??
              'Date unavailable'
            ),
            status: String(record.status ?? 'Recorded'),
            description: String(
              record.visit_type ??
              record.reason ??
              record.description ??
              'Healthcare visit recorded'
            ),
            labResults: rawLabResults.map(
              (lab: Record<string, unknown>, labIndex: number) => ({
                id: String(lab.result_id ?? labIndex),
                testName: String(lab.test_name ?? 'Test'),
                value: String(lab.value ?? ''),
                unit: String(lab.unit ?? ''),
                flag: String(lab.flag ?? ''),
                referenceRange: String(lab.reference_range ?? ''),
                sourceMachine: String(lab.source_machine ?? ''),
              })
            ),
          }
        }
      )

      setVisits(formatted)
      setSearched(true)
    } catch {
      setError(
        'Could not load visit history. Please check the patient ID and backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="kc-visit-history">
      <div className="kc-visit-history-header">
        <div>
          <span className="kc-visit-eyebrow">
            DIGITAL HEALTH RECORDS
          </span>
          <h2>Patient Visit History</h2>
          <p>
            View the chronological history of recorded healthcare visits.
          </p>
        </div>

        <div className="kc-visit-header-icon">◷</div>
      </div>

      <form
        className="kc-visit-search"
        onSubmit={searchHistory}
      >
        <label htmlFor="visit-patient-id">
          Patient ID
        </label>

        <div className="kc-visit-search-row">
          <input
            id="visit-patient-id"
            type="text"
            placeholder="Enter registered patient ID"
            value={patientId}
            onChange={(event) => setPatientId(event.target.value)}
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Searching...' : 'View History'}
          </button>
        </div>
      </form>

      {error && (
        <div className="kc-visit-error">
          {error}
        </div>
      )}

      {searched && (
        <div className="kc-visit-results">
          <div className="kc-visit-results-heading">
            <h3>Visit Timeline</h3>
            <span>{visits.length} visits found</span>
          </div>

          {visits.length === 0 ? (
            <div className="kc-visit-empty">
              No visit records were found for this patient.
            </div>
          ) : (
            <div className="kc-visit-timeline">
              {visits.map((visit, index) => (
                <article
                  className="kc-visit-item"
                  key={visit.id}
                >
                  <div className="kc-visit-marker">
                    <span>{index + 1}</span>
                  </div>

                  <div className="kc-visit-details">
                    <div className="kc-visit-details-top">
                      <h4>{visit.description}</h4>
                      <span className="kc-visit-status">
                        {visit.status}
                      </span>
                    </div>

                    <p>
                      Visit ID: {visit.id}
                    </p>

                    <time>{visit.date}</time>

                    {visit.labResults.length > 0 && (
                      <div className="kc-visit-lab-results">
                        <strong>Lab results (auto-filled)</strong>

                        <ul>
                          {visit.labResults.map((lab) => (
                            <li
                              key={lab.id}
                              className={lab.flag ? 'kc-lab-flagged' : ''}
                            >
                              <span className="kc-lab-name">
                                {lab.testName}
                              </span>

                              <span className="kc-lab-value">
                                {lab.value} {lab.unit}
                                {lab.flag && <em>{lab.flag}</em>}
                              </span>

                              {lab.referenceRange && (
                                <span className="kc-lab-range">
                                  Ref: {lab.referenceRange}
                                </span>
                              )}

                              {lab.sourceMachine && (
                                <span className="kc-lab-source">
                                  {lab.sourceMachine}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {!searched && !loading && !error && (
        <div className="kc-visit-placeholder">
          <span>▤</span>
          <strong>Patient history will appear here</strong>
          <p>
            Enter a registered patient ID to retrieve the available
            visit records from the local backend.
          </p>
        </div>
      )}

      <div className="kc-visit-privacy">
        <strong>Record privacy</strong>
        <p>
          Visit information is retrieved from the local application
          backend. Only authorised staff should access patient records.
          This feature does not independently connect to Bahmni.
        </p>
      </div>
    </section>
  )
}