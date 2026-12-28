import { useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { PatientQR } from './PatientQR'
import { OCRScannerCard, type OcrScanResult } from './OCRScannerCard'
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon, CheckIcon, VolumeIcon } from './Icons'

type GenderValue = 'male' | 'female' | 'other'
type IdSource = 'manual' | 'ocr_aadhaar' | 'ocr_abha' | 'qr_scan'

interface NewPatientProps {
  onBack: () => void
  onSubmit: (patient: Record<string, unknown>) => void
}

interface PatientData {
  first_name: string
  last_name: string
  hindi_name: string
  gender: GenderValue | ''
  age: string
  age_months: string
  age_days: string
  dob: string
  dob_estimated: boolean
  house_street: string
  village: string
  gram_panchayat: string
  tehsil: string
  district: string
  state: string
  abha_address: string
  abha_id: string
  email: string
  caste: string
  caste_same_as_last: boolean
  patient_class: string
  telephone: string
  blood_group: string
  education: string
  occupation: string
  mobile: string
  secondary_contact: string
  father_husband_name: string
  secondary_identifier: string
  smart_card_holder: string
  ayushman_id: string
  aadhaar_last4: string
  id_source: IdSource
}

const INITIAL_FORM: PatientData = {
  first_name: '', last_name: '', hindi_name: '', gender: '',
  age: '', age_months: '', age_days: '', dob: '', dob_estimated: false,
  house_street: '', village: '', gram_panchayat: '', tehsil: '', district: '', state: '',
  abha_address: '', abha_id: '',
  email: '', caste: '', caste_same_as_last: false, patient_class: '', telephone: '',
  blood_group: '', education: '', occupation: '', mobile: '', secondary_contact: '',
  father_husband_name: '', secondary_identifier: '', smart_card_holder: '',
  ayushman_id: '', aadhaar_last4: '', id_source: 'manual',
}

function formatAbhaId(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 14)
  return [d.slice(0, 2), d.slice(2, 6), d.slice(6, 10), d.slice(10, 14)].filter(Boolean).join('-')
}

function calcAgePartsFromDob(dobIso: string): { years: string; months: string; days: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  const dob = new Date(y, mo - 1, d)
  if (dob.getFullYear() !== y || dob.getMonth() !== mo - 1 || dob.getDate() !== d) return null
  const today = new Date()
  if (dob > today) return null
  let years = today.getFullYear() - y
  let months = today.getMonth() + 1 - mo
  let days = today.getDate() - d
  if (days < 0) {
    months -= 1
    const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate()
    days += prevMonthDays
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0 || years > 120) return null
  return { years: String(years), months: String(months), days: String(days) }
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') return fallback
  const detail = (data as Record<string, unknown>).detail ?? (data as Record<string, unknown>).message ?? (data as Record<string, unknown>).error
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => (item && typeof item === 'object' && typeof (item as Record<string, unknown>).msg === 'string' ? String((item as Record<string, unknown>).msg) : null))
      .filter((m): m is string => m !== null)
    if (msgs.length > 0) return msgs.join('. ')
  }
  return fallback
}

const inputClass =
  'h-10 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] transition-colors focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20'

const labelClass = 'mb-1 block text-xs font-medium text-[var(--color-text-secondary)]'

const sectionHeadingClass =
  'font-mono-num mb-3 border-b border-[var(--color-border)] pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--color-accent)]'

export function NewPatient({ onBack, onSubmit }: NewPatientProps) {
  const { language } = useLanguage()
  const hi = language === 'hi'

  const [form, setForm] = useState<PatientData>(INITIAL_FORM)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [patientId, setPatientId] = useState('')

  const fullName = `${form.first_name.trim()} ${form.last_name.trim()}`.trim()

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = hi ? 'hi-IN' : 'en-IN'
    u.rate = 0.9
    window.speechSynthesis.speak(u)
  }

  const stopSpeaking = () => window.speechSynthesis?.cancel()

  const updateField = <K extends keyof PatientData>(field: K, value: PatientData[K]) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value }
      if (field === 'last_name' && prev.caste_same_as_last) next.caste = String(value)
      return next
    })
    setError('')
  }

  const handleOcrExtracted = (result: OcrScanResult) => {
    const f = result.extracted_fields
    const parts = (f.name || '').trim().split(/\s+/).filter(Boolean)
    const first = parts[0] || ''
    const last = parts.slice(1).join(' ')
    const ageParts = f.dob ? calcAgePartsFromDob(f.dob) : null
    setForm((prev) => ({
      ...prev,
      first_name: first || prev.first_name,
      last_name: last || prev.last_name,
      hindi_name: f.hindi_name || prev.hindi_name,
      dob: f.dob || prev.dob,
      dob_estimated: f.dob ? false : (prev.dob ? prev.dob_estimated : Boolean(f.dob_estimated)),
      age: ageParts?.years || f.age || prev.age,
      age_months: ageParts?.months || f.age_months || (f.dob ? '' : prev.age_months),
      age_days: ageParts?.days || f.age_days || (f.dob ? '' : prev.age_days),
      gender: f.gender === 'male' || f.gender === 'female' || f.gender === 'other' ? f.gender : prev.gender,
      mobile: f.mobile || prev.mobile,
      village: f.village || prev.village,
      gram_panchayat: f.gram_panchayat || prev.gram_panchayat,
      house_street: f.house_street || prev.house_street,
      tehsil: f.tehsil || prev.tehsil,
      district: f.district || prev.district,
      father_husband_name: f.father_husband_name || prev.father_husband_name,
      state: f.state || prev.state,
      aadhaar_last4: f.aadhaar_last4 || prev.aadhaar_last4,
      abha_id: f.abha_id ? formatAbhaId(f.abha_id) : prev.abha_id,
      abha_address: f.abha_address || prev.abha_address,
      id_source: result.id_source,
    }))
    setError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    const age = Number(form.age)
    if (!form.first_name.trim()) { setError(hi ? 'कृपया पहला नाम दर्ज करें।' : 'Please enter First Name.'); return }
    if (!form.gender) { setError(hi ? 'कृपया लिंग चुनें।' : 'Please select Gender.'); return }
    if (!form.age || !Number.isInteger(age) || age < 1 || age > 120) {
      setError(hi ? 'कृपया 1 से 120 के बीच सही उम्र दर्ज करें।' : 'Please enter Age (Years) between 1 and 120.')
      return
    }
    if (!form.village.trim()) { setError(hi ? 'कृपया गाँव का नाम दर्ज करें।' : 'Please enter Village.'); return }
    if (!/^[6-9]\d{9}$/.test(form.mobile)) {
      setError(hi ? 'कृपया 6–9 से शुरू होने वाला 10 अंकों का मोबाइल नंबर दर्ज करें।' : 'Please enter Primary Contact (10-digit mobile starting with 6–9).')
      return
    }
    if (form.aadhaar_last4 && !/^\d{4}$/.test(form.aadhaar_last4)) {
      setError(hi ? 'आधार के केवल अंतिम 4 अंक दर्ज करें।' : 'Enter only the last 4 digits of Aadhaar.')
      return
    }
    if (form.abha_id && !/^\d{2}-\d{4}-\d{4}-\d{4}$/.test(form.abha_id)) {
      setError(hi ? 'ABHA नंबर 14 अंकों का होना चाहिए (XX-XXXX-XXXX-XXXX)।' : 'ABHA Number must be 14 digits (XX-XXXX-XXXX-XXXX).')
      return
    }

    setLoading(true)
    try {
      const payload = {
        name: fullName,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim() || null,
        hindi_name: form.hindi_name.trim() || null,
        gender: form.gender,
        age,
        age_months: form.age_months ? Number(form.age_months) : null,
        age_days: form.age_days ? Number(form.age_days) : null,
        dob: form.dob || null,
        dob_estimated: form.dob_estimated,
        house_street: form.house_street.trim() || null,
        village: form.village.trim(),
        gram_panchayat: form.gram_panchayat.trim() || null,
        tehsil: form.tehsil.trim() || null,
        district: form.district.trim() || null,
        state: form.state.trim() || null,
        abha_address: form.abha_address.trim().toLowerCase() || null,
        abha_id: form.abha_id.trim() || null,
        email: form.email.trim() || null,
        caste: form.caste.trim() || null,
        patient_class: form.patient_class || null,
        telephone: form.telephone.trim() || null,
        blood_group: form.blood_group || null,
        education: form.education || null,
        occupation: form.occupation || null,
        mobile: form.mobile,
        secondary_contact: form.secondary_contact.trim() || null,
        father_husband_name: form.father_husband_name.trim() || null,
        secondary_identifier: form.secondary_identifier.trim() || null,
        smart_card_holder: form.smart_card_holder || null,
        ayushman_id: form.ayushman_id.trim() || null,
        aadhaar_last4: form.aadhaar_last4.trim() || null,
        id_source: form.id_source,
      }

      const response = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data: unknown = await response.json().catch(() => null)
      if (response.status === 409) {
        setError(hi ? 'इस मोबाइल नंबर से पहले ही पंजीकरण हो चुका है।' : 'This mobile number is already registered.')
        return
      }
      if (!response.ok) {
        throw new Error(getErrorMessage(data, hi ? 'पंजीकरण नहीं हो पाया।' : 'Registration failed.'))
      }
      const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
      setPatientId(String(obj.patient_id ?? obj.id ?? ''))
      setSuccess(true)
      speak(hi ? 'पंजीकरण सफल रहा।' : 'Registration complete.')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.')
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="mx-auto w-full max-w-2xl py-2">
        <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="border-b border-[var(--color-border)] bg-[var(--color-ok-bg)] px-6 py-5 text-center">
            <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-ok-border)] bg-[var(--color-panel)] text-[var(--color-ok)]">
              <CheckIcon size={20} />
            </span>
            <h2 className="mt-3 text-xl font-semibold text-[var(--color-text)]">
              {hi ? 'पंजीकरण सफल' : 'Registration Complete'}
            </h2>
          </div>
          <div className="space-y-5 p-6">
            <div className="rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-center">
              <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--color-muted)]">Patient ID</p>
              <p className="font-mono-num mt-1 text-base font-semibold text-[var(--color-accent)]">{patientId}</p>
            </div>
            {patientId && (
              <PatientQR
                patientId={patientId}
                name={fullName}
                age={Number(form.age)}
                gender={form.gender}
                mobile={form.mobile}
                village={form.village.trim()}
                abhaId={form.abha_id || undefined}
                aadhaarLast4={form.aadhaar_last4 || undefined}
              />
            )}
            <button
              type="button"
              onClick={() => { stopSpeaking(); onSubmit({ ...form, name: fullName, age: Number(form.age) }) }}
              className="inline-flex h-11 w-full items-center justify-center rounded-[7px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)]"
            >
              {hi ? 'मुख्य पृष्ठ पर लौटें' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 py-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => { stopSpeaking(); onBack() }} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)]">
          <ArrowLeftIcon size={14} /><span>{hi ? 'वापस' : 'Back'}</span>
        </button>
        <button type="button" onClick={() => speak(hi ? 'कृपया फॉर्म भरें या कार्ड स्कैन करें।' : 'Scan QR or Aadhaar, or complete the fields below.')} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] px-3 text-[13px] font-medium text-[var(--color-accent)]">
          <VolumeIcon size={14} /><span>{hi ? 'सुनें' : 'Listen'}</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--color-text)]">
            {hi ? 'नया मरीज पंजीकरण' : 'New Patient'}
          </h1>
          <span className="font-mono-num rounded-[6px] border border-[var(--color-border)] bg-[var(--color-panel)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-muted)]">
            PREFIX: GAN
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-6 p-6">
          <OCRScannerCard isHindi={hi} onExtracted={handleOcrExtracted} />

          {/* Section 1: Patient Details */}
          <div>
            <h2 className={sectionHeadingClass}>{hi ? 'मरीज़ का विवरण' : 'Patient Details'}</h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="np-first" className={labelClass}>{hi ? 'पहला नाम' : 'First Name'} <span className="text-[var(--color-err)]">*</span></label>
                <input id="np-first" type="text" value={form.first_name} onChange={(e) => updateField('first_name', e.target.value)} placeholder="First Name" className={inputClass} />
              </div>
              <div>
                <label htmlFor="np-last" className={labelClass}>{hi ? 'उपनाम / अंतिम नाम' : 'Last Name'}</label>
                <input id="np-last" type="text" value={form.last_name} onChange={(e) => updateField('last_name', e.target.value)} placeholder="Last Name" className={inputClass} />
                <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
                  <input type="checkbox" checked={form.caste_same_as_last} onChange={(e) => setForm((p) => ({ ...p, caste_same_as_last: e.target.checked, caste: e.target.checked ? p.last_name : p.caste }))} />
                  {hi ? 'जाति उपनाम के समान' : 'Caste same as Last Name'}
                </label>
              </div>
              <div>
                <label htmlFor="np-hindi" className={labelClass}>{hi ? 'मरीज़ का नाम (हिंदी)' : 'मरीज़ का नाम (Hindi)'}</label>
                <input id="np-hindi" type="text" value={form.hindi_name} onChange={(e) => updateField('hindi_name', e.target.value)} placeholder="मरीज़ का नाम" className={inputClass} />
              </div>
              <div>
                <label htmlFor="np-gender" className={labelClass}>{hi ? 'लिंग' : 'Gender'} <span className="text-[var(--color-err)]">*</span></label>
                <select id="np-gender" value={form.gender} onChange={(e) => updateField('gender', e.target.value as GenderValue | '')} className={inputClass}>
                  <option value="">Select Gender</option>
                  <option value="male">{hi ? 'पुरुष (Male)' : 'Male'}</option>
                  <option value="female">{hi ? 'महिला (Female)' : 'Female'}</option>
                  <option value="other">{hi ? 'अन्य (Other)' : 'Other'}</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="np-age" className={labelClass}>{hi ? 'उम्र (वर्ष)' : 'Years'} <span className="text-[var(--color-err)]">*</span></label>
                  <input id="np-age" type="number" min={1} max={120} value={form.age} onChange={(e) => updateField('age', e.target.value)} placeholder="Yrs" className={`${inputClass} font-mono-num`} />
                </div>
                <div>
                  <label htmlFor="np-mo" className={labelClass}>{hi ? 'माह' : 'Months'}</label>
                  <input id="np-mo" type="number" min={0} max={11} value={form.age_months} onChange={(e) => updateField('age_months', e.target.value)} placeholder="Mo" className={`${inputClass} font-mono-num`} />
                </div>
                <div>
                  <label htmlFor="np-days" className={labelClass}>{hi ? 'दिन' : 'Days'}</label>
                  <input id="np-days" type="number" min={0} max={30} value={form.age_days} onChange={(e) => updateField('age_days', e.target.value)} placeholder="Days" className={`${inputClass} font-mono-num`} />
                </div>
              </div>
              <div>
                <label htmlFor="np-dob" className={labelClass}>{hi ? 'जन्म तिथि' : 'Date of Birth'}</label>
                <input id="np-dob" type="date" value={form.dob} onChange={(e) => { const d = e.target.value; const parts = calcAgePartsFromDob(d); setForm((p) => ({ ...p, dob: d, dob_estimated: parts ? false : p.dob_estimated, age: parts?.years ?? p.age, age_months: parts?.months ?? p.age_months, age_days: parts?.days ?? p.age_days })) }} className={`${inputClass} font-mono-num`} />
                <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
                  <input type="checkbox" checked={form.dob_estimated} onChange={(e) => updateField('dob_estimated', e.target.checked)} />
                  {hi ? 'अनुमानित' : 'Estimated'}
                </label>
              </div>
            </div>
          </div>

          {/* Section 2: Address Information */}
          <div>
            <h2 className={sectionHeadingClass}>{hi ? 'पता जानकारी' : 'Address Information'}</h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div><label htmlFor="np-house" className={labelClass}>House No., Street</label><input id="np-house" type="text" value={form.house_street} onChange={(e) => updateField('house_street', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-village" className={labelClass}>{hi ? 'गाँव' : 'Village'} <span className="text-[var(--color-err)]">*</span></label><input id="np-village" type="text" value={form.village} onChange={(e) => updateField('village', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-gp" className={labelClass}>Gram Panchayat</label><input id="np-gp" type="text" value={form.gram_panchayat} onChange={(e) => updateField('gram_panchayat', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-tehsil" className={labelClass}>Tehsil</label><input id="np-tehsil" type="text" value={form.tehsil} onChange={(e) => updateField('tehsil', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-dist" className={labelClass}>District</label><input id="np-dist" type="text" value={form.district} onChange={(e) => updateField('district', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-state" className={labelClass}>State</label><input id="np-state" type="text" value={form.state} onChange={(e) => updateField('state', e.target.value)} className={inputClass} /></div>
            </div>
          </div>

          {/* Section 3: Additional Identifiers */}
          <div>
            <h2 className={sectionHeadingClass}>{hi ? 'अतिरिक्त पहचानकर्ता' : 'Additional Identifiers'}</h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div><label htmlFor="np-abha-addr" className={labelClass}>ABHA Address</label><input id="np-abha-addr" type="text" value={form.abha_address} onChange={(e) => updateField('abha_address', e.target.value)} placeholder="name@abdm" className={`${inputClass} font-mono-num`} /></div>
              <div><label htmlFor="np-abha" className={labelClass}>ABHA Number</label><input id="np-abha" type="text" inputMode="numeric" maxLength={17} value={form.abha_id} onChange={(e) => updateField('abha_id', formatAbhaId(e.target.value))} placeholder="XX-XXXX-XXXX-XXXX" className={`${inputClass} font-mono-num`} /></div>
            </div>
          </div>

          {/* Section 4: Other Information */}
          <div>
            <h2 className={sectionHeadingClass}>{hi ? 'अन्य जानकारी' : 'Other Information'}</h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div><label htmlFor="np-mobile" className={labelClass}>Primary Contact (Mobile) <span className="text-[var(--color-err)]">*</span></label><input id="np-mobile" type="tel" inputMode="numeric" maxLength={10} value={form.mobile} onChange={(e) => updateField('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit (6–9...)" className={`${inputClass} font-mono-num`} /></div>
              <div><label htmlFor="np-sec-contact" className={labelClass}>Secondary Contact</label><input id="np-sec-contact" type="tel" value={form.secondary_contact} onChange={(e) => updateField('secondary_contact', e.target.value)} className={`${inputClass} font-mono-num`} /></div>
              <div><label htmlFor="np-tel" className={labelClass}>Telephone Number</label><input id="np-tel" type="tel" value={form.telephone} onChange={(e) => updateField('telephone', e.target.value)} className={`${inputClass} font-mono-num`} /></div>
              <div><label htmlFor="np-email" className={labelClass}>Email Address</label><input id="np-email" type="email" value={form.email} onChange={(e) => updateField('email', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-fh" className={labelClass}>Father&apos;s/Husband&apos;s Name</label><input id="np-fh" type="text" value={form.father_husband_name} onChange={(e) => updateField('father_husband_name', e.target.value)} className={inputClass} /></div>
              <div><label htmlFor="np-caste" className={labelClass}>Caste</label><input id="np-caste" type="text" value={form.caste} onChange={(e) => updateField('caste', e.target.value)} className={inputClass} /></div>
              <div>
                <label htmlFor="np-class" className={labelClass}>Class</label>
                <select id="np-class" value={form.patient_class} onChange={(e) => updateField('patient_class', e.target.value)} className={inputClass}>
                  <option value="">Select</option><option value="General">General</option><option value="OBC">OBC</option><option value="SC">SC</option><option value="ST">ST</option>
                </select>
              </div>
              <div>
                <label htmlFor="np-blood" className={labelClass}>Blood Group</label>
                <select id="np-blood" value={form.blood_group} onChange={(e) => updateField('blood_group', e.target.value)} className={inputClass}>
                  <option value="">Select</option><option value="A+">A+</option><option value="A-">A-</option><option value="B+">B+</option><option value="B-">B-</option><option value="AB+">AB+</option><option value="AB-">AB-</option><option value="O+">O+</option><option value="O-">O-</option>
                </select>
              </div>
              <div>
                <label htmlFor="np-edu" className={labelClass}>Education Details</label>
                <select id="np-edu" value={form.education} onChange={(e) => updateField('education', e.target.value)} className={inputClass}>
                  <option value="">Select</option><option value="None">None</option><option value="Primary">Primary</option><option value="Secondary">Secondary</option><option value="Higher Secondary">Higher Secondary</option><option value="Graduate">Graduate</option><option value="Post Graduate">Post Graduate</option>
                </select>
              </div>
              <div>
                <label htmlFor="np-occ" className={labelClass}>Occupation</label>
                <select id="np-occ" value={form.occupation} onChange={(e) => updateField('occupation', e.target.value)} className={inputClass}>
                  <option value="">Select</option><option value="Farmer">Farmer</option><option value="Labourer">Labourer</option><option value="Salaried">Salaried</option><option value="Business">Business</option><option value="Student">Student</option><option value="Homemaker">Homemaker</option><option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="np-smart" className={labelClass}>Smart card holder</label>
                <select id="np-smart" value={form.smart_card_holder} onChange={(e) => updateField('smart_card_holder', e.target.value)} className={inputClass}>
                  <option value="">Select</option><option value="Yes">Yes</option><option value="No">No</option>
                </select>
              </div>
              <div>
                <label htmlFor="np-aadhaar" className={labelClass}>Aadhaar Card Number (last 4)</label>
                <input id="np-aadhaar" type="text" inputMode="numeric" maxLength={4} value={form.aadhaar_last4} onChange={(e) => updateField('aadhaar_last4', e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="XXXX-XXXX-1234" className={`${inputClass} font-mono-num`} />
              </div>
              <div><label htmlFor="np-ayushman" className={labelClass}>Ayushman Id</label><input id="np-ayushman" type="text" value={form.ayushman_id} onChange={(e) => updateField('ayushman_id', e.target.value)} className={`${inputClass} font-mono-num`} /></div>
              <div><label htmlFor="np-sec-id" className={labelClass}>Secondary Identifier</label><input id="np-sec-id" type="text" value={form.secondary_identifier} onChange={(e) => updateField('secondary_identifier', e.target.value)} className={`${inputClass} font-mono-num`} /></div>
            </div>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-4 py-3 text-sm text-[var(--color-err)]">
              <AlertIcon size={16} className="mt-0.5 shrink-0" /><span>{error}</span>
            </div>
          )}

          <div className="flex justify-end border-t border-[var(--color-border)] pt-5">
            <button type="submit" disabled={loading} className="inline-flex h-11 items-center justify-center gap-2 rounded-[7px] bg-[var(--color-accent)] px-7 text-sm font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-60">
              {loading ? <span>{hi ? 'सहेज रहे हैं…' : 'Saving…'}</span> : <><span>{hi ? 'पंजीकरण करें' : 'Register Patient'}</span><ArrowRightIcon size={15} /></>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}