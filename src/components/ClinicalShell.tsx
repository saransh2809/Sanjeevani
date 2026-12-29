import { useEffect, useRef, useState } from 'react'
import { InputBar } from './InputBar'
import { MessageList } from './MessageList'
import { KioskHome } from './KioskHome'
import { NewPatient } from './NewPatient'
import { PatientQR } from './PatientQR'
import { QRScanner } from './QRScanner'
import { AlertIcon, ArrowLeftIcon, CheckIcon, QrIcon, SearchIcon, StopIcon, VolumeIcon } from './Icons'
import { useChat } from '../hooks/useChat'
import { useLanguage } from '../i18n/LanguageContext'

type SpeechRecognitionLike = {
  lang: string; continuous: boolean; interimResults: boolean
  onstart: (() => void) | null; onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: (() => void) | null; onend: (() => void) | null
  start: () => void; stop: () => void
}

interface PatientRecord {
  patient_id: string; name: string; age: number; gender: 'male' | 'female' | 'other'; mobile: string; village: string; dob?: string | null
  aadhaar_last4?: string | null; aadhaar_number?: string | null; abha_id?: string | null; abha_address?: string | null
  ayushman_id?: string | null; emr_identifier?: string | null
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
}

export function ClinicalShell({ initialScreen = 'home', onScreenChange }: { initialScreen?: 'home' | 'new' | 'existing' | 'chat'; onScreenChange?: (s: 'home' | 'new' | 'existing' | 'chat') => void }) {
  const [activeScreen, setActiveScreenState] = useState<'home' | 'new' | 'existing' | 'chat'>(initialScreen)
  const setActiveScreen = (s: 'home' | 'new' | 'existing' | 'chat') => {
    setActiveScreenState(s)
    onScreenChange?.(s)
  }
  const [lookupMode, setLookupMode] = useState<'aadhaar' | 'mobile'>('aadhaar')
  const [patientQuery, setPatientQuery] = useState('')
  const [lookupMessage, setLookupMessage] = useState('')
  const [patientRecord, setPatientRecord] = useState<PatientRecord | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [showQrScanner, setShowQrScanner] = useState(false)

  const { messages, inputText, setInputText, attachments, setAttachments, isLoading, errorMessage, sendMessage } = useChat()
  const { language, t } = useLanguage()
  const hi = language === 'hi'

  const [isRecording, setIsRecording] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(true)
  const [voiceStatus, setVoiceStatus] = useState('')
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) setSpeechSupported(false)
    return () => { recognitionRef.current?.stop(); window.speechSynthesis?.cancel() }
  }, [])

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) {
      setVoiceStatus(hi ? 'आपके ब्राउज़र में आवाज़ की सुविधा उपलब्ध नहीं है।' : 'Voice guidance is not available in this browser.')
      return
    }
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = hi ? 'hi-IN' : 'en-IN'; u.rate = 0.92
    u.onstart = () => { setIsSpeaking(true); setVoiceStatus(hi ? 'निर्देश सुनाए जा रहे हैं…' : 'Speaking instructions…') }
    u.onend = () => { setIsSpeaking(false); setVoiceStatus('') }
    u.onerror = () => { setIsSpeaking(false); setVoiceStatus(hi ? 'आवाज़ चलाने में समस्या हुई।' : 'Unable to play voice guidance.') }
    window.speechSynthesis.speak(u)
  }

  const stopSpeaking = () => { window.speechSynthesis?.cancel(); setIsSpeaking(false); setVoiceStatus('') }

  const handleVoiceToggle = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { setVoiceStatus(t.voiceUnsupported); setSpeechSupported(false); return }
    if (isRecording) { recognitionRef.current?.stop(); setIsRecording(false); setVoiceStatus(t.recordingStopped); return }
    const rec = new SR()
    recognitionRef.current = rec
    rec.lang = hi ? 'hi-IN' : 'en-US'; rec.continuous = false; rec.interimResults = false
    rec.onstart = () => { setIsRecording(true); setVoiceStatus(t.listening) }
    rec.onresult = (e: SpeechRecognitionEvent) => {
      setInputText(Array.from(e.results).map((r) => r[0].transcript).join(' '))
      setVoiceStatus(t.speechCaptured)
    }
    rec.onerror = () => { setIsRecording(false); setVoiceStatus(t.microphoneError) }
    rec.onend = () => setIsRecording(false)
    rec.start()
  }

  const handleAttach = (files: FileList | null) => {
    if (!files) return
    const next = Array.from(files).map((file) => ({ id: `${Date.now()}-${file.name}`, name: file.name, previewUrl: URL.createObjectURL(file), file }))
    setAttachments((prev) => [...prev, ...next])
  }

  const handleRemoveAttachment = (id: string) => setAttachments((prev) => prev.filter((item) => item.id !== id))

  const quickActions = [
    { label: t.medicationReminder, prompt: hi ? 'मुझे दवा लेने की याद दिलाने में मदद करें।' : 'Help me set up a medication reminder plan.' },
    { label: t.symptomCheck, prompt: hi ? 'मेरे लक्षणों को दर्ज करने में मेरी मदद करें।' : 'Help me organize my symptoms before seeing a doctor.' },
    { label: t.carePlan, prompt: hi ? 'मैं अपनी अगली स्वास्थ्य जाँच की तैयारी कैसे करूँ?' : 'How should I prepare for my clinic visit today?' },
  ]

  const clearPatientLookup = () => { setPatientQuery(''); setLookupMessage(''); setPatientRecord(null) }

  const handlePatientLookup = async () => {
    const byAadhaar = lookupMode === 'aadhaar'
    if (byAadhaar ? !/^\d{12}$/.test(patientQuery) : !/^[6-9]\d{9}$/.test(patientQuery)) {
      setLookupMessage(
        byAadhaar
          ? (hi ? 'कृपया 12 अंकों का वैध आधार नंबर दर्ज करें।' : 'Please enter a valid 12-digit Aadhaar number.')
          : (hi ? 'कृपया 6–9 से शुरू होने वाला 10 अंकों का वैध मोबाइल नंबर दर्ज करें।' : 'Please enter a valid 10-digit mobile number starting with 6–9.'),
      )
      setPatientRecord(null)
      return
    }
    setIsSearching(true); setLookupMessage(''); setPatientRecord(null)
    try {
      const url = byAadhaar
        ? `/api/patients/lookup-aadhaar?aadhaar_number=${encodeURIComponent(patientQuery)}`
        : `/api/patients/lookup?mobile=${encodeURIComponent(patientQuery)}`
      const response = await fetch(url)
      if (response.status === 404) {
        setLookupMessage(
          byAadhaar
            ? (hi ? 'इस आधार नंबर से कोई पंजीकरण नहीं मिला।' : 'No patient registration was found for this Aadhaar number.')
            : (hi ? 'इस मोबाइल नंबर से कोई पंजीकरण नहीं मिला।' : 'No patient registration was found for this mobile number.'),
        )
        return
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      setPatientRecord((await response.json()) as PatientRecord)
    } catch {
      setLookupMessage(hi ? 'डेटाबेस से संपर्क नहीं हो पाया। कृपया दोबारा प्रयास करें।' : 'Unable to connect to the patient database. Please try again.')
    } finally {
      setIsSearching(false)
    }
  }

  if (activeScreen === 'home') {
    return (
      <KioskHome
        onSelect={(action) => {
          stopSpeaking()
          if (action === 'new') setActiveScreen('new')
          else if (action === 'existing') { clearPatientLookup(); setActiveScreen('existing') }
          else setActiveScreen('chat')
        }}
        onSpeak={() => speakText(hi ? 'किओस्क्सकनेक्ट में आपका स्वागत है। नया मरीज पंजीकरण, मौजूदा मरीज रिकॉर्ड खोजने या स्वास्थ्य सहायक से बात करने के लिए दाईं ओर से विकल्प चुनें।' : 'Welcome to KiosksConnect. Choose one of the three services on the right to register as a new patient, look up an existing record, or open the healthcare assistant.')}
        onStopSpeak={stopSpeaking}
        isSpeaking={isSpeaking}
      />
    )
  }

  if (activeScreen === 'new') {
    return (
      <NewPatient
        onBack={() => setActiveScreen('home')}
        onSubmit={() => setActiveScreen('home')}
        onFoundExisting={(found) => {
          setPatientRecord(found as unknown as PatientRecord)
          setLookupMessage('')
          setPatientQuery('')
          setActiveScreen('existing')
        }}
      />
    )
  }

  if (activeScreen === 'existing') {
    const genderLabel = patientRecord?.gender === 'male' ? (hi ? 'पुरुष' : 'Male') : patientRecord?.gender === 'female' ? (hi ? 'महिला' : 'Female') : (hi ? 'अन्य' : 'Other')
    return (
      <div className="mx-auto w-full max-w-2xl space-y-5 py-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => { stopSpeaking(); setActiveScreen('home') }} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)]">
            <ArrowLeftIcon size={14} /><span>{hi ? 'वापस जाएं' : 'Back to Services'}</span>
          </button>
          <button type="button" onClick={() => (isSpeaking ? stopSpeaking() : speakText(hi ? 'अपना रिकॉर्ड खोजने के लिए 10 अंकों का पंजीकृत मोबाइल नंबर दर्ज करें और खोजें दबाएं।' : 'Enter the 10-digit mobile number used during registration and press Search Record.'))} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] px-3.5 text-[13px] font-medium text-[var(--color-accent)]">
            {isSpeaking ? <StopIcon size={14} /> : <VolumeIcon size={14} />}
            <span>{isSpeaking ? (hi ? 'बंद करें' : 'Stop Voice') : (hi ? 'निर्देश सुनें' : 'Hear Instructions')}</span>
          </button>
        </div>

        <div className="overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-5">
            <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-muted)]">{hi ? 'मरीज खोज' : 'Patient Lookup'}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[var(--color-text)]">{hi ? 'अपना स्वास्थ्य रिकॉर्ड खोजें' : 'Find Your Health Record'}</h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              {lookupMode === 'aadhaar'
                ? (hi ? 'पंजीकरण के समय दर्ज किया गया 12 अंकों का आधार नंबर लिखें — यह सबसे विश्वसनीय तरीका है, भले ही आपका मोबाइल नंबर बदल गया हो।' : "Enter the 12-digit Aadhaar number used during registration — this works even if your mobile number has changed.")
                : (hi ? 'पंजीकरण के समय दर्ज किया गया 10 अंकों का मोबाइल नंबर लिखें।' : 'Enter the 10-digit mobile number used during registration.')}
            </p>
          </div>
          <div className="space-y-5 p-6">
            <div className="inline-flex rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-0.5 text-xs font-medium">
              {(['aadhaar', 'mobile'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => { setLookupMode(mode); setPatientQuery(''); setLookupMessage(''); setPatientRecord(null) }}
                  className={`rounded-[6px] px-3.5 py-1.5 transition-colors ${lookupMode === mode ? 'bg-[var(--color-accent)] text-[var(--color-accent-fg)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)]'}`}
                >
                  {mode === 'aadhaar' ? (hi ? 'आधार नंबर' : 'Aadhaar Number') : (hi ? 'मोबाइल नंबर' : 'Mobile Number')}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="existing-patient-query" className="mb-1.5 block text-[13px] font-medium text-[var(--color-text)]">
                {lookupMode === 'aadhaar' ? (hi ? 'पंजीकृत आधार नंबर' : 'Registered Aadhaar Number') : (hi ? 'पंजीकृत मोबाइल नंबर' : 'Registered Mobile Number')}
              </label>
              <div className="flex gap-2.5">
                <div className="relative flex-1">
                  <SearchIcon size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                  <input
                    id="existing-patient-query"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={lookupMode === 'aadhaar' ? 12 : 10}
                    value={patientQuery}
                    onChange={(e) => { setPatientQuery(e.target.value.replace(/\D/g, '').slice(0, lookupMode === 'aadhaar' ? 12 : 10)); setLookupMessage(''); setPatientRecord(null) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handlePatientLookup() } }}
                    placeholder={lookupMode === 'aadhaar' ? (hi ? '12 अंकों का आधार नंबर' : 'Enter 12-digit Aadhaar number') : (hi ? '10 अंकों का मोबाइल नंबर' : 'Enter 10-digit mobile number')}
                    className="font-mono-num h-11 w-full rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] pl-9 pr-3.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
                  />
                </div>
                <button type="button" onClick={() => void handlePatientLookup()} disabled={isSearching} className="inline-flex h-11 items-center rounded-[7px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-60">
                  {isSearching ? (hi ? 'खोज रहे हैं…' : 'Searching…') : (hi ? 'खोजें' : 'Search Record')}
                </button>
                <button type="button" onClick={() => { setLookupMessage(''); setShowQrScanner((s) => !s) }} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-4 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]">
                  <QrIcon size={15} />
                  <span className="hidden sm:inline">{showQrScanner ? (hi ? 'बंद करें' : 'Close') : (hi ? 'QR / बारकोड' : 'Scan QR / Barcode')}</span>
                </button>
              </div>
              {showQrScanner && (
                <div className="mt-4">
                  <QRScanner
                    onPatientFound={(found) => {
                      const rec = found as unknown as PatientRecord
                      setPatientRecord(rec)
                      setPatientQuery(rec.mobile || '')
                      setLookupMessage('')
                      setShowQrScanner(false)
                    }}
                    onClose={() => setShowQrScanner(false)}
                  />
                </div>
              )}
              <p className="font-mono-num mt-1.5 text-[11px] text-[var(--color-muted)]">{patientQuery.length}/{lookupMode === 'aadhaar' ? 12 : 10} {hi ? 'अंक' : 'digits'}{voiceStatus ? ` · ${voiceStatus}` : ''}</p>
            </div>
            {lookupMessage && (
              <div role="alert" className="flex items-start gap-2.5 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-4 py-3 text-sm text-[var(--color-err)]">
                <AlertIcon size={16} className="mt-0.5 shrink-0" /><span>{lookupMessage}</span>
              </div>
            )}
            {patientRecord && (
              <div className="overflow-hidden rounded-[10px] border border-[var(--color-border)] bg-[var(--color-panel)]">
                <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-ok-bg)] px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--color-ok-border)] bg-[var(--color-panel)] text-[var(--color-ok)]"><CheckIcon size={14} /></span>
                    <div><p className="text-sm font-semibold text-[var(--color-text)]">{hi ? 'मरीज रिकॉर्ड मिला' : 'Patient Record Found'}</p><p className="font-mono-num text-[11px] text-[var(--color-muted)]">{patientRecord.patient_id}</p></div>
                  </div>
                  <button type="button" onClick={clearPatientLookup} className="rounded-[6px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)]">{hi ? 'साफ़ करें' : 'Clear'}</button>
                </div>
                <div className="grid grid-cols-2 divide-x divide-y divide-[var(--color-border)] sm:grid-cols-4 sm:divide-y-0">
                  <div className="px-4 py-3.5"><p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">{hi ? 'नाम' : 'Name'}</p><p className="mt-1 text-sm font-semibold">{patientRecord.name}</p></div>
                  <div className="px-4 py-3.5"><p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">{hi ? 'उम्र / लिंग' : 'Age / Gender'}</p><p className="mt-1 text-sm font-medium">{patientRecord.age} · {genderLabel}</p></div>
                  <div className="px-4 py-3.5"><p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">{hi ? 'मोबाइल' : 'Mobile'}</p><p className="font-mono-num mt-1 text-[13px] font-medium">{patientRecord.mobile}</p></div>
                  <div className="px-4 py-3.5"><p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--color-muted)]">{hi ? 'गाँव / शहर' : 'Village'}</p><p className="mt-1 text-sm font-medium">{patientRecord.village}</p></div>
                </div>
                <div className="border-t border-[var(--color-border)] p-5"><PatientQR patientId={patientRecord.patient_id} name={patientRecord.name} age={patientRecord.age} gender={patientRecord.gender} mobile={patientRecord.mobile} village={patientRecord.village} abhaId={patientRecord.abha_id ?? undefined} aadhaarLast4={patientRecord.aadhaar_last4 ?? undefined} /></div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setActiveScreen('home')} className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-surface)]">
          <ArrowLeftIcon size={14} /><span>{hi ? 'वापस जाएं' : 'Back to Services'}</span>
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-panel)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-ok)]" />{t.secureChat}
        </span>
      </div>
      <div className="flex flex-1 flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
        <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4">
          <p className="font-mono-num text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--color-muted)]">{hi ? 'स्वास्थ्य सहायक' : 'Healthcare Assistant'}</p>
          <h1 className="mt-0.5 text-lg font-semibold text-[var(--color-text)]">{t.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            {quickActions.map((a) => (
              <button key={a.label} type="button" disabled={isLoading} onClick={() => void sendMessage(a.prompt)} className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50">
                {a.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
          <MessageList messages={messages} isLoading={isLoading} />
          {errorMessage && (
            <div role="alert" className="flex items-center gap-2 rounded-[8px] border border-[var(--color-err-border)] bg-[var(--color-err-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-err)]">
              <AlertIcon size={14} className="shrink-0" /><span>{errorMessage}</span>
            </div>
          )}
          <InputBar value={inputText} onChange={setInputText} onSend={() => void sendMessage()} onAttach={handleAttach} onVoiceToggle={handleVoiceToggle} isRecording={isRecording} isSpeechSupported={speechSupported} attachments={attachments} onRemoveAttachment={handleRemoveAttachment} statusMessage={voiceStatus} />
          <p className="text-center text-xs text-[var(--color-muted)]">{t.medicalDisclaimer}</p>
        </div>
      </div>
    </div>
  )
}