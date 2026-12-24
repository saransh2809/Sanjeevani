import { useState, type FormEvent } from 'react'
import { useLanguage } from '../i18n/LanguageContext'

interface NewPatientProps {
  onBack: () => void
  onSubmit: (patient: {
    name: string
    age: number
    gender: string
    mobile: string
    village: string
  }) => void
}

interface PatientData {
  name: string
  age: string
  gender: string
  mobile: string
  village: string
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') {
    return fallback
  }

  const response = data as Record<string, unknown>
  const detail = response.detail ?? response.message ?? response.error

  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === 'string') return item

        if (item && typeof item === 'object') {
          const error = item as Record<string, unknown>
          return typeof error.msg === 'string' ? error.msg : null
        }

        return null
      })
      .filter((item): item is string => item !== null)

    if (messages.length > 0) {
      return messages.join('. ')
    }
  }

  if (detail && typeof detail === 'object') {
    const error = detail as Record<string, unknown>

    if (typeof error.message === 'string') {
      return error.message
    }

    if (typeof error.msg === 'string') {
      return error.msg
    }
  }

  return fallback
}

export function NewPatient({ onBack, onSubmit }: NewPatientProps) {
  const { language } = useLanguage()
  const isHindi = language === 'hi'

  const [form, setForm] = useState<PatientData>({
    name: '',
    age: '',
    gender: '',
    mobile: '',
    village: '',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [patientId, setPatientId] = useState('')

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return

    window.speechSynthesis.cancel()

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = isHindi ? 'hi-IN' : 'en-IN'
    utterance.rate = 0.85

    window.speechSynthesis.speak(utterance)
  }

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  const updateField = (field: keyof PatientData, value: string) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))

    setError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    if (
      !form.name.trim() ||
      !form.age ||
      !form.gender ||
      !form.mobile ||
      !form.village.trim()
    ) {
      setError(
        isHindi
          ? 'कृपया सभी जानकारी भरें।'
          : 'Please fill in all required fields.'
      )
      return
    }

    const age = Number(form.age)

    if (!Number.isInteger(age) || age < 0 || age > 120) {
      setError(
        isHindi
          ? 'कृपया सही उम्र दर्ज करें।'
          : 'Please enter a valid age.'
      )
      return
    }

    if (!/^[0-9]{10}$/.test(form.mobile)) {
      setError(
        isHindi
          ? 'कृपया 10 अंकों का मोबाइल नंबर दर्ज करें।'
          : 'Please enter a valid 10-digit mobile number.'
      )
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/patients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: form.name.trim(),
          age,
          gender: form.gender,
          mobile: form.mobile,
          village: form.village.trim(),
        }),
      })

      const data: unknown = await response.json().catch(() => null)

      if (response.status === 409) {
        setError(
          isHindi
            ? 'इस मोबाइल नंबर से पहले ही पंजीकरण हो चुका है।'
            : 'This mobile number is already registered.'
        )
        return
      }

      if (!response.ok) {
        const fallback = isHindi
          ? 'पंजीकरण नहीं हो पाया। दोबारा प्रयास करें।'
          : 'Registration failed. Please try again.'

        throw new Error(getErrorMessage(data, fallback))
      }

      const responseData =
        data && typeof data === 'object'
          ? (data as Record<string, unknown>)
          : {}

      setPatientId(
        String(
          responseData.patient_id ??
          responseData.id ??
          'Registered'
        )
      )

      setSuccess(true)

      speak(
        isHindi
          ? 'आपका पंजीकरण सफलतापूर्वक हो गया है। धन्यवाद।'
          : 'Your registration was successful. Thank you.'
      )
    } catch (err: unknown) {
      const fallback = isHindi
        ? 'पंजीकरण पूरा नहीं हो पाया। कृपया दोबारा प्रयास करें।'
        : 'Unable to complete registration. Please try again.'

      setError(
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : fallback
      )
    } finally {
      setLoading(false)
    }
  }

  const hearInstructions = () => {
    speak(
      isHindi
        ? 'नया मरीज पंजीकरण फॉर्म। कृपया अपना पूरा नाम, उम्र, मोबाइल नंबर और गाँव या शहर का नाम दर्ज करें। इसके बाद अपना लिंग चुनें और पंजीकरण करें बटन दबाएँ। सभी जानकारी भरना आवश्यक है।'
        : 'Welcome to patient registration. Please enter your full name, age, mobile number and village or city. Then select your gender and press the Register Patient button. All fields are required.'
    )
  }

  const fields = [
    {
      id: 'name',
      label: isHindi ? 'पूरा नाम' : 'Full Name',
      placeholder: isHindi ? 'अपना पूरा नाम लिखें' : 'Enter your full name',
      type: 'text',
      icon: '👤',
      fullWidth: true,
    },
    {
      id: 'age',
      label: isHindi ? 'उम्र' : 'Age',
      placeholder: isHindi ? 'उम्र दर्ज करें' : 'Enter age',
      type: 'number',
      icon: '🎂',
      fullWidth: false,
    },
    {
      id: 'mobile',
      label: isHindi ? 'मोबाइल नंबर' : 'Mobile Number',
      placeholder: isHindi ? '10 अंकों का नंबर' : '10-digit mobile number',
      type: 'tel',
      icon: '📱',
      fullWidth: false,
    },
    {
      id: 'village',
      label: isHindi ? 'गाँव / शहर' : 'Village / City',
      placeholder: isHindi ? 'अपने गाँव या शहर का नाम' : 'Enter village or city',
      type: 'text',
      icon: '📍',
      fullWidth: true,
    },
  ] as const

  const genderOptions = [
    {
      value: 'Male',
      label: isHindi ? 'पुरुष' : 'Male',
      icon: '👨',
    },
    {
      value: 'Female',
      label: isHindi ? 'महिला' : 'Female',
      icon: '👩',
    },
    {
      value: 'Other',
      label: isHindi ? 'अन्य' : 'Other',
      icon: '👤',
    },
  ]

  if (success) {
    return (
      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-3xl border border-(--color-border) bg-(--color-panel) p-7 text-center shadow-lg sm:p-10">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-4xl">
            ✓
          </div>

          <h2 className="mt-6 text-2xl font-extrabold text-(--color-text)">
            {isHindi ? 'पंजीकरण सफल!' : 'Registration Successful!'}
          </h2>

          <p className="mt-3 text-sm leading-6 text-(--color-muted)">
            {isHindi
              ? 'आपका पंजीकरण सफलतापूर्वक पूरा हो गया है।'
              : 'Your registration has been completed successfully.'}
          </p>

          <div className="mt-7 rounded-2xl border border-(--color-border) bg-(--color-bg) p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-(--color-muted)">
              {isHindi ? 'आपकी मरीज आईडी' : 'Your Patient ID'}
            </p>

            <p className="mt-2 break-all text-2xl font-extrabold text-(--color-accent)">
              {patientId}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              stopSpeaking()

              onSubmit({
                name: form.name.trim(),
                age: Number(form.age),
                gender: form.gender,
                mobile: form.mobile,
                village: form.village.trim(),
              })
            }}
            className="mt-7 min-h-14 w-full rounded-xl bg-(--color-accent) px-6 py-4 font-bold text-white transition hover:opacity-90 focus:outline-none focus:ring-4 focus:ring-(--color-accent)/20"
          >
            {isHindi ? 'मुख्य पृष्ठ पर जाएँ' : 'Back to Home'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">

      {/* Navigation and voice assistance */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopSpeaking()
            onBack()
          }}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-(--color-border) bg-(--color-panel) px-4 py-3 text-sm font-semibold text-(--color-text) transition hover:bg-(--color-bg)"
        >
          ← {isHindi ? 'वापस जाएँ' : 'Go Back'}
        </button>

        <button
          type="button"
          onClick={hearInstructions}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-(--color-accent)/20 bg-(--color-accent)/10 px-4 py-3 text-sm font-semibold text-(--color-accent) transition hover:bg-(--color-accent)/20 focus:outline-none focus:ring-2 focus:ring-(--color-accent)"
        >
          <span aria-hidden="true">🔊</span>
          {isHindi ? 'फॉर्म के निर्देश सुनें' : 'Hear Form Instructions'}
        </button>
      </div>

      {/* Registration card */}
      <div className="overflow-hidden rounded-3xl border border-(--color-border) bg-(--color-panel) shadow-lg">

        {/* Form heading */}
        <div className="border-b border-(--color-border) px-5 py-7 text-center sm:px-9 sm:py-9">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-(--color-accent)/10 text-3xl">
            📝
          </div>

          <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-(--color-accent)">
            KiosksConnect
          </p>

          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-(--color-text) sm:text-3xl">
            {isHindi ? 'नया मरीज पंजीकरण' : 'New Patient Registration'}
          </h2>

          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-(--color-muted)">
            {isHindi
              ? 'स्वास्थ्य सेवाओं का लाभ लेने के लिए नीचे अपनी जानकारी भरें।'
              : "Let's get you registered. Please provide your details below to get started."}
          </p>

          <div className="mt-5 flex items-center justify-center gap-2 text-xs text-(--color-muted)">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {isHindi ? 'सभी जानकारी आवश्यक है' : 'All fields are required'}
          </div>
        </div>

        {/* Form fields */}
        <form onSubmit={handleSubmit} className="space-y-7 p-5 sm:p-9">

          <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2">
            {fields.map((field) => (
              <div
                key={field.id}
                className={field.fullWidth ? 'sm:col-span-2' : ''}
              >
                <label
                  htmlFor={field.id}
                  className="mb-2 flex items-center gap-2 text-sm font-bold text-(--color-text)"
                >
                  <span aria-hidden="true">{field.icon}</span>
                  {field.label}
                  <span className="text-red-500">*</span>
                </label>

                <input
                  id={field.id}
                  name={field.id}
                  type={field.type}
                  value={form[field.id]}
                  onChange={(event) => {
                    const value =
                      field.id === 'mobile'
                        ? event.target.value.replace(/\D/g, '').slice(0, 10)
                        : event.target.value

                    updateField(field.id, value)
                  }}
                  placeholder={field.placeholder}
                  required
                  min={field.id === 'age' ? 0 : undefined}
                  max={field.id === 'age' ? 120 : undefined}
                  maxLength={field.id === 'mobile' ? 10 : undefined}
                  inputMode={
                    field.id === 'age' || field.id === 'mobile'
                      ? 'numeric'
                      : undefined
                  }
                  autoComplete={
                    field.id === 'name'
                      ? 'name'
                      : field.id === 'mobile'
                        ? 'tel'
                        : 'off'
                  }
                  className="min-h-14 w-full rounded-xl border border-(--color-border) bg-(--color-bg) px-4 py-3 text-base text-(--color-text) outline-none transition placeholder:text-(--color-muted) focus:border-(--color-accent) focus:ring-4 focus:ring-(--color-accent)/10"
                />

                {field.id === 'mobile' && (
                  <p className="mt-2 text-xs text-(--color-muted)">
                    {isHindi
                      ? `${form.mobile.length}/10 अंक`
                      : `${form.mobile.length}/10 digits`}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Gender selection */}
          <fieldset>
            <legend className="mb-3 text-sm font-bold text-(--color-text)">
              {isHindi ? 'लिंग चुनें' : 'Select Gender'}
              <span className="ml-1 text-red-500">*</span>
            </legend>

            <div className="grid grid-cols-3 gap-3">
              {genderOptions.map((option) => {
                const selected = form.gender === option.value

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => updateField('gender', option.value)}
                    className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 px-2 py-4 transition focus:outline-none focus:ring-2 focus:ring-(--color-accent) ${
                      selected
                        ? 'border-(--color-accent) bg-(--color-accent)/10 text-(--color-accent)'
                        : 'border-(--color-border) bg-(--color-bg) text-(--color-text) hover:border-(--color-accent)/50'
                    }`}
                  >
                    <span className="text-2xl" aria-hidden="true">
                      {option.icon}
                    </span>

                    <span className="text-sm font-bold">
                      {option.label}
                    </span>

                    {selected && (
                      <span className="text-xs font-semibold">
                        ✓ {isHindi ? 'चयनित' : 'Selected'}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Error message */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-800"
            >
              <span className="text-lg" aria-hidden="true">
                ⚠️
              </span>
              <p>{error}</p>
            </div>
          )}

          {/* Submit */}
          <div className="border-t border-(--color-border) pt-6">
            <button
              type="submit"
              disabled={loading}
              className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-(--color-accent) px-6 py-4 text-base font-bold text-white shadow-md transition hover:opacity-90 focus:outline-none focus:ring-4 focus:ring-(--color-accent)/20 disabled:cursor-not-allowed disabled:opacity-60 sm:text-lg"
            >
              {loading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  {isHindi ? 'पंजीकरण हो रहा है...' : 'Registering...'}
                </>
              ) : (
                <>
                  <span aria-hidden="true">✓</span>
                  {isHindi ? 'पंजीकरण करें' : 'Register Patient'}
                  <span aria-hidden="true">→</span>
                </>
              )}
            </button>

            <p className="mt-4 text-center text-xs leading-5 text-(--color-muted)">
              {isHindi
                ? 'कृपया पंजीकरण से पहले अपनी जानकारी जाँच लें।'
                : 'Please review your information before submitting.'}
            </p>
          </div>
        </form>
      </div>

      {/* Privacy reassurance */}
      <div className="flex items-start gap-3 rounded-2xl border border-(--color-border) bg-(--color-panel) px-4 py-4">
        <span className="text-xl" aria-hidden="true">
          🔒
        </span>

        <p className="text-xs leading-5 text-(--color-muted)">
          {isHindi
            ? 'आपकी जानकारी का उपयोग मरीज पंजीकरण और स्वास्थ्य रिकॉर्ड प्रबंधन के लिए किया जाता है।'
            : 'Your information is collected for patient registration and healthcare record management.'}
        </p>
      </div>
    </div>
  )
}