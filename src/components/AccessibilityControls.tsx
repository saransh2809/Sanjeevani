import { useEffect, useState } from 'react'
import { ContrastIcon, StopIcon, VolumeIcon } from './Icons'

type FontSize = 'normal' | 'large' | 'extra-large'

export function AccessibilityControls() {
  const [fontSize, setFontSize] = useState<FontSize>(
    () => (localStorage.getItem('kc-font-size') as FontSize) || 'normal',
  )

  const [highContrast, setHighContrast] = useState(
    () => localStorage.getItem('kc-high-contrast') === 'true',
  )

  const [speaking, setSpeaking] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize
    localStorage.setItem('kc-font-size', fontSize)
  }, [fontSize])

  useEffect(() => {
    document.documentElement.dataset.highContrast = String(highContrast)
    localStorage.setItem('kc-high-contrast', String(highContrast))
  }, [highContrast])

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel()
    }
  }, [])

  function readPage() {
    if (!('speechSynthesis' in window)) {
      globalThis.alert('Voice assistance is not supported in this browser.')
      return
    }

    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }

    const main = document.querySelector('main')
    const text = main?.innerText.trim()
    if (!text) return

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-IN'
    utterance.rate = 0.92
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)

    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setSpeaking(true)
  }

  const sizeOptions: { value: FontSize; label: string; aria: string }[] = [
    { value: 'normal', label: 'A', aria: 'Normal text size' },
    { value: 'large', label: 'A+', aria: 'Large text size' },
    { value: 'extra-large', label: 'A++', aria: 'Extra large text size' },
  ]

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Accessibility controls">
      <div className="inline-flex overflow-hidden rounded-[7px] border border-[var(--color-border)] bg-[var(--color-panel)]">
        {sizeOptions.map((opt, idx) => {
          const active = fontSize === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFontSize(opt.value)}
              aria-label={opt.aria}
              aria-pressed={active}
              className={`h-[30px] px-2 text-xs font-medium transition-colors ${
                idx < sizeOptions.length - 1 ? 'border-r border-[var(--color-border)]' : ''
              } ${
                active
                  ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => setHighContrast((prev) => !prev)}
        aria-pressed={highContrast}
        aria-label={highContrast ? 'Disable high contrast' : 'Enable high contrast'}
        title={highContrast ? 'High contrast ON' : 'Toggle high contrast'}
        className={`inline-flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border transition-colors ${
          highContrast
            ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
            : 'border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
        }`}
      >
        <ContrastIcon size={14} />
      </button>

      <button
        type="button"
        onClick={readPage}
        aria-pressed={speaking}
        aria-label={speaking ? 'Stop reading page' : 'Read page aloud'}
        title={speaking ? 'Stop voice guidance' : 'Read page aloud'}
        className={`inline-flex h-[30px] w-[30px] items-center justify-center rounded-[7px] border transition-colors ${
          speaking
            ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-fg)]'
            : 'border-[var(--color-border)] bg-[var(--color-panel)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
        }`}
      >
        {speaking ? <StopIcon size={13} /> : <VolumeIcon size={14} />}
      </button>
    </div>
  )
}