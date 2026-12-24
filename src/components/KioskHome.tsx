import { useLanguage } from '../i18n/LanguageContext'
import {
  ArrowRightIcon, GlobeIcon, LockIcon, MessageIcon, SearchIcon,
  ShieldIcon, StopIcon, UserPlusIcon, VolumeIcon,
} from './Icons'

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
      id: 'new' as KioskAction, code: '01', tag: hi ? 'पहली बार' : 'FIRST VISIT',
      title: hi ? 'नया मरीज पंजीकरण' : 'New Patient Registration',
      description: hi ? 'अपना नाम, उम्र, लिंग, गाँव और मोबाइल नंबर दर्ज करके नई मरीज आईडी बनाएं।' : 'Create a patient ID using your name, age, gender, village, and mobile number.',
      icon: UserPlusIcon, featured: true,
    },
    {
      id: 'existing' as KioskAction, code: '02', tag: hi ? 'पुनः आगमन' : 'RETURNING',
      title: hi ? 'मौजूदा मरीज रिकॉर्ड' : 'Existing Patient Lookup',
      description: hi ? 'अपने पंजीकृत 10 अंकों के मोबाइल नंबर से अपना प्रोफ़ाइल और क्यूआर कार्ड देखें।' : 'Retrieve your profile and patient QR card using your 10-digit mobile number.',
      icon: SearchIcon, featured: false,
    },
    {
      id: 'help' as KioskAction, code: '03', tag: hi ? 'सहायता' : 'GUIDANCE',
      title: hi ? 'स्वास्थ्य सहायक' : 'Healthcare Assistant',
      description: hi ? 'लिखकर या आवाज़ से स्वास्थ्य और पंजीकरण संबंधी सामान्य जानकारी प्राप्त करें।' : 'Ask general health and intake questions by typing or using voice input.',
      icon: MessageIcon, featured: false,
    },
  ]

  return (
    <div className="flex flex-1 flex-col justify-center py-4 lg:py-8">
      <div className="grid items-stretch gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
        <div className="flex min-w-0 flex-col justify-between py-2">
          <div>
            <p className="font-mono-num mb-5 flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--color-muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-ok)]" />
              {hi ? 'प्राथमिक स्वास्थ्य केंद्र · स्वयं-सेवा चेक-इन' : 'Primary Health Centre · Self-Service Check-In'}
            </p>
            <h1 className="max-w-[560px] text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.035em] text-[var(--color-text)] sm:text-[48px]">
              {hi ? (<>मरीज पंजीकरण,<br />अब स्पष्ट और सरल।</>) : (<>Patient registration,<br />made clear and simple.</>)}
            </h1>
            <p className="mt-5 max-w-[480px] text-base leading-[1.65] text-[var(--color-text-secondary)]">
              {hi ? 'नया मरीज प्रोफ़ाइल बनाएं, मोबाइल नंबर से अपना रिकॉर्ड खोजें, या हिंदी अथवा अंग्रेज़ी में स्वास्थ्य सहायक से मार्गदर्शन लें।' : 'Start a new patient profile, look up your existing record with your mobile number, or ask the digital assistant for guidance in English or Hindi.'}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => onSelect('new')} className="inline-flex h-11 items-center gap-2 rounded-[7px] bg-[var(--color-accent)] px-5 text-sm font-semibold text-[var(--color-accent-fg)] transition-colors hover:bg-[var(--color-accent-strong)]">
                <span>{hi ? 'नया पंजीकरण शुरू करें' : 'Start New Registration'}</span>
                <ArrowRightIcon size={15} />
              </button>
              <button type="button" onClick={() => (isSpeaking ? onStopSpeak?.() : onSpeak?.())} className="inline-flex h-11 items-center gap-2 rounded-[7px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] px-4 text-sm font-medium text-[var(--color-text)] transition-colors hover:bg-[var(--color-surface)]">
                {isSpeaking ? <StopIcon size={14} /> : <VolumeIcon size={15} />}
                <span>{isSpeaking ? (hi ? 'आवाज़ बंद करें' : 'Stop Instructions') : (hi ? 'निर्देश सुनें' : 'Listen to Instructions')}</span>
              </button>
            </div>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 border-t border-[var(--color-border)] pt-5 sm:grid-cols-3">
            <div><p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-text)]"><LockIcon size={14} className="text-[var(--color-accent)]" />{hi ? 'निजता सर्वोपरि' : 'Private by design'}</p><p className="mt-0.5 text-xs text-[var(--color-muted)]">{hi ? 'स्थानीय SQLite संग्रहण' : 'Local SQLite record storage'}</p></div>
            <div><p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-text)]"><GlobeIcon size={14} className="text-[var(--color-accent)]" />{hi ? 'द्विभाषी सुविधा' : 'Bilingual UI'}</p><p className="mt-0.5 text-xs text-[var(--color-muted)]">{hi ? 'हिंदी और अंग्रेज़ी' : 'English and Hindi support'}</p></div>
            <div><p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--color-text)]"><ShieldIcon size={14} className="text-[var(--color-accent)]" />{hi ? 'EMR एकीकरण तैयार' : 'Bahmni-ready'}</p><p className="mt-0.5 text-xs text-[var(--color-muted)]">{hi ? 'संरचित सिंक कतार' : 'Structured EMR sync queue'}</p></div>
          </div>
        </div>
        <section aria-label="Kiosk services" className="flex min-w-0 flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-panel)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4">
            <div><h2 className="text-[13px] font-semibold text-[var(--color-text)]">{hi ? 'सेवा चुनें' : 'Select a service'}</h2><p className="text-xs text-[var(--color-muted)]">{hi ? 'आगे बढ़ने के लिए नीचे एक विकल्प दबाएं' : 'Choose an option below to continue'}</p></div>
            <span className="font-mono-num text-[11px] font-medium text-[var(--color-muted)]">KIOSK #01</span>
          </div>
          <div className="flex flex-1 flex-col divide-y divide-[var(--color-border)]">
            {services.map((service) => {
              const Icon = service.icon
              return (
                <button key={service.id} type="button" onClick={() => onSelect(service.id)} className={`group flex flex-1 items-start gap-4 border-l-[3px] px-6 py-6 text-left transition-colors ${service.featured ? 'border-l-[var(--color-accent)] bg-[var(--color-accent-soft)] hover:brightness-[0.98]' : 'border-l-transparent bg-[var(--color-panel)] hover:bg-[var(--color-surface)]'}`}>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] border ${service.featured ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-fg)]' : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'}`}><Icon size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between"><span className={`font-mono-num text-[11px] font-semibold tracking-[0.06em] ${service.featured ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted)]'}`}>{service.code} · {service.tag}</span><ArrowRightIcon size={15} className={`transition-transform group-hover:translate-x-0.5 ${service.featured ? 'text-[var(--color-accent)]' : 'text-[var(--color-muted)]'}`} /></span>
                    <span className="mt-1 block text-[17px] font-semibold tracking-[-0.015em] text-[var(--color-text)]">{service.title}</span>
                    <span className="mt-1 block text-[13.5px] leading-relaxed text-[var(--color-text-secondary)]">{service.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}

export default KioskHome