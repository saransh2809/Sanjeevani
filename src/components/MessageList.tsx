import { useEffect, useRef } from 'react'
import type { ChatMessage } from '../types/chat'

interface MessageListProps {
  messages: ChatMessage[]
  isLoading: boolean
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  return (
    <div
      className="flex-1 space-y-3 overflow-y-auto rounded-[24px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:p-4"
      style={{ maxHeight: '420px' }}
      aria-live="polite"
      aria-label="Conversation messages"
    >
      {messages.map((message) => {
        const isUser = message.role === 'user'

        return (
          <div
            key={message.id}
            className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-[22px] px-4 py-3 shadow-sm ${
                isUser
                  ? 'bg-[var(--color-accent)] text-white'
                  : 'border border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text)]'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.18em] opacity-75">
                <span className="font-semibold">
                  {isUser ? 'You' : 'Care team'}
                </span>
                <span className="whitespace-nowrap">
                  {message.timestamp}
                </span>
              </div>

              {message.content ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-6">
                  {message.content}
                </p>
              ) : null}

              {message.attachments && message.attachments.length > 0 ? (
                <div
                  className={`mt-3 flex flex-wrap gap-2 ${
                    message.content ? 'pt-1' : ''
                  }`}
                >
                  {message.attachments.map((attachment) => (
                    <img
                      key={attachment.id}
                      src={attachment.previewUrl}
                      alt={attachment.name}
                      className="h-20 w-20 rounded-xl border border-[var(--color-border)] object-cover"
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        )
      })}

      {isLoading ? (
        <div className="flex justify-start">
          <div className="rounded-[22px] border border-[var(--color-border)] bg-[var(--color-panel)] px-4 py-3 text-sm text-[var(--color-muted)] shadow-sm">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--color-accent)]" />
              <span>Care team is typing…</span>
            </div>
          </div>
        </div>
      ) : null}

      <div ref={messagesEndRef} />
    </div>
  )
}