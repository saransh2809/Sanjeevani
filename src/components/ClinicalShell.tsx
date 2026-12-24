import { useEffect, useRef, useState } from 'react'

import { InputBar } from './InputBar'
import { MessageList } from './MessageList'
import { KioskHome } from './KioskHome'
import { NewPatient } from './NewPatient'

import { useChat } from '../hooks/useChat'
import { useLanguage } from '../i18n/LanguageContext'

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

interface PatientRecord {
  patient_id: string
  name: string
  age: number
  gender: 'male' | 'female' | 'other'
  mobile: string
  village: string
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
}

export function ClinicalShell() {
  const [activeScreen, setActiveScreen] = useState<
    'home' | 'new' | 'existing' | 'help' | 'chat'
  >('home')

  const [patientQuery, setPatientQuery] = useState('')
  const [lookupMessage, setLookupMessage] = useState('')
  const [patientRecord, setPatientRecord] =
    useState<PatientRecord | null>(null)
  const [isSearching, setIsSearching] = useState(false)

  const {
    messages,
    inputText,
    setInputText,
    attachments,
    setAttachments,
    isLoading,
    errorMessage,
    sendMessage,
  } = useChat()

  const { language, setLanguage, t } = useLanguage()

  const [isRecording, setIsRecording] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(true)
  const [voiceStatus, setVoiceStatus] = useState('')

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition

    if (!SpeechRecognition) {
      setSpeechSupported(false)
    }

    return () => {
      recognitionRef.current?.stop()
      window.speechSynthesis?.cancel()
    }
  }, [])

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setVoiceStatus(
        language === 'hi'
          ? 'आपके ब्राउज़र में आवाज़ की सुविधा उपलब्ध नहीं है।'
          : 'Voice guidance is not available in this browser.'
      )
      return
    }

    window.speechSynthesis.cancel()

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language === 'hi' ? 'hi-IN' : 'en-IN'
    utterance.rate = 0.9
    utterance.pitch = 1

    utterance.onstart = () => {
      setVoiceStatus(
        language === 'hi' ? 'निर्देश सुनाए जा रहे हैं...' : 'Speaking instructions...'
      )
    }

    utterance.onend = () => {
      setVoiceStatus(
        language === 'hi' ? 'निर्देश पूरे हुए।' : 'Instructions completed.'
      )
    }

    utterance.onerror = () => {
      setVoiceStatus(
        language === 'hi' ? 'आवाज़ चलाने में समस्या हुई।' : 'Unable to play voice guidance.'
      )
    }

    window.speechSynthesis.speak(utterance)
  }

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel()
    setVoiceStatus(
      language === 'hi' ? 'आवाज़ बंद कर दी गई।' : 'Voice guidance stopped.'
    )
  }

  const handleLookupGuidance = () => {
    const instructions =
      language === 'hi'
        ? 'अपना स्वास्थ्य रिकॉर्ड खोजने के लिए पंजीकरण के समय इस्तेमाल किया गया दस अंकों का मोबाइल नंबर दर्ज करें। फिर रिकॉर्ड खोजें बटन दबाएं। यदि आपको सहायता चाहिए तो स्वास्थ्य केंद्र के कर्मचारी से संपर्क करें।'
        : 'To find your health record, enter the ten digit mobile number you used during registration. Then press the Search Patient Record button. If you need assistance, please contact the healthcare centre staff.'

    speakText(instructions)
  }

  const handleVoiceToggle = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition

    if (!SpeechRecognition) {
      setVoiceStatus(t.voiceUnsupported)
      setSpeechSupported(false)
      return
    }

    if (isRecording) {
      recognitionRef.current?.stop()
      setIsRecording(false)
      setVoiceStatus(t.recordingStopped)
      return
    }

    const recognition = new SpeechRecognition()
    recognitionRef.current = recognition

    recognition.lang = language === 'hi' ? 'hi-IN' : 'en-US'
    recognition.continuous = false
    recognition.interimResults = false

    recognition.onstart = () => {
      setIsRecording(true)
      setVoiceStatus(t.listening)
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(' ')

      setInputText(transcript)
      setVoiceStatus(t.speechCaptured)
    }

    recognition.onerror = () => {
      setIsRecording(false)
      setVoiceStatus(t.microphoneError)
    }

    recognition.onend = () => {
      setIsRecording(false)
    }

    recognition.start()
  }

  const handleAttach = (files: FileList | null) => {
    if (!files) return

    const nextAttachments = Array.from(files).map((file) => ({
      id: `${Date.now()}-${file.name}`,
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      file,
    }))

    setAttachments((previous) => [
      ...previous,
      ...nextAttachments,
    ])
  }

  const handleRemoveAttachment = (id: string) => {
    setAttachments((previous) =>
      previous.filter((item) => item.id !== id)
    )
  }

  const quickActions = [
    t.medicationReminder,
    t.symptomCheck,
    t.carePlan,
  ]

  const content = {
    en: {
      existingTitle: 'Find Your Health Record',
      existingSubtitle:
        'Enter the mobile number used during registration.',
      mobileLabel: 'Registered Mobile Number',
      placeholder: 'Enter 10-digit mobile number',
      search: 'Search Patient Record',
      searching: 'Searching records...',
      back: 'Back to Home',
      invalid: 'Please enter a valid 10-digit mobile number.',
      notFound: 'No patient registration was found for this number.',
      serverError:
        'Unable to connect to the patient database. Please try again.',
      patientFound: 'Patient Record Found',
      patientId: 'Patient ID',
      name: 'Full Name',
      age: 'Age',
      gender: 'Gender',
      mobile: 'Mobile Number',
      village: 'Village / Town',
      helpTitle: 'How can we help?',
      helpSubtitle: 'Choose the chat option to get assistance.',
      openChat: 'Open Healthcare Assistant',
      male: 'Male',
      female: 'Female',
      other: 'Other',
      privacy:
        'Your patient information is displayed only to help you identify your record.',
      searchHint:
        'Make sure you enter the same mobile number used during registration.',
      clear: 'Clear Search',
      resultNote: 'Registration details retrieved from the patient database.',
      voiceGuide: 'Listen to Instructions',
      stopVoice: 'Stop Voice',
      resultCount: '10 digits required',
    },
    hi: {
      existingTitle: 'अपना स्वास्थ्य रिकॉर्ड खोजें',
      existingSubtitle:
        'पंजीकरण के समय इस्तेमाल किया गया मोबाइल नंबर दर्ज करें।',
      mobileLabel: 'पंजीकृत मोबाइल नंबर',
      placeholder: '10 अंकों का मोबाइल नंबर दर्ज करें',
      search: 'मरीज का रिकॉर्ड खोजें',
      searching: 'रिकॉर्ड खोजा जा रहा है...',
      back: 'मुख्य पेज पर वापस जाएँ',
      invalid: 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।',
      notFound: 'इस नंबर से कोई मरीज पंजीकरण नहीं मिला।',
      serverError:
        'डेटाबेस से संपर्क नहीं हो पाया। कृपया दोबारा प्रयास करें।',
      patientFound: 'मरीज का रिकॉर्ड मिल गया',
      patientId: 'मरीज आईडी',
      name: 'पूरा नाम',
      age: 'उम्र',
      gender: 'लिंग',
      mobile: 'मोबाइल नंबर',
      village: 'गाँव / शहर',
      helpTitle: 'हम आपकी कैसे सहायता कर सकते हैं?',
      helpSubtitle: 'सहायता पाने के लिए चैट विकल्प चुनें।',
      openChat: 'स्वास्थ्य सहायक खोलें',
      male: 'पुरुष',
      female: 'महिला',
      other: 'अन्य',
      privacy:
        'आपकी जानकारी केवल आपका रिकॉर्ड पहचानने में सहायता के लिए दिखाई जाती है।',
      searchHint:
        'वही मोबाइल नंबर दर्ज करें जिसका इस्तेमाल पंजीकरण के समय किया था।',
      clear: 'खोज साफ करें',
      resultNote: 'मरीज डेटाबेस से पंजीकरण की जानकारी प्राप्त हुई है।',
      voiceGuide: 'निर्देश सुनें',
      stopVoice: 'आवाज़ बंद करें',
      resultCount: '10 अंक आवश्यक हैं',
    },
  }

  const pageText = content[language === 'hi' ? 'hi' : 'en']

  const handlePatientLookup = async () => {
    if (!/^[6-9]\d{9}$/.test(patientQuery)) {
      setLookupMessage(pageText.invalid)
      setPatientRecord(null)
      return
    }

    setIsSearching(true)
    setLookupMessage('')
    setPatientRecord(null)

    try {
      const response = await fetch(
        `/api/patients/lookup?mobile=${encodeURIComponent(patientQuery)}`
      )

      if (response.status === 404) {
        setLookupMessage(pageText.notFound)
        return
      }

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`)
      }

      const data: PatientRecord = await response.json()

      setPatientRecord(data)
    } catch (error) {
      console.error('Patient lookup error:', error)
      setLookupMessage(pageText.serverError)
    } finally {
      setIsSearching(false)
    }
  }

  const clearPatientLookup = () => {
    setPatientQuery('')
    setLookupMessage('')
    setPatientRecord(null)
  }

  return (
    <main className="min-h-screen bg-(--color-bg) px-3 py-4 text-(--color-text) sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-5xl items-center justify-center">
        <section className="flex w-full max-w-190 flex-col overflow-hidden rounded-4xl border border-(--color-border) bg-(--color-panel) shadow-(--shadow-soft)">

          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-(--color-border) bg-(--color-panel) px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-(--color-accent)/10 text-lg font-semibold text-(--color-accent)">
                ✚
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-[0.32em] text-(--color-muted)">
                  {t.brand}
                </p>
                <h1 className="text-lg font-semibold text-(--color-text)">
                  {t.title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={language}
                onChange={(event) => {
                  stopSpeaking()
                  setLanguage(event.target.value as 'en' | 'hi')
                }}
                aria-label="Select language"
                className="rounded-full border border-(--color-border) bg-(--color-panel) px-3 py-2 text-sm text-(--color-text) outline-none focus:ring-2 focus:ring-(--color-accent)"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>

              <div className="rounded-full border border-(--color-border) px-3 py-1 text-sm text-(--color-muted)">
                {t.secureChat}
              </div>
            </div>
          </header>

          {activeScreen === 'home' && (
            <div className="p-4 sm:p-6">
              <KioskHome
                onSelect={(action) => {
                  stopSpeaking()

                  if (action === 'new') {
                    setActiveScreen('new')
                  } else if (action === 'existing') {
                    clearPatientLookup()
                    setActiveScreen('existing')
                  } else {
                    setActiveScreen('help')
                  }
                }}
              />
            </div>
          )}

          {activeScreen === 'new' && (
            <div className="p-4 sm:p-6">
              <NewPatient
                onBack={() => setActiveScreen('home')}
                onSubmit={() => {
                  setActiveScreen('home')
                }}
              />
            </div>
          )}

          {activeScreen === 'existing' && (
            <div className="space-y-7 p-5 sm:p-8">

              <div className="text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-(--color-accent)/10 text-3xl text-(--color-accent)">
                  ⌕
                </div>

                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {pageText.existingTitle}
                </h2>

                <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-(--color-muted) sm:text-base">
                  {pageText.existingSubtitle}
                </p>

                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleLookupGuidance}
                    className="min-h-12 rounded-xl bg-(--color-accent)/10 px-5 py-3 text-sm font-bold text-(--color-accent) transition hover:bg-(--color-accent)/20 focus:outline-none focus:ring-2 focus:ring-(--color-accent)"
                  >
                    🔊 {pageText.voiceGuide}
                  </button>

                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="min-h-12 rounded-xl border border-(--color-border) px-5 py-3 text-sm font-semibold text-(--color-text) transition hover:bg-(--color-bg)"
                  >
                    {pageText.stopVoice}
                  </button>
                </div>

                {voiceStatus && (
                  <p
                    className="mt-3 text-xs text-(--color-muted)"
                    role="status"
                    aria-live="polite"
                  >
                    {voiceStatus}
                  </p>
                )}
              </div>

              <div className="mx-auto w-full max-w-lg rounded-3xl border border-(--color-border) bg-(--color-bg) p-5 sm:p-7">

                <label
                  htmlFor="existing-patient-mobile"
                  className="mb-3 block text-sm font-bold"
                >
                  {pageText.mobileLabel}
                </label>

                <input
                  id="existing-patient-mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  value={patientQuery}
                  onChange={(event) => {
                    setPatientQuery(
                      event.target.value.replace(/\D/g, '').slice(0, 10)
                    )
                    setLookupMessage('')
                    setPatientRecord(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void handlePatientLookup()
                    }
                  }}
                  placeholder={pageText.placeholder}
                  aria-describedby="patient-lookup-hint"
                  className="min-h-14 w-full rounded-xl border border-(--color-border) bg-(--color-panel) px-4 py-4 text-lg tracking-wider text-(--color-text) outline-none transition focus:border-(--color-accent) focus:ring-4 focus:ring-(--color-accent)/10"
                />

                <div className="mt-2 flex justify-between text-xs text-(--color-muted)">
                  <span>{pageText.resultCount}</span>
                  <span>{patientQuery.length}/10</span>
                </div>

                <p
                  id="patient-lookup-hint"
                  className="mt-3 text-xs leading-5 text-(--color-muted)"
                >
                  {pageText.searchHint}
                </p>

                <button
                  type="button"
                  onClick={() => void handlePatientLookup()}
                  disabled={isSearching}
                  className="mt-5 flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-(--color-accent) px-5 py-3 font-bold text-white shadow-sm transition hover:opacity-90 focus:outline-none focus:ring-4 focus:ring-(--color-accent)/20 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSearching && (
                    <span
                      className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
                      aria-hidden="true"
                    />
                  )}
                  {isSearching ? pageText.searching : pageText.search}
                </button>

                {lookupMessage && (
                  <div
                    role="alert"
                    className="mt-5 rounded-xl border border-(--color-border) bg-(--color-panel) p-4 text-sm leading-6 text-(--color-text)"
                  >
                    <span className="mr-2 font-bold">!</span>
                    {lookupMessage}
                  </div>
                )}

                {patientRecord && (
                  <div
                    aria-live="polite"
                    className="mt-6 overflow-hidden rounded-2xl border border-(--color-border) bg-(--color-panel)"
                  >
                    <div className="bg-(--color-bg) p-5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-(--color-accent)/10 text-xl font-bold text-(--color-accent)">
                          ✓
                        </div>

                        <div>
                          <h3 className="font-bold text-(--color-text)">
                            {pageText.patientFound}
                          </h3>
                          <p className="mt-1 text-xs text-(--color-accent)">
                            {pageText.resultNote}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4 p-5">
                      <div className="rounded-xl border border-(--color-border) bg-(--color-bg) p-4">
                        <p className="text-xs font-semibold text-(--color-muted)">
                          {pageText.patientId}
                        </p>
                        <p className="mt-2 break-all text-sm font-bold text-(--color-text)">
                          {patientRecord.patient_id}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-(--color-muted)">
                            {pageText.name}
                          </p>
                          <p className="mt-1 break-words text-sm font-semibold">
                            {patientRecord.name}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-(--color-muted)">
                            {pageText.age}
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {patientRecord.age}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-(--color-muted)">
                            {pageText.gender}
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {patientRecord.gender === 'male'
                              ? pageText.male
                              : patientRecord.gender === 'female'
                                ? pageText.female
                                : pageText.other}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-(--color-muted)">
                            {pageText.mobile}
                          </p>
                          <p className="mt-1 break-words text-sm font-semibold">
                            {patientRecord.mobile}
                          </p>
                        </div>

                        <div className="col-span-2">
                          <p className="text-xs text-(--color-muted)">
                            {pageText.village}
                          </p>
                          <p className="mt-1 text-sm font-semibold">
                            {patientRecord.village}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {patientRecord && (
                  <button
                    type="button"
                    onClick={clearPatientLookup}
                    className="mt-4 w-full rounded-xl border border-(--color-border) px-4 py-3 text-sm font-semibold text-(--color-text) transition hover:bg-(--color-bg)"
                  >
                    {pageText.clear}
                  </button>
                )}
              </div>

              <div className="mx-auto max-w-lg rounded-xl border border-(--color-border) px-4 py-3">
                <p className="text-xs leading-5 text-(--color-muted)">
                  <span className="font-bold text-(--color-accent)">ⓘ </span>
                  {pageText.privacy}
                </p>
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking()
                    setActiveScreen('home')
                  }}
                  className="min-h-12 rounded-xl border border-(--color-border) bg-(--color-panel) px-6 py-3 font-semibold text-(--color-text) transition hover:bg-(--color-bg)"
                >
                  ← {pageText.back}
                </button>
              </div>
            </div>
          )}

          {activeScreen === 'help' && (
            <div className="space-y-5 p-5 text-center sm:p-8">
              <h2 className="text-2xl font-semibold">
                {pageText.helpTitle}
              </h2>

              <p className="text-(--color-muted)">
                {pageText.helpSubtitle}
              </p>

              <button
                type="button"
                onClick={() => setActiveScreen('chat')}
                className="rounded-xl bg-(--color-accent) px-6 py-3 font-semibold text-white"
              >
                {pageText.openChat}
              </button>

              <div>
                <button
                  type="button"
                  onClick={() => setActiveScreen('home')}
                  className="rounded-xl border border-(--color-border) bg-(--color-panel) px-5 py-3 font-medium"
                >
                  {pageText.back}
                </button>
              </div>
            </div>
          )}

          {activeScreen === 'chat' && (
            <div className="flex-1 space-y-4 bg-(--color-bg) p-3 sm:p-5">
              <button
                type="button"
                onClick={() => setActiveScreen('home')}
                className="rounded-xl border border-(--color-border) bg-(--color-panel) px-4 py-2 text-sm font-medium"
              >
                {language === 'hi'
                  ? '← मुख्य पेज पर वापस जाएँ'
                  : '← Back to Home'}
              </button>

              <div className="flex flex-wrap gap-2">
                {quickActions.map((action) => (
                  <span
                    key={action}
                    className="rounded-full border border-(--color-border) bg-(--color-panel) px-3 py-1 text-sm text-(--color-muted)"
                  >
                    {action}
                  </span>
                ))}
              </div>

              <MessageList
                messages={messages}
                isLoading={isLoading}
              />

              {errorMessage && (
                <p className="rounded-2xl border border-(--color-border) bg-(--color-panel) px-3 py-2 text-sm text-(--color-muted)">
                  {errorMessage}
                </p>
              )}

              <InputBar
                value={inputText}
                onChange={setInputText}
                onSend={() => {
                  void sendMessage()
                }}
                onAttach={handleAttach}
                onVoiceToggle={handleVoiceToggle}
                isRecording={isRecording}
                isSpeechSupported={speechSupported}
                attachments={attachments}
                onRemoveAttachment={handleRemoveAttachment}
                statusMessage={voiceStatus}
              />

              <p className="text-center text-xs leading-5 text-(--color-muted)">
                {t.medicalDisclaimer}
              </p>
            </div>
          )}

        </section>
      </div>
    </main>
  )
}