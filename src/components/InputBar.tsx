import { useEffect, useRef, useState } from 'react'
import type { AttachmentItem } from '../types/chat'

interface InputBarProps {
  value: string
  onChange: (value: string) => void
  onSend: () => void
  onAttach: (files: FileList | null) => void
  onVoiceToggle: () => void
  isRecording: boolean
  isSpeechSupported: boolean
  attachments: AttachmentItem[]
  onRemoveAttachment: (id: string) => void
  statusMessage?: string
}

export function InputBar({
  value,
  onChange,
  onSend,
  onAttach,
  onVoiceToggle,
  isRecording,
  isSpeechSupported,
  attachments,
  onRemoveAttachment,
  statusMessage,
}: InputBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [rows, setRows] = useState(1)

  useEffect(() => {
    const count = value.split('\n').length
    setRows(Math.min(4, Math.max(1, count)))
  }, [value])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (value.trim()) {
        onSend()
      }
    }
  }

  const handleFilePick = (event: React.ChangeEvent<HTMLInputElement>) => {
    onAttach(event.target.files)
    event.target.value = ''
  }

  return (
    <div className="rounded-[24px] border border-[var(--color-border)] bg-white/90 p-3 shadow-sm">
      {attachments.length > 0 ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {attachments.map((attachment) => (
            <div key={attachment.id} className="relative">
              <img src={attachment.previewUrl} alt={attachment.name} className="h-16 w-16 rounded-xl object-cover" />
              <button
                type="button"
                aria-label={`Remove ${attachment.name}`}
                className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-text)] text-[10px] text-white"
                onClick={() => onRemoveAttachment(attachment.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex items-end gap-2">
        <button
          type="button"
          aria-label={isRecording ? 'Stop recording' : 'Start voice input'}
          title={isRecording ? 'Stop recording' : 'Start voice input'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] text-[var(--color-accent)] transition ${isRecording ? 'animate-pulse bg-[color:rgba(77,122,128,0.12)]' : 'bg-white hover:bg-[color:rgba(77,122,128,0.08)]'}`}
          onClick={onVoiceToggle}
        >
          {isRecording ? '●' : '🎤'}
        </button>

        <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] bg-white text-[var(--color-accent)] transition hover:bg-[color:rgba(77,122,128,0.08)]">
          <input type="file" multiple accept="image/*" className="sr-only" onChange={handleFilePick} />
          <span aria-hidden="true">📷</span>
        </label>

        <div className="flex-1 rounded-[18px] border border-[var(--color-border)] bg-[var(--color-surface)]/70 px-3 py-2 focus-within:border-[var(--color-accent)] focus-within:ring-2 focus-within:ring-[color:rgba(77,122,128,0.15)]">
          <textarea
            ref={textareaRef}
            rows={rows}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe how you are feeling today..."
            className="max-h-24 w-full resize-none bg-transparent text-sm text-[var(--color-text)] outline-none placeholder:text-[var(--color-muted)]"
            aria-label="Type your message"
          />
        </div>

        <button
          type="button"
          aria-label="Send message"
          disabled={!value.trim() && attachments.length === 0}
          className="flex h-11 min-w-[92px] items-center justify-center rounded-full bg-[var(--color-accent)] px-4 text-sm font-medium text-white transition hover:bg-[var(--color-accent-strong)] disabled:cursor-not-allowed disabled:bg-[color:rgba(77,122,128,0.4)]"
          onClick={onSend}
        >
          Send
        </button>
      </div>

      {statusMessage ? <p className="mt-2 text-sm text-[var(--color-muted)]">{statusMessage}</p> : null}
      {!isSpeechSupported ? (
        <p className="mt-2 text-sm text-[var(--color-muted)]">Voice input is not supported in this browser.</p>
      ) : null}
    </div>
  )
}
