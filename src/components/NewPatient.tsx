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

  const updateField = (field: keyof PatientData, value: string) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))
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
          : 'Please fill in all fields.'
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

      const data = await response.json().catch(() => ({}))

      if (response.status === 409) {
        setError(
          isHindi
            ? 'इस मोबाइल नंबर से पहले ही पंजीकरण हो चुका है।'
            : 'This mobile number is already registered.'
        )
        return
      }

      if (!response.ok) {
        throw new Error(
          data.detail ||
            (isHindi
              ? 'पंजीकरण नहीं हो पाया। दोबारा प्रयास करें।'
              : 'Registration failed. Please try again.')
        )
      }

      setPatientId(
        String(data.patient_id ?? data.id ?? 'Registered')
      )

      setSuccess(true)

      speak(
        isHindi
          ? 'आपका पंजीकरण सफलतापूर्वक हो गया है। धन्यवाद।'
          : 'Your registration was successful. Thank you.'
      )

      onSubmit({
        name: form.name.trim(),
        age,
        gender: form.gender,
        mobile: form.mobile,
        village: form.village.trim(),
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isHindi
            ? 'सर्वर से संपर्क नहीं हो पाया।'
            : 'Unable to connect to the server.'
      )
    } finally {
      setLoading(false)
    }
  }

  const fields = [
    {
      id: 'name',
      label: isHindi ? 'पूरा नाम' : 'Full Name',
      placeholder: isHindi ? 'अपना नाम लिखें' : 'Enter your full name',
      voice: isHindi ? 'कृपया अपना पूरा नाम बताएं।' : 'Please enter your full name.',
      type: 'text',
    },
    {
      id: 'age',
      label: isHindi ? 'उम्र' : 'Age',
      placeholder: isHindi ? 'अपनी उम्र लिखें' : 'Enter your age',
      voice: isHindi ? 'कृपया अपनी उम्र बताएं।' : 'Please enter your age.',
      type: 'number',
    },
    {
      id: 'mobile',
      label: isHindi ? 'मोबाइल नंबर' : 'Mobile Number',
      placeholder: isHindi ? '10 अंकों का नंबर' : '10-digit mobile number',
      voice: isHindi ? 'कृपया अपना दस अंकों का मोबाइल नंबर दर्ज करें।' : 'Please enter your ten-digit mobile number.',
      type: 'tel',
    },
    {
      id: 'village',
      label: isHindi ? 'गाँव / शहर' : 'Village / City',
      placeholder: isHindi ? 'अपने गाँव का नाम लिखें' : 'Enter your village or city',
      voice: isHindi ? 'कृपया अपने गाँव या शहर का नाम बताएं।' : 'Please enter your village or city.',
      type: 'text',
    },
  ] as const

  if (success) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <div className="text-6xl">✅</div>

        <h2 className="mt-5 text-2xl font-extrabold text-emerald-900">
          {isHindi ? 'पंजीकरण सफल!' : 'Registration Successful!'}
        </h2>

        <p className="mt-3 text-slate-700">
          {isHindi
            ? 'आपका पंजीकरण सफलतापूर्वक पूरा हो गया है।'
            : 'Your registration has been completed successfully.'}
        </p>

        <div className="mt-5 rounded-2xl bg-white p-4">
          <p className="text-sm text-slate-500">
            {isHindi ? 'आपकी मरीज आईडी' : 'Your Patient ID'}
          </p>
          <p className="mt-2 text-xl font-extrabold text-emerald-800">
            {patientId}
          </p>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-6 min-h-12 rounded-xl bg-emerald-700 px-8 py-3 font-bold text-white hover:bg-emerald-800"
        >
          {isHindi ? 'मुख्य पृष्ठ पर जाएँ' : 'Back to Home'}
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-700 hover:bg-slate-50"
        >
          ← {isHindi ? 'वापस जाएँ' : 'Go Back'}
        </button>

        <button
          type="button"
          onClick={() =>
            speak(
              isHindi
                ? 'कृपया पंजीकरण फॉर्म भरें। प्रत्येक जानकारी के पास दिए गए स्पीकर बटन को दबाकर निर्देश सुन सकते हैं।'
                : 'Please complete the registration form. Press the speaker button beside each field to hear instructions.'
            )
          }
          className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 font-semibold text-blue-800"
        >
          🔊 {isHindi ? 'निर्देश सुनें' : 'Hear Instructions'}
        </button>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">

        <div className="mb-7 text-center">
          <div className="text-5xl">📝</div>

          <h2 className="mt-4 text-2xl font-extrabold text-slate-800">
            {isHindi ? 'नया मरीज पंजीकरण' : 'New Patient Registration'}
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {isHindi
              ? 'कृपया नीचे दी गई जानकारी भरें।'
              : 'Please provide the following information.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          {fields.map((field) => (
            <div key={field.id}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label
                  htmlFor={field.id}
                  className="text-base font-bold text-slate-700"
                >
                  {field.label} *
                </label>

                <button
                  type="button"
                  onClick={() => speak(field.voice)}
                  aria-label={`Hear ${field.label} instructions`}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-xl hover:bg-blue-100"
                >
                  🔊
                </button>
              </div>

              <input
                id={field.id}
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
                className="min-h-14 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"
              />
            </div>
          ))}

          <div>
            <label
              htmlFor="gender"
              className="mb-2 block text-base font-bold text-slate-700"
            >
              {isHindi ? 'लिंग' : 'Gender'} *
            </label>

            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  value: 'Male',
                  label: isHindi ? 'पुरुष' : 'Male',
                },
                {
                  value: 'Female',
                  label: isHindi ? 'महिला' : 'Female',
                },
                {
                  value: 'Other',
                  label: isHindi ? 'अन्य' : 'Other',
                },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateField('gender', option.value)}
                  className={`min-h-14 rounded-xl border-2 px-3 py-3 font-semibold transition ${
                    form.gender === option.value
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                speak(
                  isHindi
                    ? 'कृपया अपना लिंग चुनें।'
                    : 'Please select your gender.'
                )
              }
              className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800"
            >
              🔊 {isHindi ? 'निर्देश सुनें' : 'Hear Instructions'}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
            >
              ⚠️ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-emerald-700 px-6 py-4 text-lg font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? isHindi
                ? 'पंजीकरण हो रहा है...'
                : 'Registering...'
              : isHindi
                ? 'पंजीकरण करें'
                : 'Register Patient'}
          </button>

        </form>
      </div>
    </div>
  )
}