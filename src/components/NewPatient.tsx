import { useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { PatientQR } from './PatientQR'
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon, CheckIcon, LockIcon, VolumeIcon } from './Icons'

type GenderValue = 'male' | 'female' | 'other'

interface NewPatientProps {
  onBack: () => void
  onSubmit: (patient: { name: string; age: number; gender: GenderValue; mobile: string; village: string }) => void
}

interface PatientData {
  name: string
  age: string
  gender: GenderValue | ''
  mobile: string
  village: string
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback
  const detail = (data as Record<string, unknown>).detail ?? (data as Record<string, unknown>).message ?? (data as Record<string, unknown>).error
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).msg === 'string') {
          return String((item as Record<string, unknown>).msg)
        }
        return null
      })
      .filter((m): m is string => m !== null)
    if (msgs.length > 0) return msgs.join('. ')
  }
  return fallback
}

const inputClass =
  'h-11 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20'

export function NewPatient({ onBack, onSubmit }: NewPatientProps) {
  const { language } = useLanguage()
  const hi = language === 'hi'

  const [form, setForm] = useState<PatientData>({ name: '', age: '', gender: '', mobile: '', village: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [patientId, setPatientId] = useState('')

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = hi ? 'hi-IN' : 'en-IN'
    u.rate = 0.9
    window.speechSynthesis.speak(u)
  }

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel()
  }

  const updateField = <K extends keyof PatientData>(field: K, value: PatientData[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    setError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    const trimmedName = form.name.trim()
    const trimmedVillage = form.village.trim()
    const age = Number(form.age)

    if (!trimmedName) {
      setError(hi ? 'कृपया अपना पूरा नाम दर्ज करें।' : 'Please enter your full name.')
      return
    }
    if (!form.age || !Number.isInteger(age) || age < 1 || age > 120) {
      setError(hi ? 'कृपया 1 से 120 के बीच सही उम्र दर्ज करें।' : 'Please enter a valid age between 1 and 120.')
      return
    }
    if (!/^[6-9]\d{9}$/.test(form.mobile)) {
      setError(hi ? 'कृपया 6, 7, 8 या 9 से शुरू होने वाला 10 अंकों का मोबाइल नंबर दर्ज करें।' : 'Please enter a valid 10-digit mobile number starting with 6–9.')
      return
    }
    if (!trimmedVillage) {
      setError(hi ? 'कृपया अपने गाँव या शहर का नाम दर्ज करें।' : 'Please enter your village or city.')
      return
    }
    if (!form.gender) {
      setError(hi ? 'कृपया लिंग चुनें।' : 'Please select a gender option.')
      return
    }

    const gender: GenderValue = form.gender
    setLoading(true)

    try {
      const response = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          age,
          gender,
          mobile: form.mobile,
          village: trimmedVillage,
        }),
      })

      const data: unknown = await response.json().catch(() => null)

      if (response.status === 409) {
        setError(hi ? 'इस मोबाइल नंबर से पहले ही पंजीकरण हो चुका है।' : 'This mobile number is already registered.')
        return
      }
      if (!response.ok) {
        throw new Error(getErrorMessage(data, hi ? 'पंजीकरण नहीं हो पाया। कृपया दोबारा प्रयास करें।' : 'Registration failed. Please try again.'))
      }

      const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
      setPatientId(String(obj.patient_id ?? obj.id ?? ''))
      setSuccess(true)
      speak(hi ? 'आपका पंजीकरण सफलतापूर्वक हो गया है। धन्यवाद।' : 'Your registration was successful. Thank you.')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (hi ? 'पंजीकरण पूरा नहीं हो पाया।' : 'Unable to complete registration.'))
    } finally {
      setLoading(false)
    }
  }

  const genderOptions: { value: GenderValue; label: string }[] = [
    { value: 'male', label: hi ? 'पुरुष' : 'Male' },
    { value: 'female', label: hi ? 'महिला' : 'Female' },
    { value: 'other', label: hi ? 'अन्य' : 'Other' },
  ]

  if (success) {
    return (
      <div className="mx-auto w-full max-w-xl py-2">
        <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="border-b border-[var(--color-border)] bg-[var(--color-ok-bg)] px-6 py-5 text-center">
            <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-ok-border)] bg-[var(--color-panel)] text-[var(--color-ok)]">
              <CheckIcon size={20} />
            </span>
            <h2 className="mt-3 text-xl font-semibold text-[var(--color-text)]">
              {hi ? 'पंजीकरण सफल' : 'Registration Complete'}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {hi ? 'आपका मरीज रिकॉर्ड सुरक्षित रूप से सहेज लिया गया है।' : 'Your patient record has been saved to the local database.'}
            </p>
          </div>
          <div className="space-y-5 p-6">
            <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3.5 text-center">
              <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--color-muted)]">
                {hi ? 'मरीज आईडी' : 'Patient ID'}
              </p>
              <p className="font-mono-num mt-1 break-all text-base font-semibold text-[var(--color-accent)]">{patientId}</p>
            </div>
            {patientId && <PatientQR patientId={patientId} />}
            <button
              type="button"
              onClick={() => {
                stopSpeaking()
                onSubmit({
                  name: form.name.trim(),
                  age: Number(form.age),
                  gender: (form.gender || 'other') as GenderValue,
                  mobile: form.mobile,
                  village: form.village.trim(),
                })
              }}
              className="inline-flex h-11 w-full items-center justify-center rounded-[7px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-[var(--color-accent-fg)] transition-colors hover:bg-[var(--color-accent-strong)]"
            >
              {hi ? 'मुख्य पृष्ठ पर लौटें' : 'Done — Back to Kiosk Home'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 py-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => { stopSpeaking(); onBack() }} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-[13px] font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface)]">
          <ArrowLeftIcon size={14} /><span>{hi ? 'वापस जाएं' : 'Back to Services'}</span>
        </button>
        <button type="button" onClick={() => speak(hi ? 'नया मरीज पंजीकरण फॉर्म। अपना नाम, उम्र 1 से 120, 10 अंकों का मोबाइल नंबर, गाँव या शहर और लिंग चुनें।' : 'Patient registration form. Enter your full name, age between 1 and 120, a 10-digit mobile number starting with 6 to 9, your village or city, and select your gender.')} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] px-3.5 text-[13px] font-medium text-[var(--color-accent)] transition-colors hover:brightness-95">
          <VolumeIcon size={14} /><span>{hi ? 'निर्देश सुनें' : 'Hear Instructions'}</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
        <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-5">
          <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-muted)]">{hi ? 'कियोस्क पंजीकरण · चरण 01' : 'Kiosk Registration · Step 01'}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[var(--color-text)]">{hi ? 'नया मरीज पंजीकरण' : 'New Patient Registration'}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{hi ? 'कृपया नीचे दिए गए सभी आवश्यक विवरण भरें।' : 'Enter the patient details below to generate a unique patient ID.'}</p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="np-name" className="mb-1.5 block text-[13px] font-medium text-[var(--color-text)]">{hi ? 'पूरा नाम' : 'Full Name'} <span className="text-[var(--color-err)]">*</span></label>
              <input id="np-name" type="text" autoComplete="name" value={form.name} onChange={(e) => updateField('name', e.target.value)} placeholder={hi ? 'अपना पूरा नाम लिखें' : 'e.g. Ramesh Verma'} className={inputClass} />
            </div>
            <div>
              <label htmlFor="np-age" className="mb-1.5 block text-[13px] font-medium text-[var(--color-text)]">{hi ? 'उम्र (वर्ष)' : 'Age (years)'} <span className="text-[var(--color-err)]">*</span></label>
              <input id="np-age" type="number" inputMode="numeric" min={1} max={120} value={form.age} onChange={(e) => updateField('age', e.target.value)} placeholder="1–120" className={`${inputClass} font-mono-num`} />
            </div>
            <div>
              <label htmlFor="np-mobile" className="mb-1.5 block text-[13px] font-medium text-[var(--color-text)]">{hi ? 'मोबाइल नंबर' : 'Mobile Number'} <span className="text-[var(--color-err)]">*</span></label>
              <input id="np-mobile" type="tel" inputMode="numeric" maxLength={10} autoComplete="tel" value={form.mobile} onChange={(e) => updateField('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder={hi ? '10 अंकों का नंबर' : '10-digit number (6–9...)'} className={`${inputClass} font-mono-num`} />
              <p className="font-mono-num mt-1 text-[11px] text-[var(--color-muted)]">{form.mobile.length}/10 {hi ? 'अंक' : 'digits'}</p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="np-village" className="mb-1.5 block text-[13px] font-medium text-[var(--color-text)]">{hi ? 'गाँव / शहर' : 'Village / City'} <span className="text-[var(--color-err)]">*</span></label>
              <input id="np-village" type="text" autoComplete="off" value={form.village} onChange={(e) => updateField('village', e.target.value)} placeholder={hi ? 'अपने गाँव या शहर का नाम' : 'Enter village or city name'} className={inputClass} />
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 block text-[13px] font-medium text-[var(--color-text)]">{hi ? 'लिंग' : 'Gender'} <span className="text-[var(--color-err)]">*</span></legend>
            <div className="grid grid-cols-3 gap-2.5">
              {genderOptions.map((opt) => {
                const selected = form.gender === opt.value
                return (
                  <button key={opt.value} type="button" aria-pressed={selected} onClick={() => updateField('gender', opt.value)} className={`flex h-11 items-center justify-center gap-2 rounded-[7px] border text-sm font-medium transition-colors ${selected ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]' : 'border-[var(--color-border-strong)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'}`}>
                    {selected && <CheckIcon size={14} />}
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-4 py-3 text-sm text-[var(--color-err)]">
              <AlertIcon size={16} className="mt-0.5 shrink-0" /><span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-5">
            <p className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]"><LockIcon size={13} />{hi ? 'केवल स्थानीय रिकॉर्ड प्रबंधन हेतु' : 'Stored locally for care record management'}</p>
            <button type="submit" disabled={loading} className="inline-flex h-11 items-center justify-center gap-2 rounded-[7px] bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-fg)] transition-colors hover:bg-[var(--color-accent-strong)] disabled:cursor-wait disabled:opacity-60">
              {loading ? <span>{hi ? 'पंजीकरण हो रहा है…' : 'Registering…'}</span> : <><span>{hi ? 'पंजीकरण करें' : 'Register Patient'}</span><ArrowRightIcon size={15} /></>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}