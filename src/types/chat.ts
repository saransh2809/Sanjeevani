export interface AttachmentItem {
  id: string
  name: string
  previewUrl: string
  file: File
}

export interface ChatMessage {
  id: string
  role: 'assistant' | 'user'
  content: string
  timestamp: string
  attachments: AttachmentItem[]
}
