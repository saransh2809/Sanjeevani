import { useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'

type KioskAction = 'new' | 'existing' | 'help'

interface KioskHomeProps {
  onSelect: (action: KioskAction) => void
}

export function KioskHome({ onSelect }: KioskHomeProps) {
  const { language, setLanguage } = useLanguage()

  const [languageSelected, setLanguageSelected] = useState(
    () => sessionStorage.getItem('kiosksconnect-language-choice') === 'true'
  )

  const isHindi = language === 'hi'

  const speak = (text: string, lang: 'hi' | 'en' = language) => {
    if (!('speechSynthesis' in window)) return

    window.speechSynthesis.cancel()

    const message = new SpeechSynthesisUtterance(text)
    message.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    message.rate = 0.85
    message.pitch = 1

    window.speechSynthesis.speak(message)
  }

  const chooseLanguage = (lang: 'hi' | 'en') => {
    setLanguage(lang)
    sessionStorage.setItem('kiosksconnect-language-choice', 'true')
    setLanguageSelected(true)
  }

  if (!languageSelected) {
    return (
      <div className="flex min-h-[65vh] flex-col items-center justify-center px-4 py-10 text-center">
        <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-50 text-6xl">
          🏥
        </div>

        <h2 className="text-3xl font-extrabold text-slate-800">
          Welcome!
        </h2>

        <h3 className="mt-3 text-xl font-bold text-slate-700">
          Please select your language
        </h3>

        <p className="mt-2 text-slate-500">
          कृपया अपनी भाषा चुनें
        </p>

        <div className="mt-8 grid w-full max-w-lg grid-cols-1 gap-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => chooseLanguage('hi')}
            className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-emerald-200 bg-emerald-50 p-6 transition hover:bg-emerald-100 focus:ring-4 focus:ring-emerald-200"
          >
            <span className="text-4xl">🇮🇳</span>
            <span className="text-3xl font-extrabold text-emerald-900">
              हिंदी
            </span>
            <span className="text-sm text-emerald-800">
              यहाँ दबाएँ
            </span>
          </button>

          <button
            type="button"
            onClick={() => chooseLanguage('en')}
            className="flex min-h-36 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-blue-200 bg-blue-50 p-6 transition hover:bg-blue-100 focus:ring-4 focus:ring-blue-200"
          >
            <span className="text-4xl">🌐</span>
            <span className="text-3xl font-extrabold text-blue-900">
              English
            </span>
            <span className="text-sm text-blue-800">
              Tap here
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            speak(
              'Please select your preferred language. Hindi ke liye Hindi chunein. For English, select English.',
              'en'
            )
          }
          className="mt-8 flex min-h-12 items-center gap-3 rounded-full bg-slate-100 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-200"
        >
          🔊 Listen to Instructions
        </button>
      </div>
    )
  }

  const actions = [
    {
      id: 'new' as const,
      icon: '👤',
      title: isHindi ? 'नया पंजीकरण' : 'New Registration',
      description: isHindi ? 'पहली बार आए हैं' : 'First time visiting?',
      voice: isHindi ? 'नया पंजीकरण चुनें' : 'Choose new registration',
      style: 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100',
    },
    {
      id: 'existing' as const,
      icon: '📋',
      title: isHindi ? 'पुराना रिकॉर्ड' : 'Existing Record',
      description: isHindi ? 'पहले पंजीकरण कराया है' : 'Already registered?',
      voice: isHindi ? 'पुराना रिकॉर्ड देखने के लिए यहाँ दबाएँ' : 'Choose existing record',
      style: 'border-blue-200 bg-blue-50 hover:bg-blue-100',
    },
    {
      id: 'help' as const,
      icon: '🎤',
      title: isHindi ? 'सहायता लें' : 'Get Assistance',
      description: isHindi ? 'अपनी समस्या बताएं' : 'Speak to get help',
      voice: isHindi ? 'सहायता पाने के लिए यहाँ दबाएँ' : 'Choose get assistance',
      style: 'border-amber-200 bg-amber-50 hover:bg-amber-100',
    },
  ]

  return (
    <div className="w-full space-y-6">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setLanguageSelected(false)
            sessionStorage.removeItem('kiosksconnect-language-choice')
          }}
          className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
        >
          {isHindi ? '🌐 भाषा बदलें' : '🌐 Change Language'}
        </button>
      </div>

      <section className="rounded-3xl bg-gradient-to-br from-emerald-50 to-teal-50 px-5 py-9 text-center sm:px-10">
        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-white text-5xl shadow-sm">
          🏥
        </div>

        <h2 className="text-3xl font-extrabold text-slate-800">
          {isHindi ? 'स्वास्थ्य केंद्र में आपका स्वागत है' : 'Welcome to KiosksConnect'}
        </h2>

        <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-slate-600">
          {isHindi
            ? 'हम आपकी स्वास्थ्य सेवाओं तक पहुँचने में सहायता करेंगे।'
            : 'We are here to help you access healthcare services.'}
        </p>

        <button
          type="button"
          onClick={() =>
            speak(
              isHindi
                ? 'नमस्ते! कृपया नीचे दिए गए विकल्पों में से चुनें।'
                : 'Welcome! Please choose one of the options below.'
            )
          }
          className="mt-6 inline-flex min-h-14 items-center gap-3 rounded-full bg-emerald-700 px-7 py-3 font-bold text-white hover:bg-emerald-800"
        >
          🔊 {isHindi ? 'निर्देश सुनें' : 'Listen to Instructions'}
        </button>
      </section>

      <section>
        <h3 className="mb-5 text-center text-xl font-bold text-slate-800">
          {isHindi ? 'आप क्या करना चाहते हैं?' : 'What would you like to do?'}
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {actions.map((action) => (
            <div
              key={action.id}
              className={`flex min-h-36 items-center gap-4 rounded-3xl border-2 p-5 shadow-sm ${action.style}`}
            >
              <button
                type="button"
                onClick={() => onSelect(action.id)}
                className="flex flex-1 items-center gap-4 text-left"
              >
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-4xl shadow-sm">
                  {action.icon}
                </span>

                <span>
                  <span className="block text-xl font-extrabold text-slate-800">
                    {action.title}
                  </span>
                  <span className="mt-2 block text-sm text-slate-600">
                    {action.description}
                  </span>
                  <span className="mt-2 block text-sm font-bold text-emerald-800">
                    {isHindi ? 'यहाँ दबाएँ →' : 'Tap here →'}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => speak(action.voice)}
                aria-label={isHindi ? 'निर्देश सुनें' : 'Hear instructions'}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-2xl shadow-sm"
              >
                🔊
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}