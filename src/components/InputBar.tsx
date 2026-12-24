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

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()

      if (value.trim() || attachments.length > 0) {
        onSend()
      }
    }
  }

  const handleFilePick = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    onAttach(event.target.files)
    event.target.value = ''
  }

  return (
    <div className="rounded-[24px] border border-[var(--color-border)] bg-[var(--color-panel)] p-3 shadow-sm transition-colors sm:p-4">

      {attachments.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            Attached images
          </p>

          <div className="flex flex-wrap gap-3">
            {attachments.map((attachment) => (
              <div
                key={attachment.id}
                className="group relative"
              >
                <img
                  src={attachment.previewUrl}
                  alt={attachment.name}
                  className="h-20 w-20 rounded-xl border border-[var(--color-border)] object-cover"
                />

                <button
                  type="button"
                  aria-label={`Remove ${attachment.name}`}
                  title="Remove attachment"
                  onClick={() => onRemoveAttachment(attachment.id)}
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-panel)] text-sm font-bold text-[var(--color-text)] shadow-sm transition hover:bg-red-100 hover:text-red-700"
                >
                  ×
                </button>

                <p className="mt-1 max-w-20 truncate text-[10px] text-[var(--color-muted)]">
                  {attachment.name}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-end gap-2 sm:gap-3">

        {/* Voice input */}
        <button
          type="button"
          aria-label={isRecording ? 'Stop recording' : 'Start voice input'}
          title={isRecording ? 'Stop recording' : 'Voice input'}
          onClick={onVoiceToggle}
          disabled={!isSpeechSupported}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-all
            ${
              isRecording
                ? 'animate-pulse border-red-400 bg-red-100 text-red-700'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] hover:border-[var(--color-accent)]'
            }
            disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <rect x="9" y="3" width="6" height="12" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" />
          </svg>
        </button>

        {/* Image attachment */}
        <label
          title="Attach an image"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] transition hover:border-[var(--color-accent)]"
        >
          <input
            type="file"
            multiple
            accept="image/*"
            className="sr-only"
            onChange={handleFilePick}
          />

          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 18.5a2 2 0 0 1-3-3l8-8" />
          </svg>
        </label>

        {/* Message field */}
        <div className="min-w-0 flex-1 rounded-[18px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 transition focus-within:border-[var(--color-accent)] focus-within:ring-2 focus-within:ring-[var(--color-accent)]/20">

          <textarea
            ref={textareaRef}
            rows={rows}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe how you are feeling today..."
            className="max-h-24 w-full resize-none bg-transparent text-sm leading-6 text-[var(--color-text)] outline-none placeholder:text-[var(--color-muted)]"
            aria-label="Type your message"
          />

        </div>

        {/* Send button */}
        <button
          type="button"
          aria-label="Send message"
          disabled={!value.trim() && attachments.length === 0}
          onClick={onSend}
          className="flex h-11 min-w-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--color-accent)] px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-accent-strong)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-w-[92px] sm:px-4"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="m22 2-7 20-4-9-9-4 20-7Z" />
            <path d="M22 2 11 13" />
          </svg>

          <span className="hidden sm:inline">Send</span>
        </button>
      </div>

      {statusMessage && (
        <p
          role="status"
          className="mt-3 text-xs text-[var(--color-muted)]"
        >
          {statusMessage}
        </p>
      )}

      {!isSpeechSupported && (
        <p className="mt-2 text-xs text-[var(--color-muted)]">
          Voice input is not supported in this browser.
        </p>
      )}

      <p className="mt-2 text-right text-[10px] text-[var(--color-muted)]">
        Press Enter to send · Shift + Enter for a new line
      </p>
    </div>
  )
}