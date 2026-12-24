import { useEffect, useRef } from 'react'
import type { ChatMessage } from '../types/chat'

export function MessageList({ messages, isLoading }: { messages: ChatMessage[]; isLoading: boolean }) {
  const endRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, isLoading])

  return (
    <div className="flex-1 space-y-3 overflow-y-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-4" style={{ maxHeight: '420px', minHeight: '260px' }} aria-live="polite" aria-label="Conversation messages">
      {messages.map((m) => {
        const isUser = m.role === 'user'
        return (
          <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[82%] rounded-[10px] px-4 py-3 ${isUser ? 'bg-[var(--color-accent)] text-[var(--color-accent-fg)]' : 'border border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text)]'}`}>
              <div className="mb-1.5 flex items-center justify-between gap-4 text-[10.5px] font-medium uppercase tracking-[0.08em] opacity-75">
                <span>{isUser ? 'You' : 'Assistant'}</span>
                <span className="font-mono-num whitespace-nowrap">{m.timestamp}</span>
              </div>
              {m.content ? <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{m.content}</p> : null}
              {m.attachments?.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {m.attachments.map((a) => <img key={a.id} src={a.previewUrl} alt={a.name} className="h-20 w-20 rounded-[7px] border border-[var(--color-border)] object-cover" />)}
                </div>
              )}
            </div>
          </div>
        )
      })}
      {isLoading && (
        <div className="flex justify-start">
          <div className="rounded-[10px] border border-[var(--color-border)] bg-[var(--color-panel)] px-4 py-2.5 text-xs text-[var(--color-muted)]">
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-accent)]" />Preparing response…</span>
          </div>
        </div>
      )}
      <div ref={endRef} />
    </div>
  )
}