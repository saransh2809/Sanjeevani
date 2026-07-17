import type { ChatMessage } from '../types/chat'

export async function sendToLLM(messages: ChatMessage[]): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messages }),
  })

  if (!response.ok) {
    throw new Error('Unable to reach chat backend')
  }

  const data = await response.json()
  return data.reply ?? 'I am here to help with your care questions.'
}
