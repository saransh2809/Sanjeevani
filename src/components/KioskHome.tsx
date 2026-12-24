import { useLanguage } from '../i18n/LanguageContext'

type KioskAction = 'new' | 'existing' | 'help'

interface KioskHomeProps {
  onSelect: (action: KioskAction) => void
}

function MedicalIcon({ type }: { type: KioskAction }) {
  const common = {
    width: 34,
    height: 34,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  if (type === 'new') {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M3 20v-1.5A5.5 5.5 0 0 1 8.5 13h1" />
        <path d="M18 12v8M14 16h8" />
      </svg>
    )
  }

  if (type === 'existing') {
    return (
      <svg {...common}>
        <circle cx="10" cy="8" r="3.5" />
        <path d="M3 20v-1.5A5.5 5.5 0 0 1 8.5 13h3A5.5 5.5 0 0 1 17 18.5V20" />
        <path d="M19 8v6M16 11h6" />
      </svg>
    )
  }

  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.6 2.6 0 1 1 4.5 1.8c-1.2 1.1-2 1.5-2 3.2" />
      <path d="M12 17.5v.1" />
    </svg>
  )
}

export function KioskHome({ onSelect }: KioskHomeProps) {
  const { language } = useLanguage()
  const hindi = language === 'hi'

  const services: {
    id: KioskAction
    number: string
    title: string
    subtitle: string
    description: string
    action: string
  }[] = [
    {
      id: 'new',
      number: '01',
      title: hindi ? 'नया पंजीकरण' : 'New Registration',
      subtitle: hindi ? 'पहली बार आ रहे हैं?' : 'First time visiting?',
      description: hindi
        ? 'अपनी जानकारी दर्ज करके स्वास्थ्य सेवा के लिए पंजीकरण करें।'
        : 'Register your details to access healthcare services and create your patient record.',
      action: hindi ? 'पंजीकरण शुरू करें' : 'Start Registration',
    },
    {
      id: 'existing',
      number: '02',
      title: hindi ? 'मौजूदा मरीज' : 'Existing Patient',
      subtitle: hindi ? 'पहले से पंजीकृत हैं?' : 'Already registered?',
      description: hindi
        ? 'अपने मोबाइल नंबर से अपना मौजूदा मरीज रिकॉर्ड खोजें।'
        : 'Find your existing patient record using your registered mobile number.',
      action: hindi ? 'रिकॉर्ड खोजें' : 'Find My Record',
    },
    {
      id: 'help',
      number: '03',
      title: hindi ? 'स्वास्थ्य सहायता' : 'Healthcare Assistance',
      subtitle: hindi ? 'मदद चाहिए?' : 'Need some guidance?',
      description: hindi
        ? 'स्वास्थ्य संबंधी सामान्य जानकारी और सहायता प्राप्त करें।'
        : 'Get guidance and access general healthcare information through our digital assistant.',
      action: hindi ? 'सहायता प्राप्त करें' : 'Get Assistance',
    },
  ]

  return (
    <div className="w-full space-y-8 pb-6">
      <section className="relative isolate overflow-hidden rounded-[30px] border border-[var(--color-border)] bg-[var(--color-panel)] shadow-[var(--shadow-soft)]">
        <div className="absolute -right-20 -top-28 h-80 w-80 rounded-full bg-[var(--color-accent)] opacity-[0.09] blur-3xl" />
        <div className="absolute -bottom-32 right-36 h-72 w-72 rounded-full bg-cyan-400 opacity-[0.07] blur-3xl" />

        <div className="relative grid items-center gap-8 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.3fr_0.7fr] lg:px-14">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--color-accent)]/30 bg-[var(--color-accent)]/10 px-4 py-2 text-xs font-bold tracking-wide text-[var(--color-accent)]">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {hindi ? 'सामुदायिक स्वास्थ्य सेवा' : 'COMMUNITY HEALTHCARE SERVICES'}
            </div>

            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--color-muted)]">
              {hindi ? 'स्वागत है' : 'WELCOME TO KIOSKSCONNECT'}
            </p>

            <h1 className="max-w-xl text-4xl font-black leading-[1.12] tracking-tight text-[var(--color-text)] sm:text-5xl lg:text-[58px]">
              {hindi ? (
                <>
                  स्वास्थ्य सेवा,
                  <span className="block text-[var(--color-accent)]">
                    अब और आसान।
                  </span>
                </>
              ) : (
                <>
                  Healthcare,
                  <span className="block text-[var(--color-accent)]">
                    made simpler.
                  </span>
                </>
              )}
            </h1>

            <p className="mt-6 max-w-lg text-base leading-8 text-[var(--color-muted)] sm:text-lg">
              {hindi
                ? 'आपकी स्वास्थ्य यात्रा का पहला कदम यहीं से शुरू होता है। पंजीकरण करें, अपना रिकॉर्ड खोजें या सहायता प्राप्त करें।'
                : 'Your journey towards better healthcare starts here. Register, access your patient record, or get the assistance you need.'}
            </p>
          </div>

          <div className="relative mx-auto flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72">
            <div className="absolute inset-0 rounded-full border border-[var(--color-accent)]/20" />
            <div className="absolute inset-5 rounded-full border border-dashed border-[var(--color-accent)]/30" />
            <div className="absolute inset-10 rounded-full bg-[var(--color-accent)]/10" />

            <div className="relative flex h-36 w-36 items-center justify-center rounded-[34px] border border-[var(--color-accent)]/20 bg-[var(--color-panel)] text-[var(--color-accent)] shadow-2xl sm:h-40 sm:w-40">
              <svg viewBox="0 0 100 100" className="h-24 w-24" fill="none">
                <path
                  d="M50 12V88M12 50H88"
                  stroke="currentColor"
                  strokeWidth="19"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="absolute right-1 top-12 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-panel)] text-2xl shadow-xl">
              ♡
            </div>

            <div className="absolute bottom-8 left-0 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-panel)] text-2xl shadow-xl">
              +
            </div>

            <div className="absolute bottom-4 right-7 rounded-xl border border-[var(--color-border)] bg-[var(--color-panel)] px-3 py-2 text-xs font-bold text-[var(--color-accent)] shadow-lg">
              Patient First
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-[var(--color-accent)]">
              {hindi ? 'हमारी सेवाएं' : 'GET STARTED'}
            </p>

            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--color-text)] sm:text-3xl">
              {hindi ? 'आपको किस सेवा की आवश्यकता है?' : 'How can we help you today?'}
            </h2>

            <p className="mt-2 text-sm text-[var(--color-muted)]">
              {hindi
                ? 'आगे बढ़ने के लिए नीचे एक विकल्प चुनें।'
                : 'Choose a service below to continue.'}
            </p>
          </div>

          <span className="hidden rounded-full border border-[var(--color-border)] px-4 py-2 text-xs font-semibold text-[var(--color-muted)] sm:block">
            3 SERVICES AVAILABLE
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => (
            <button
              key={service.id}
              type="button"
              onClick={() => onSelect(service.id)}
              className="group relative flex min-h-[285px] flex-col overflow-hidden rounded-[24px] border border-[var(--color-border)] bg-[var(--color-panel)] p-6 text-left shadow-sm transition duration-300 hover:-translate-y-2 hover:border-[var(--color-accent)] hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent)] sm:p-7"
            >
              <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[var(--color-accent)] opacity-0 blur-2xl transition group-hover:opacity-[0.12]" />

              <div className="relative flex items-start justify-between">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-accent)]/10 text-[var(--color-accent)] transition duration-300 group-hover:scale-110 group-hover:bg-[var(--color-accent)] group-hover:text-white">
                  <MedicalIcon type={service.id} />
                </div>

                <span className="text-sm font-bold tracking-widest text-[var(--color-muted)] opacity-60">
                  {service.number}
                </span>
              </div>

              <div className="relative mt-7">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--color-accent)]">
                  {service.subtitle}
                </p>

                <h3 className="text-xl font-extrabold text-[var(--color-text)]">
                  {service.title}
                </h3>

                <p className="mt-3 text-sm leading-7 text-[var(--color-muted)]">
                  {service.description}
                </p>
              </div>

              <div className="relative mt-auto flex items-center justify-between border-t border-[var(--color-border)] pt-5">
                <span className="text-sm font-bold text-[var(--color-accent)]">
                  {service.action}
                </span>

                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-surface)] text-lg text-[var(--color-accent)] transition group-hover:translate-x-1 group-hover:bg-[var(--color-accent)] group-hover:text-white">
                  →
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:grid-cols-3 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-panel)] text-xl">
            🔒
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-text)]">
              {hindi ? 'गोपनीयता का ध्यान' : 'Privacy Conscious'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {hindi ? 'आपकी जानकारी सुरक्षित रखें' : 'Responsible information handling'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-panel)] text-xl">
            🌐
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-text)]">
              {hindi ? 'दो भाषाओं में सहायता' : 'Bilingual Support'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {hindi ? 'हिंदी और अंग्रेज़ी' : 'Hindi and English'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-panel)] text-xl">
            ♿
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-text)]">
              {hindi ? 'सभी के लिए आसान' : 'Designed for Everyone'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {hindi ? 'सरल और सुलभ इंटरफेस' : 'Simple and accessible interface'}
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

export default KioskHome