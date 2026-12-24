import { useCallback, useMemo, useState } from 'react'
import { sendToLLM } from '../api/chat'
import type { AttachmentItem, ChatMessage } from '../types/chat'
import { useLanguage } from '../i18n/LanguageContext'

const createId = () =>
  `${Date.now()}-${Math.random().toString(16).slice(2)}`

function formatTime() {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function useChat() {
  const { language } = useLanguage()

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: createId(),
      role: 'assistant',
      content:
        'Hello. I can help summarize symptoms, answer care questions, and organize your next steps.',
      timestamp: formatTime(),
      attachments: [],
    },
  ])

  const [inputText, setInputText] = useState('')
  const [attachments, setAttachments] = useState<AttachmentItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const sendMessage = useCallback(
    async (overrideText?: string) => {
      const trimmed = (overrideText ?? inputText).trim()
      const currentAttachments = overrideText ? [] : attachments

      if (!trimmed && currentAttachments.length === 0) return

      const userMessage: ChatMessage = {
        id: createId(),
        role: 'user',
        content: trimmed,
        timestamp: formatTime(),
        attachments: currentAttachments.map((attachment) => ({ ...attachment })),
      }

      const nextMessages = [...messages, userMessage]

      setMessages(nextMessages)
      if (!overrideText) {
        setInputText('')
        setAttachments([])
      }
      setErrorMessage('')
      setIsLoading(true)

      try {
        const reply = await sendToLLM(nextMessages, language)

        setMessages((previous) => [
          ...previous,
          {
            id: createId(),
            role: 'assistant',
            content: reply,
            timestamp: formatTime(),
            attachments: [],
          },
        ])
      } catch (error) {
        setErrorMessage(
          language === 'hi'
            ? 'स्वास्थ्य सहायक अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद प्रयास करें।'
            : 'The care assistant is temporarily unavailable. Please try again in a moment.',
        )
        console.error(error)
      } finally {
        setIsLoading(false)
      }
    },
    [attachments, inputText, language, messages],
  )

  return useMemo(
    () => ({
      messages,
      inputText,
      setInputText,
      attachments,
      setAttachments,
      isLoading,
      errorMessage,
      sendMessage,
    }),
    [attachments, errorMessage, inputText, isLoading, messages, sendMessage],
  )
}