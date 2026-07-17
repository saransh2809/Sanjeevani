import { useEffect, useState } from 'react'
import { InputBar } from './InputBar'
import { MessageList } from './MessageList'
import { useChat } from '../hooks/useChat'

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

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
}

const quickActions = ['Medication reminder', 'Symptom check', 'Care plan']

export function ClinicalShell() {
  const { messages, inputText, setInputText, attachments, setAttachments, isLoading, errorMessage, sendMessage } = useChat()
  const [isRecording, setIsRecording] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(true)
  const [voiceStatus, setVoiceStatus] = useState('')

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setSpeechSupported(false)
    }
  }, [])

  const handleVoiceToggle = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceStatus('Voice input is not supported in this browser.')
      setSpeechSupported(false)
      return
    }

    if (isRecording) {
      setIsRecording(false)
      setVoiceStatus('Recording stopped.')
      return
    }

    const recognition = new SpeechRecognition()
    recognition.lang = 'en-US'
    recognition.continuous = false
    recognition.interimResults = false

    recognition.onstart = () => {
      setIsRecording(true)
      setVoiceStatus('Listening…')
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(' ')
      setInputText(transcript)
      setVoiceStatus('Speech captured.')
    }

    recognition.onerror = () => {
      setIsRecording(false)
      setVoiceStatus('Microphone access was denied or unavailable.')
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

    setAttachments((previous) => [...previous, ...nextAttachments])
  }

  const handleRemoveAttachment = (id: string) => {
    setAttachments((previous) => previous.filter((item) => item.id !== id))
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)] px-3 py-4 text-[var(--color-text)] sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-5xl items-center justify-center">
        <section className="flex w-full max-w-[760px] flex-col overflow-hidden rounded-[32px] border border-[var(--color-border)] bg-[var(--color-panel)] shadow-[var(--shadow-soft)]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[color:rgba(255,255,255,0.78)] px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent)]/10 text-lg font-semibold text-[var(--color-accent)]">
                <svg viewBox="0 0 64 64" className="h-7 w-7" aria-hidden="true">
                  <path d="M20 18c0-7 5-12 12-12s12 5 12 12c0 4-2 7-5 9v7c0 3-3 5-7 5s-7-2-7-5v-7c-3-2-5-5-5-9Z" fill="none" stroke="currentColor" strokeWidth="2.6" />
                  <path d="M24 28c0 8 4 12 8 12s8-4 8-12" fill="none" stroke="currentColor" strokeWidth="2.6" />
                  <path d="M28 36c4 3 8 3 12 0" fill="none" stroke="currentColor" strokeWidth="2.6" />
                </svg>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.32em] text-[var(--color-muted)]">Sanjeevani Care</p>
                <h1 className="text-lg font-semibold text-[var(--color-text)]">Clinical Support Hub</h1>
              </div>
            </div>
            <div className="rounded-full border border-[var(--color-border)] px-3 py-1 text-sm text-[var(--color-muted)]">
              Secure chat
            </div>
          </header>

          <div className="flex-1 space-y-4 bg-[linear-gradient(180deg,rgba(244,248,249,0.82),rgba(255,255,255,0.95))] p-3 sm:p-5">
            <div className="flex flex-wrap gap-2">
              {quickActions.map((action) => (
                <span key={action} className="rounded-full border border-[var(--color-border)] bg-white/80 px-3 py-1 text-sm text-[var(--color-muted)]">
                  {action}
                </span>
              ))}
            </div>

            <MessageList messages={messages} isLoading={isLoading} />

            {errorMessage ? <p className="rounded-2xl border border-[var(--color-border)] bg-white/80 px-3 py-2 text-sm text-[var(--color-muted)]">{errorMessage}</p> : null}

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

            <p className="text-center text-xs leading-5 text-[var(--color-muted)]">
              This is not a substitute for professional medical advice.
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}
