import { useState } from 'react'

interface KioskHomeProps {
  onSelect: (action: 'new' | 'existing' | 'help') => void
}

type Feature = 'awareness' | 'schemes' | 'nearby' | 'appointment'

const content = {
  en: {
    welcome: 'Welcome to KiosksConnect',
    subtitle: 'Connecting Community Healthcare to Digital Health Records.',
    description: 'Your community healthcare assistance centre',
    register: 'New Patient Registration',
    existing: 'Existing Patient',
    help: 'Get Assistance',
    services: 'Healthcare Services',
    awareness: 'Health Awareness',
    awarenessDesc: 'Learn about preventive healthcare and healthy habits.',
    schemes: 'Government Schemes',
    schemesDesc: 'Explore public healthcare schemes and support.',
    nearby: 'Nearby Healthcare',
    nearbyDesc: 'Learn how to find hospitals and health centres.',
    appointment: 'Appointment Support',
    appointmentDesc: 'Get guidance on requesting a healthcare appointment.',
    back: 'Back to Home',
    readMore: 'Explore',
    awarenessTitle: 'Health Awareness',
    awarenessText: [
      'Maintain regular hand hygiene.',
      'Drink safe and clean drinking water.',
      'Eat a balanced diet with fruits and vegetables.',
      'Keep vaccinations up to date.',
      'Seek professional healthcare advice when unwell.',
    ],
    schemesTitle: 'Government Healthcare Schemes',
    schemesText: [
      'Ayushman Bharat PM-JAY: Eligible families may receive cashless hospitalisation benefits.',
      'Janani Suraksha Yojana: Supports eligible mothers accessing institutional delivery services.',
      'Pradhan Mantri Surakshit Matritva Abhiyan: Provides antenatal care services.',
      'Eligibility and benefits depend on the applicable scheme rules.',
    ],
    nearbyTitle: 'Finding Nearby Healthcare',
    nearbyText: [
      'Contact your nearest ASHA worker for local healthcare guidance.',
      'Ask about your nearest Primary Health Centre (PHC).',
      'Community Health Centres (CHCs) provide additional healthcare services.',
      'For emergencies, contact local emergency services.',
    ],
    appointmentTitle: 'Appointment Support',
    appointmentText: [
      'Keep your basic patient information ready.',
      'Contact the healthcare facility to ask about available appointments.',
      'Carry previous medical records and prescriptions when visiting.',
      'Follow the instructions provided by qualified healthcare staff.',
    ],
    disclaimer: 'This kiosk provides general information and assistance. It does not replace professional medical consultation or emergency care.',
  },
  hi: {
    welcome: 'KiosksConnect में आपका स्वागत है',
    subtitle: 'सामुदायिक स्वास्थ्य सेवाओं को डिजिटल स्वास्थ्य रिकॉर्ड से जोड़ना।',
    description: 'आपका सामुदायिक स्वास्थ्य सहायता केंद्र',
    register: 'नया मरीज पंजीकरण',
    existing: 'मौजूदा मरीज',
    help: 'सहायता प्राप्त करें',
    services: 'स्वास्थ्य सेवाएँ',
    awareness: 'स्वास्थ्य जागरूकता',
    awarenessDesc: 'स्वस्थ आदतों और बचाव संबंधी जानकारी प्राप्त करें।',
    schemes: 'सरकारी योजनाएँ',
    schemesDesc: 'सरकारी स्वास्थ्य योजनाओं की जानकारी प्राप्त करें।',
    nearby: 'नजदीकी स्वास्थ्य केंद्र',
    nearbyDesc: 'अस्पताल और स्वास्थ्य केंद्र खोजने की जानकारी।',
    appointment: 'अपॉइंटमेंट सहायता',
    appointmentDesc: 'स्वास्थ्य केंद्र में अपॉइंटमेंट लेने की जानकारी।',
    back: 'होम पर वापस जाएँ',
    readMore: 'जानकारी देखें',
    awarenessTitle: 'स्वास्थ्य जागरूकता',
    awarenessText: [
      'नियमित रूप से हाथ साफ रखें।',
      'साफ और सुरक्षित पानी पिएँ।',
      'फल और सब्जियों सहित संतुलित भोजन करें।',
      'टीकाकरण समय पर करवाएँ।',
      'बीमार होने पर स्वास्थ्य विशेषज्ञ से सलाह लें।',
    ],
    schemesTitle: 'सरकारी स्वास्थ्य योजनाएँ',
    schemesText: [
      'आयुष्मान भारत PM-JAY: पात्र परिवारों को अस्पताल में कैशलेस इलाज की सुविधा मिल सकती है।',
      'जननी सुरक्षा योजना: पात्र माताओं को संस्थागत प्रसव के लिए सहायता।',
      'प्रधानमंत्री सुरक्षित मातृत्व अभियान: गर्भवती महिलाओं के लिए प्रसवपूर्व जाँच सेवाएँ।',
      'योजनाओं की पात्रता और लाभ संबंधित नियमों पर निर्भर करते हैं।',
    ],
    nearbyTitle: 'नजदीकी स्वास्थ्य केंद्र खोजें',
    nearbyText: [
      'स्थानीय स्वास्थ्य संबंधी जानकारी के लिए आशा कार्यकर्ता से संपर्क करें।',
      'नजदीकी प्राथमिक स्वास्थ्य केंद्र (PHC) के बारे में पूछें।',
      'सामुदायिक स्वास्थ्य केंद्र (CHC) अतिरिक्त स्वास्थ्य सेवाएँ प्रदान करते हैं।',
      'आपातकाल में स्थानीय आपातकालीन सेवाओं से संपर्क करें।',
    ],
    appointmentTitle: 'अपॉइंटमेंट सहायता',
    appointmentText: [
      'अपनी बुनियादी मरीज जानकारी तैयार रखें।',
      'अपॉइंटमेंट की उपलब्धता जानने के लिए स्वास्थ्य केंद्र से संपर्क करें।',
      'पिछली मेडिकल रिपोर्ट और दवाइयों के पर्चे साथ रखें।',
      'योग्य स्वास्थ्य कर्मचारियों के निर्देशों का पालन करें।',
    ],
    disclaimer: 'यह कियोस्क सामान्य जानकारी और सहायता प्रदान करता है। यह डॉक्टर की सलाह या आपातकालीन चिकित्सा सेवा का विकल्प नहीं है।',
  },
}

export function KioskHome({ onSelect }: KioskHomeProps) {
  const [language, setLanguage] = useState<'en' | 'hi'>('en')
  const [activeFeature, setActiveFeature] = useState<Feature | null>(null)

  const t = content[language]

  const features: {
    id: Feature
    title: string
    description: string
    icon: string
  }[] = [
    {
      id: 'awareness',
      title: t.awareness,
      description: t.awarenessDesc,
      icon: '🩺',
    },
    {
      id: 'schemes',
      title: t.schemes,
      description: t.schemesDesc,
      icon: '🏛️',
    },
    {
      id: 'nearby',
      title: t.nearby,
      description: t.nearbyDesc,
      icon: '🏥',
    },
    {
      id: 'appointment',
      title: t.appointment,
      description: t.appointmentDesc,
      icon: '📅',
    },
  ]

  const featureContent = {
    awareness: { title: t.awarenessTitle, items: t.awarenessText },
    schemes: { title: t.schemesTitle, items: t.schemesText },
    nearby: { title: t.nearbyTitle, items: t.nearbyText },
    appointment: { title: t.appointmentTitle, items: t.appointmentText },
  }

  return (
    <main className="w-full space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-(--color-border) bg-(--color-panel) p-6 shadow-sm sm:p-10">
        <div className="relative z-10 max-w-3xl">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              COMMUNITY HEALTHCARE
            </span>

            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="rounded-xl border border-(--color-border) px-4 py-2 text-sm font-semibold text-(--color-text)"
            >
              {language === 'en' ? 'हिंदी' : 'English'}
            </button>
          </div>

          <h1 className="text-3xl font-bold leading-tight text-(--color-text) sm:text-5xl">
            {t.welcome}
          </h1>

          <p className="mt-4 text-lg text-(--color-muted)">
            {t.subtitle}
          </p>

          <p className="mt-2 text-sm text-(--color-muted)">
            {t.description}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onSelect('new')}
              className="rounded-xl bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700"
            >
              + {t.register}
            </button>

            <button
              type="button"
              onClick={() => onSelect('existing')}
              className="rounded-xl border border-(--color-border) px-6 py-3 font-semibold text-(--color-text) transition hover:bg-(--color-bg)"
            >
              {t.existing}
            </button>

            <button
              type="button"
              onClick={() => onSelect('help')}
              className="rounded-xl border border-(--color-border) px-6 py-3 font-semibold text-(--color-text) transition hover:bg-(--color-bg)"
            >
              {t.help}
            </button>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-5">
          <h2 className="text-2xl font-bold text-(--color-text)">
            {t.services}
          </h2>
          <p className="mt-1 text-sm text-(--color-muted)">
            Information and assistance for your community.
          </p>
        </div>

        {activeFeature ? (
          <div className="rounded-2xl border border-(--color-border) bg-(--color-panel) p-6 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveFeature(null)}
              className="mb-6 rounded-lg border border-(--color-border) px-4 py-2 text-sm font-semibold text-(--color-text)"
            >
              ← {t.back}
            </button>

            <h3 className="mb-5 text-2xl font-bold text-(--color-text)">
              {featureContent[activeFeature].title}
            </h3>

            <ul className="space-y-4">
              {featureContent[activeFeature].items.map((item, index) => (
                <li
                  key={index}
                  className="flex gap-3 rounded-xl bg-(--color-bg) p-4 text-(--color-text)"
                >
                  <span className="font-bold text-emerald-600">
                    {index + 1}.
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <p className="mt-6 text-sm text-(--color-muted)">
              {t.disclaimer}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {features.map((feature) => (
              <button
                key={feature.id}
                type="button"
                onClick={() => setActiveFeature(feature.id)}
                className="group rounded-2xl border border-(--color-border) bg-(--color-panel) p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-emerald-500 hover:shadow-md"
              >
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-3xl">
                  {feature.icon}
                </div>

                <h3 className="text-xl font-bold text-(--color-text)">
                  {feature.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-(--color-muted)">
                  {feature.description}
                </p>

                <span className="mt-5 inline-block font-semibold text-emerald-600">
                  {t.readMore} →
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-(--color-border) bg-(--color-panel) p-5">
        <p className="text-sm leading-6 text-(--color-muted)">
          <strong className="text-(--color-text)">Important: </strong>
          {t.disclaimer}
        </p>
      </section>
    </main>
  )
}