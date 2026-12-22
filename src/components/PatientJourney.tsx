import { useState } from 'react'

type JourneyStep = {
  title: string
  description: string
  icon: string
}

const journeySteps: JourneyStep[] = [
  {
    title: 'Patient Registration',
    description: 'Patient details are captured through the healthcare kiosk.',
    icon: '01',
  },
  {
    title: 'Identity Verification',
    description: 'Existing patient information can be checked using the lookup workflow.',
    icon: '02',
  },
  {
    title: 'Consultation',
    description: 'The healthcare team can record the consultation and visit.',
    icon: '03',
  },
  {
    title: 'Visit Record',
    description: 'Visit information is stored in the local application database.',
    icon: '04',
  },
  {
    title: 'EMR Queue',
    description: 'Mapped information can be placed in the local EMR synchronization queue.',
    icon: '05',
  },
  {
    title: 'Synchronization',
    description: 'Records require a configured external Bahmni connection before actual synchronization.',
    icon: '06',
  },
]

export function PatientJourney() {
  const [activeStep, setActiveStep] = useState(0)

  return (
    <section className="kc-section">
      <div className="kc-journey-card">
        <div className="kc-journey-header">
          <div>
            <span className="kc-eyebrow">END-TO-END WORKFLOW</span>
            <h2>Patient Journey</h2>
            <p>
              Follow the digital healthcare journey from registration
              to electronic medical record integration.
            </p>
          </div>

          <span className="kc-prototype-tag">WORKFLOW OVERVIEW</span>
        </div>

        <div className="kc-journey-progress">
          <div className="kc-journey-progress-track">
            <div
              className="kc-journey-progress-fill"
              style={{
                width: `${((activeStep + 1) / journeySteps.length) * 100}%`,
              }}
            />
          </div>

          <span>
            Step {activeStep + 1} of {journeySteps.length}
          </span>
        </div>

        <div className="kc-journey-list">
          {journeySteps.map((step, index) => (
            <button
              type="button"
              key={step.title}
              className={`kc-journey-step ${
                activeStep === index ? 'active' : ''
              }`}
              onClick={() => setActiveStep(index)}
            >
              <span className="kc-journey-number">{step.icon}</span>

              <span className="kc-journey-step-content">
                <strong>{step.title}</strong>
                <small>{step.description}</small>
              </span>

              <span className="kc-journey-chevron">
                {activeStep === index ? '●' : '›'}
              </span>
            </button>
          ))}
        </div>

        <div className="kc-journey-detail">
          <span className="kc-eyebrow">SELECTED WORKFLOW STAGE</span>
          <h3>{journeySteps[activeStep].title}</h3>
          <p>{journeySteps[activeStep].description}</p>
        </div>

        <p className="kc-journey-note">
          This is an illustrative workflow. It does not represent the
          verified status of an individual patient's record.
        </p>
      </div>
    </section>
  )
}