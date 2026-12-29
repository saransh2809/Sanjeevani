import { useLanguage } from '../i18n/LanguageContext'
import { useCentre } from '../contexts/CentreContext'
import {
  ArrowRightIcon,
  BuildingIcon,
  MapPinIcon,
  SearchIcon,
  UserPlusIcon,
} from './Icons'

type KioskAction = 'new' | 'existing' | 'help'

interface KioskHomeProps {
  onSelect: (action: KioskAction) => void
  onSpeak?: () => void
  onStopSpeak?: () => void
  isSpeaking?: boolean
}

export function KioskHome({ onSelect }: KioskHomeProps) {
  const { language } = useLanguage()
  const { centres, visitingCentre, setVisitingCentre } = useCentre()
  const hi = language === 'hi'

  return (
    <div className="mx-auto flex w-full max-w-[1260px] flex-1 flex-col justify-center gap-7 py-2 lg:gap-8">
      {/* Split Hero Section with Actual JSS Ganiyari Building Photograph */}
      <section
        aria-label="Jan Swasthya Sahyog introduction"
        className="relative overflow-hidden rounded-[20px] border border-[var(--color-border)] bg-[var(--color-panel)] shadow-[var(--shadow-card)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-br from-[var(--color-accent-soft)]/70 via-transparent to-transparent lg:w-3/5"
        />

        <div className="relative grid grid-cols-1 items-stretch lg:grid-cols-[1.08fr_0.92fr]">
          {/* Left Column: Welcome + Institutional Identity + Visiting Centre Selector */}
          <div className="flex flex-col justify-center gap-5 px-6 py-8 sm:px-10 sm:py-10 lg:py-12">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--color-accent-border)] bg-[var(--color-panel)]/90 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--color-accent)]">
              <span>{hi ? 'जन स्वास्थ्य सहयोग | पीपल्स हेल्थ सपोर्ट ग्रुप' : "Jan Swasthya Sahyog | People's Health Support Group"}</span>
            </p>

            <div className="space-y-2.5">
              <h1 className="text-3xl font-bold leading-[1.12] tracking-[-0.025em] text-[var(--color-text)] sm:text-[2.3rem] lg:text-[2.5rem]">
                {hi ? (
                  <>
                    <span className="block text-[var(--color-accent)]">जन स्वास्थ्य सहयोग</span>
                    <span className="block">में आपका स्वागत है</span>
                  </>
                ) : (
                  <>
                    <span className="block">Welcome to</span>
                    <span className="block text-[var(--color-accent)]">Jan Swasthya Sahyog</span>
                  </>
                )}
              </h1>
              <p className="text-base font-semibold text-[var(--color-secondary)] sm:text-[17px]">
                {hi ? 'मरीज़ पंजीकरण एवं पहचान प्रणाली' : 'Patient Registration & Identification System'}
              </p>
            </div>

            <div className="h-0.5 w-14 rounded-full bg-[var(--color-accent)]/70" aria-hidden="true" />

            {/* Healthcare Centre Selector (Current Visiting Centre) */}
            <div className="flex flex-col gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="jss-centre-select"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text)]"
                >
                  <MapPinIcon size={14} className="text-[var(--color-accent)]" />
                  <span>{hi ? 'स्वास्थ्य केंद्र चुनें:' : 'Select Healthcare Centre:'}</span>
                </label>

                <div className="relative inline-flex items-center">
                  <BuildingIcon
                    size={14}
                    className="pointer-events-none absolute left-3 text-[var(--color-accent)]"
                  />
                  <select
                    id="jss-centre-select"
                    value={visitingCentre}
                    onChange={(e) => setVisitingCentre(e.target.value)}
                    className="h-10 min-w-[235px] appearance-none rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-panel)] pl-9 pr-8 text-sm font-medium text-[var(--color-text)] shadow-[var(--shadow-soft)] transition-colors hover:border-[var(--color-accent)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
                  >
                    {centres.map((c) => (
                      <option key={c.centre_code} value={c.centre_code}>
                        {c.name} — {c.role === 'main_centre' ? (hi ? 'मुख्य केंद्र' : 'Main Centre') : (hi ? 'उप-केंद्र' : 'Sub-centre')}
                      </option>
                    ))}
                  </select>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 text-[10px] text-[var(--color-text-secondary)]"
                  >
                    ▼
                  </span>
                </div>
              </div>

              <p className="text-[11.5px] text-[var(--color-muted)]">
                {hi
                  ? 'यह चयन केवल वर्तमान विज़िट केंद्र निर्धारित करता है — मरीज़ का मूल पंजीकरण केंद्र नहीं बदलता।'
                  : "Sets today's visiting centre only — never alters a patient's originating centre ID."}
              </p>
            </div>
          </div>

          {/* Right Column: Actual JSS Ganiyari Building Photograph */}
          <div className="relative flex items-center p-4 pt-0 sm:p-6 sm:pt-0 lg:p-0 lg:pl-4">
            <div className="jss-hero-photo-frame relative h-[250px] w-full overflow-hidden border-l-0 border-[var(--color-accent)]/20 bg-[var(--color-accent-soft)] sm:h-[320px] lg:h-full lg:min-h-[380px] lg:border-l-[10px] lg:border-[var(--color-accent)]/85">
              <img
                src="/ganiyari-building.jpg"
                alt="Jan Swasthya Sahyog main healthcare centre building in Ganiyari, Chhattisgarh"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ONLY TWO PRIMARY ACTION CARDS (per design specification) */}
      <section
        aria-label="Primary patient actions"
        className="grid w-full grid-cols-1 gap-5 md:grid-cols-2"
      >
        {/* Card 1: New Patient Registration */}
        <article className="group flex h-full flex-col justify-between gap-5 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-panel)] p-6 shadow-[var(--shadow-soft)] transition-all hover:border-[var(--color-accent-border)] hover:shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] transition-colors group-hover:bg-[var(--color-accent)] group-hover:text-[var(--color-accent-fg)]">
              <UserPlusIcon size={24} />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--color-text)]">
                {hi ? 'नया मरीज पंजीकरण' : 'New Patient Registration'}
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {hi
                  ? 'दस्तावेज़ स्कैनिंग, सहायक जानकारी निकालने और सत्यापित मरीज़ विवरण के माध्यम से नए मरीजों का पंजीकरण करें।'
                  : 'Register new patients through document scanning, assisted information extraction and verified patient details.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect('new')}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-fg)] transition-colors hover:bg-[var(--color-accent-strong)]"
          >
            <span className="whitespace-nowrap">{hi ? 'पंजीकरण शुरू करें' : 'Start Registration'}</span>
            <ArrowRightIcon size={15} />
          </button>
        </article>

        {/* Card 2: Existing Patient Search */}
        <article className="group flex h-full flex-col justify-between gap-5 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-panel)] p-6 shadow-[var(--shadow-soft)] transition-all hover:border-[var(--color-accent-border)] hover:shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] transition-colors group-hover:bg-[var(--color-accent)] group-hover:text-[var(--color-accent-fg)]">
              <SearchIcon size={24} />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--color-text)]">
                {hi ? 'मौजूदा मरीज खोजें' : 'Existing Patient Search'}
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {hi
                  ? 'पूर्ण क्षेत्रीय पहचानकर्ता (जैसे GAN-1590) और पंजीकरण जानकारी का उपयोग करके मौजूदा मरीज़ रिकॉर्ड खोजें।'
                  : 'Find existing patient records using patient identifiers and available registration information.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelect('existing')}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-fg)] transition-colors hover:bg-[var(--color-accent-strong)]"
          >
            <span className="whitespace-nowrap">{hi ? 'मरीज खोजें' : 'Search Patient'}</span>
            <ArrowRightIcon size={15} />
          </button>
        </article>
      </section>
    </div>
  )
}

export default KioskHome
