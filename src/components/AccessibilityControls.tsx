import { useEffect, useState } from 'react'

type FontSize = 'normal' | 'large' | 'extra-large'

export function AccessibilityControls() {
  const [fontSize, setFontSize] = useState<FontSize>(
    () => (localStorage.getItem('kc-font-size') as FontSize) || 'normal'
  )

  const [highContrast, setHighContrast] = useState(
    () => localStorage.getItem('kc-high-contrast') === 'true'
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
    return () => window.speechSynthesis?.cancel()
  }, [])

  function readPage() {
    if (!('speechSynthesis' in window)) {
      alert('Voice assistance is not supported in this browser.')
      return
    }

    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }

    const main = document.querySelector('main')

    if (!main) return

    const text = main.innerText.trim()
    if (!text) return

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-IN'
    utterance.rate = 0.9

    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)

    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setSpeaking(true)
  }

  function resetSettings() {
    window.speechSynthesis?.cancel()
    setSpeaking(false)
    setFontSize('normal')
    setHighContrast(false)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-(--color-border) bg-(--color-panel) p-3">
      <span className="mr-2 text-sm font-semibold text-(--color-text)">
        Accessibility:
      </span>

      <button
        onClick={() => setFontSize('normal')}
        className="rounded-lg border border-(--color-border) px-3 py-2 text-sm text-(--color-text)"
        aria-label="Normal font size"
      >
        A
      </button>

      <button
        onClick={() => setFontSize('large')}
        className="rounded-lg border border-(--color-border) px-3 py-2 text-base font-semibold text-(--color-text)"
        aria-label="Large font size"
      >
        A+
      </button>

      <button
        onClick={() => setFontSize('extra-large')}
        className="rounded-lg border border-(--color-border) px-3 py-2 text-lg font-bold text-(--color-text)"
        aria-label="Extra large font size"
      >
        A++
      </button>

      <button
        onClick={() => setHighContrast(!highContrast)}
        aria-pressed={highContrast}
        className="rounded-lg border border-(--color-border) px-3 py-2 text-sm font-semibold text-(--color-text)"
      >
        Contrast: {highContrast ? 'ON' : 'OFF'}
      </button>

      <button
        onClick={readPage}
        className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
      >
        {speaking ? '⏹ Stop Voice' : '🔊 Read Page'}
      </button>

      <button
        onClick={resetSettings}
        className="rounded-lg border border-(--color-border) px-3 py-2 text-sm text-(--color-text)"
      >
        Reset
      </button>
    </div>
  )
}