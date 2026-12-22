import { useMemo, useState } from 'react'
import { sendToLLM } from '../api/chat'
import type { AttachmentItem, ChatMessage } from '../types/chat'
import { useLanguage } from '../i18n/LanguageContext'

const createId = () =>
  `${Date.now()}-${Math.random().toString(16).slice(2)}`

export function useChat() {
  const { language } = useLanguage()

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: createId(),
      role: 'assistant',
      content: 'Hello. I can help summarize symptoms, answer care questions, and organize your next steps.',
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      attachments: [],
    },
  ])

  const [inputText, setInputText] = useState('')
  const [attachments, setAttachments] = useState<AttachmentItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const sendMessage = async () => {
    const trimmed = inputText.trim()

    if (!trimmed && attachments.length === 0) return

    const userMessage: ChatMessage = {
      id: createId(),
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      attachments: attachments.map((attachment) => ({ ...attachment })),
    }

    setMessages((previous) => [...previous, userMessage])
    setInputText('')
    setAttachments([])
    setErrorMessage('')
    setIsLoading(true)

    try {
      const reply = await sendToLLM(
        [...messages, userMessage],
        language
      )

      setMessages((previous) => [
        ...previous,
        {
          id: createId(),
          role: 'assistant',
          content: reply,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          attachments: [],
        },
      ])
    } catch (error) {
      setErrorMessage(
        'The care assistant is temporarily unavailable. Please try again in a moment.'
      )
      console.error(error)
    } finally {
      setIsLoading(false)
    }
  }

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
    [attachments, errorMessage, inputText, isLoading, messages, language],
  )
}