import { useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/LanguageContext'

interface PatientDetails {
  name: string
  age: string
  gender: string
  mobile: string
  village: string
}

interface PatientResponse {
  patient_id: string
  name: string
  age: number
  gender: string
  mobile: string
  village: string
}

interface NewPatientProps {
  onBack: () => void
  onSubmit: (patient: PatientDetails) => void
}

export function NewPatient({ onBack }: NewPatientProps) {
  const { language } = useLanguage()

  const content = {
    en: {
      badge: 'COMMUNITY HEALTHCARE',
      title: 'New Patient Registration',
      subtitle: 'Please provide your basic information to create your health record.',
      step: 'Patient information',
      name: 'Full Name',
      nameHint: 'Enter your name as it appears on your documents.',
      namePlaceholder: 'Enter full name',
      age: 'Age',
      agePlaceholder: 'Enter age',
      gender: 'Gender',
      selectGender: 'Select gender',
      male: 'Male',
      female: 'Female',
      other: 'Other',
      mobile: 'Mobile Number',
      mobilePlaceholder: 'Enter 10-digit mobile number',
      mobileHint: 'Used to find your registration later.',
      village: 'Village / Town',
      villagePlaceholder: 'Enter village or town name',
      submit: 'Register Patient',
      submitting: 'Registering...',
      back: 'Back',
      invalidMobile: 'Enter a valid 10-digit Indian mobile number.',
      invalidAge: 'Please enter an age between 1 and 120.',
      invalidName: 'Please enter your full name.',
      invalidVillage: 'Please enter your village or town.',
      success: 'Registration Successful!',
      successSubtitle: 'Your patient record has been created.',
      patientId: 'Your Patient ID',
      duplicate: 'This mobile number is already registered. Please use Existing Patient to find your record.',
      failure: 'Registration failed. Please check your connection and try again.',
      privacy: 'Your information is collected to create a healthcare record. Please ask the kiosk operator for help if needed.',
      note: 'Please check your details before submitting.',
      done: 'Return to Home',
    },
    hi: {
      badge: 'सामुदायिक स्वास्थ्य सेवा',
      title: 'नए मरीज का पंजीकरण',
      subtitle: 'अपना स्वास्थ्य रिकॉर्ड बनाने के लिए कृपया सामान्य जानकारी भरें।',
      step: 'मरीज की जानकारी',
      name: 'पूरा नाम',
      nameHint: 'दस्तावेजों में लिखा अपना नाम दर्ज करें।',
      namePlaceholder: 'अपना पूरा नाम लिखें',
      age: 'उम्र',
      agePlaceholder: 'अपनी उम्र दर्ज करें',
      gender: 'लिंग',
      selectGender: 'लिंग चुनें',
      male: 'पुरुष',
      female: 'महिला',
      other: 'अन्य',
      mobile: 'मोबाइल नंबर',
      mobilePlaceholder: '10 अंकों का मोबाइल नंबर दर्ज करें',
      mobileHint: 'बाद में आपका पंजीकरण खोजने के लिए इसका उपयोग होगा।',
      village: 'गाँव / शहर',
      villagePlaceholder: 'अपने गाँव या शहर का नाम लिखें',
      submit: 'पंजीकरण करें',
      submitting: 'पंजीकरण हो रहा है...',
      back: 'वापस जाएँ',
      invalidMobile: 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।',
      invalidAge: 'कृपया 1 से 120 के बीच सही उम्र दर्ज करें।',
      invalidName: 'कृपया अपना पूरा नाम दर्ज करें।',
      invalidVillage: 'कृपया अपने गाँव या शहर का नाम दर्ज करें।',
      success: 'पंजीकरण सफल हुआ!',
      successSubtitle: 'आपका मरीज रिकॉर्ड बना दिया गया है।',
      patientId: 'आपकी मरीज आईडी',
      duplicate: 'यह मोबाइल नंबर पहले से पंजीकृत है। अपना रिकॉर्ड खोजने के लिए पहले से पंजीकृत मरीज विकल्प चुनें।',
      failure: 'पंजीकरण नहीं हो पाया। कृपया इंटरनेट कनेक्शन जाँचकर दोबारा प्रयास करें।',
      privacy: 'आपकी जानकारी स्वास्थ्य रिकॉर्ड बनाने के लिए ली जाती है। जरूरत पड़ने पर कियोस्क ऑपरेटर से सहायता लें।',
      note: 'सबमिट करने से पहले अपनी जानकारी जाँच लें।',
      done: 'मुख्य पेज पर जाएँ',
    },
  }

  const t = content[language === 'hi' ? 'hi' : 'en']

  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [mobile, setMobile] = useState('')
  const [village, setVillage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [registeredPatient, setRegisteredPatient] =
    useState<PatientResponse | null>(null)

  const inputClass =
    'w-full min-h-14 rounded-xl border border-(--color-border) bg-(--color-panel) px-4 py-3 text-base text-(--color-text) outline-none transition focus:border-(--color-accent) focus:ring-4 focus:ring-(--color-accent)/10'

  const labelClass =
    'mb-2 block text-sm font-semibold text-(--color-text)'

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    if (!name.trim()) {
      setError(t.invalidName)
      return
    }

    if (!age || Number(age) < 1 || Number(age) > 120) {
      setError(t.invalidAge)
      return
    }

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setError(t.invalidMobile)
      return
    }

    if (!village.trim()) {
      setError(t.invalidVillage)
      return
    }

    setIsSubmitting(true)

    try {
      const response = await fetch('/api/patients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          age: Number(age),
          gender,
          mobile,
          village: village.trim(),
        }),
      })

      if (response.status === 409) {
        setError(t.duplicate)
        return
      }

      if (!response.ok) {
        throw new Error(`Registration failed: ${response.status}`)
      }

      const data: PatientResponse = await response.json()
      setRegisteredPatient(data)
    } catch (err) {
      console.error('Patient registration error:', err)
      setError(t.failure)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (registeredPatient) {
    return (
      <section className="mx-auto w-full max-w-xl px-2 py-8 sm:py-12">
        <div className="rounded-3xl border border-(--color-border) bg-(--color-panel) p-6 text-center shadow-(--shadow-soft) sm:p-10">

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-4xl text-emerald-700">
            ✓
          </div>

          <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
            KIOSKSCONNECT
          </p>

          <h2 className="mt-3 text-2xl font-bold text-(--color-text) sm:text-3xl">
            {t.success}
          </h2>

          <p className="mt-2 text-sm text-(--color-muted)">
            {t.successSubtitle}
          </p>

          <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-sm font-medium text-emerald-800">
              {t.patientId}
            </p>

            <p className="mt-3 break-all text-lg font-bold text-emerald-900 sm:text-xl">
              {registeredPatient.patient_id}
            </p>
          </div>

          <div className="mt-6 space-y-3 rounded-2xl border border-(--color-border) p-5 text-left">
            <p className="text-sm text-(--color-muted)">
              <span className="font-semibold text-(--color-text)">
                {t.name}:
              </span>{' '}
              {registeredPatient.name}
            </p>

            <p className="text-sm text-(--color-muted)">
              <span className="font-semibold text-(--color-text)">
                {t.age}:
              </span>{' '}
              {registeredPatient.age}
            </p>

            <p className="text-sm text-(--color-muted)">
              <span className="font-semibold text-(--color-text)">
                {t.mobile}:
              </span>{' '}
              {registeredPatient.mobile}
            </p>

            <p className="text-sm text-(--color-muted)">
              <span className="font-semibold text-(--color-text)">
                {t.village}:
              </span>{' '}
              {registeredPatient.village}
            </p>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="mt-8 min-h-14 w-full rounded-xl bg-(--color-accent) px-6 py-4 font-bold text-white transition hover:opacity-90 focus:outline-none focus:ring-4 focus:ring-(--color-accent)/20"
          >
            {t.done}
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 py-4 sm:py-8">

      <div className="text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-xs font-bold tracking-wider text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          {t.badge}
        </div>

        <h2 className="text-2xl font-bold tracking-tight text-(--color-text) sm:text-3xl">
          {t.title}
        </h2>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-(--color-muted) sm:text-base">
          {t.subtitle}
        </p>
      </div>

      <div className="rounded-3xl border border-(--color-border) bg-(--color-panel) p-5 shadow-(--shadow-soft) sm:p-8">

        <div className="mb-7 flex items-center gap-3 border-b border-(--color-border) pb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-(--color-accent)/10 text-xl text-(--color-accent)">
            ♙
          </div>

          <div>
            <h3 className="font-bold text-(--color-text)">
              {t.step}
            </h3>
            <p className="mt-1 text-xs text-(--color-muted)">
              {t.note}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">

          <div className="grid gap-5 sm:grid-cols-2">

            <div className="sm:col-span-2">
              <label htmlFor="patient-name" className={labelClass}>
                {t.name} *
              </label>

              <input
                id="patient-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t.namePlaceholder}
                className={inputClass}
                required
              />

              <p className="mt-2 text-xs text-(--color-muted)">
                {t.nameHint}
              </p>
            </div>

            <div>
              <label htmlFor="patient-age" className={labelClass}>
                {t.age} *
              </label>

              <input
                id="patient-age"
                type="number"
                inputMode="numeric"
                min="1"
                max="120"
                value={age}
                onChange={(event) => setAge(event.target.value)}
                placeholder={t.agePlaceholder}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="patient-gender" className={labelClass}>
                {t.gender} *
              </label>

              <select
                id="patient-gender"
                value={gender}
                onChange={(event) => setGender(event.target.value)}
                className={inputClass}
                required
              >
                <option value="">{t.selectGender}</option>
                <option value="male">{t.male}</option>
                <option value="female">{t.female}</option>
                <option value="other">{t.other}</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="patient-mobile" className={labelClass}>
                {t.mobile} *
              </label>

              <input
                id="patient-mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={mobile}
                onChange={(event) =>
                  setMobile(event.target.value.replace(/\D/g, ''))
                }
                placeholder={t.mobilePlaceholder}
                className={inputClass}
                required
              />

              <p className="mt-2 text-xs text-(--color-muted)">
                {t.mobileHint}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="patient-village" className={labelClass}>
                {t.village} *
              </label>

              <input
                id="patient-village"
                type="text"
                autoComplete="address-level2"
                value={village}
                onChange={(event) => setVillage(event.target.value)}
                placeholder={t.villagePlaceholder}
                className={inputClass}
                required
              />
            </div>

          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
            >
              <span className="mr-2 font-bold">!</span>
              {error}
            </div>
          )}

          <div className="rounded-xl border border-(--color-border) bg-(--color-bg) p-4">
            <p className="text-xs leading-6 text-(--color-muted)">
              <span className="font-bold text-(--color-text)">ⓘ </span>
              {t.privacy}
            </p>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-(--color-border) pt-5 sm:flex-row">

            <button
              type="button"
              onClick={onBack}
              disabled={isSubmitting}
              className="min-h-14 flex-1 rounded-xl border border-(--color-border) px-5 py-3 font-semibold text-(--color-text) transition hover:bg-(--color-bg) disabled:opacity-50"
            >
              {t.back}
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-14 flex-1 rounded-xl bg-(--color-accent) px-5 py-3 font-bold text-white shadow-sm transition hover:opacity-90 focus:outline-none focus:ring-4 focus:ring-(--color-accent)/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? t.submitting : t.submit}
            </button>

          </div>

        </form>
      </div>
    </section>
  )
}