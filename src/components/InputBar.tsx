import { useEffect, useRef, useState } from 'react'
import type { AttachmentItem } from '../types/chat'

interface InputBarProps {
  value: string; onChange: (value: string) => void; onSend: () => void
  onAttach: (files: FileList | null) => void; onVoiceToggle: () => void
  isRecording: boolean; isSpeechSupported: boolean
  attachments: AttachmentItem[]; onRemoveAttachment: (id: string) => void; statusMessage?: string
}

export function InputBar({ value, onChange, onSend, onAttach, onVoiceToggle, isRecording, isSpeechSupported, attachments, onRemoveAttachment, statusMessage }: InputBarProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  const [rows, setRows] = useState(1)
  useEffect(() => { setRows(Math.min(4, Math.max(1, value.split('\n').length))) }, [value])

  return (
    <div className="rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] p-3">
      {attachments.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2.5 border-b border-[var(--color-border)] pb-3">
          {attachments.map((a) => (
            <div key={a.id} className="relative">
              <img src={a.previewUrl} alt={a.name} className="h-16 w-16 rounded-[6px] border border-[var(--color-border)] object-cover" />
              <button type="button" aria-label={`Remove ${a.name}`} onClick={() => onRemoveAttachment(a.id)} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-panel)] text-xs font-semibold hover:bg-[var(--color-err-bg)] hover:text-[var(--color-err)]">×</button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2">
        <button type="button" aria-label={isRecording ? 'Stop recording' : 'Start voice input'} title={isRecording ? 'Stop recording' : 'Voice input'} onClick={onVoiceToggle} disabled={!isSpeechSupported} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border transition-colors ${isRecording ? 'border-[var(--color-err)] bg-[var(--color-err-bg)] text-[var(--color-err)]' : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]'} disabled:cursor-not-allowed disabled:opacity-40`}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" /></svg>
        </button>
        <label title="Attach an image" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]">
          <input type="file" multiple accept="image/*" className="sr-only" onChange={(e) => { onAttach(e.target.files); e.target.value = '' }} />
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 18.5a2 2 0 0 1-3-3l8-8" /></svg>
        </label>
        <textarea ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (value.trim() || attachments.length > 0) onSend() } }} placeholder="Describe how you are feeling today..." aria-label="Type your message" className="max-h-24 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none" />
        <button type="button" aria-label="Send message" disabled={!value.trim() && attachments.length === 0} onClick={onSend} className="inline-flex h-9 shrink-0 items-center rounded-[7px] bg-[var(--color-accent)] px-4 text-[13px] font-semibold text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-strong)] disabled:cursor-not-allowed disabled:opacity-40">Send</button>
      </div>
      {(statusMessage || !isSpeechSupported) && <p role="status" className="mt-2 text-xs text-[var(--color-muted)]">{statusMessage || 'Voice input is not supported in this browser.'}</p>}
    </div>
  )
}