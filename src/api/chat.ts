import type { ChatMessage } from '../types/chat'
import type { Language } from '../i18n/translations'

interface ChatResponse {
  reply: string
}

export async function sendToLLM(
  messages: ChatMessage[],
  language: Language
): Promise<string> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: messages.map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
          timestamp: message.timestamp,
          attachments: message.attachments.map((attachment) => ({
            id: attachment.id,
            name: attachment.name,
            previewUrl: attachment.previewUrl,
          })),
        })),
        language,
      }),
    })

    if (!response.ok) {
      throw new Error(`Backend error: ${response.status}`)
    }

    const data: ChatResponse = await response.json()

    return data.reply || (
      language === 'hi'
        ? 'मैं आपकी सहायता के लिए यहाँ हूँ।'
        : 'I am here to help with your care questions.'
    )
  } catch (error) {
    console.error('Chat API error:', error)
    throw error
  }
}