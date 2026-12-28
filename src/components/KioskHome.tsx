import { useLanguage } from '../i18n/LanguageContext'
import { ArrowRightIcon, MessageIcon, SearchIcon, StopIcon, UserPlusIcon, VolumeIcon } from './Icons'

type KioskAction = 'new' | 'existing' | 'help'

interface KioskHomeProps {
  onSelect: (action: KioskAction) => void
  onSpeak?: () => void
  onStopSpeak?: () => void
  isSpeaking?: boolean
}

export function KioskHome({ onSelect, onSpeak, onStopSpeak, isSpeaking = false }: KioskHomeProps) {
  const { language } = useLanguage()
  const hi = language === 'hi'

  const services = [
    {
      id: 'new' as KioskAction,
      code: '01',
      title: hi ? 'नया मरीज पंजीकरण' : 'New Patient Registration',
      icon: UserPlusIcon,
      featured: true,
    },
    {
      id: 'existing' as KioskAction,
      code: '02',
      title: hi ? 'मौजूदा मरीज खोजें' : 'Existing Patient Lookup',
      icon: SearchIcon,
      featured: false,
    },
    {
      id: 'help' as KioskAction,
      code: '03',
      title: hi ? 'स्वास्थ्य सहायक' : 'Healthcare Assistant',
      icon: MessageIcon,
      featured: false,
    },
  ]

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 py-6">
      {/* Big centered JSS logo */}
      <div className="flex flex-col items-center gap-5 text-center">
        <img
          src="/jss-logo.jpg"
          alt="Jan Swasthya Sahyog — People's Health Support Group"
          className="h-24 w-auto rounded-[8px] border border-[var(--color-border)] object-contain shadow-[var(--shadow-soft)] sm:h-32"
        />

        <h1 className="text-balance text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--color-text)] sm:text-[42px]">
          {hi ? 'मरीज पंजीकरण, स्पष्ट और सरल।' : 'Patient registration, made simple.'}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onSelect('new')}
            className="inline-flex h-11 items-center gap-2 rounded-[7px] bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-fg)] transition-colors hover:bg-[var(--color-accent-strong)]"
          >
            <span>{hi ? 'नया पंजीकरण' : 'New Registration'}</span>
            <ArrowRightIcon size={15} />
          </button>
          <button
            type="button"
            onClick={() => (isSpeaking ? onStopSpeak?.() : onSpeak?.())}
            className="inline-flex h-11 items-center gap-2 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-4 text-sm font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface)]"
          >
            {isSpeaking ? <StopIcon size={14} /> : <VolumeIcon size={15} />}
            <span>{isSpeaking ? (hi ? 'बंद करें' : 'Stop') : (hi ? 'सुनें' : 'Listen')}</span>
          </button>
        </div>
      </div>

      {/* Centered 3-card service selector */}
      <section
        aria-label="Kiosk services"
        className="grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {services.map((service) => {
          const Icon = service.icon
          return (
            <button
              key={service.id}
              type="button"
              onClick={() => onSelect(service.id)}
              className={`group flex flex-col items-start gap-4 rounded-[12px] border p-5 text-left transition-colors ${
                service.featured
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] hover:brightness-[0.98]'
                  : 'border-[var(--color-border)] bg-[var(--color-panel)] hover:border-[var(--color-accent)] hover:bg-[var(--color-surface)]'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-[9px] border ${
                    service.featured
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-fg)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'
                  }`}
                >
                  <Icon size={18} />
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-[var(--color-muted)]">
                  {service.code}
                </span>
              </div>

              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--color-text)]">
                  {service.title}
                </span>
                <ArrowRightIcon
                  size={15}
                  className={`shrink-0 transition-transform group-hover:translate-x-0.5 ${
                    service.featured ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted)]'
                  }`}
                />
              </div>
            </button>
          )
        })}
      </section>
    </div>
  )
}

export default KioskHome