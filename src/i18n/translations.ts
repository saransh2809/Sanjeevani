export type Language = 'en' | 'hi'

export const translations = {
  en: {
    brand: 'Sanjeevani Care',
    title: 'Clinical Support Hub',
    secureChat: 'Secure chat',

    medicationReminder: 'Medication reminder',
    symptomCheck: 'Symptom check',
    carePlan: 'Care plan',

    placeholder: 'Describe how you are feeling today...',
    typeMessage: 'Type your message',
    send: 'Send',

    startVoice: 'Start voice input',
    stopVoice: 'Stop recording',
    listening: 'Listening...',
    speechCaptured: 'Speech captured.',
    recordingStopped: 'Recording stopped.',
    voiceUnsupported: 'Voice input is not supported in this browser.',
    microphoneError: 'Microphone access was denied or unavailable.',

    medicalDisclaimer:
      'This is not a substitute for professional medical advice.',

    remove: 'Remove',
    addImage: 'Attach an image',
  },

  hi: {
    brand: 'संजीवनी केयर',
    title: 'स्वास्थ्य सहायता केंद्र',
    secureChat: 'सुरक्षित चैट',

    medicationReminder: 'दवा की याद दिलाएँ',
    symptomCheck: 'लक्षणों की जाँच',
    carePlan: 'देखभाल योजना',

    placeholder: 'आज आप कैसा महसूस कर रहे हैं, बताएँ...',
    typeMessage: 'अपना संदेश लिखें',
    send: 'भेजें',

    startVoice: 'बोलकर संदेश दें',
    stopVoice: 'रिकॉर्डिंग बंद करें',
    listening: 'सुन रहे हैं...',
    speechCaptured: 'आपकी आवाज़ रिकॉर्ड हो गई है।',
    recordingStopped: 'रिकॉर्डिंग बंद हो गई।',
    voiceUnsupported: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है।',
    microphoneError: 'माइक्रोफ़ोन की अनुमति नहीं मिली या उपलब्ध नहीं है।',

    medicalDisclaimer:
      'यह पेशेवर चिकित्सा सलाह का विकल्प नहीं है।',

    remove: 'हटाएँ',
    addImage: 'तस्वीर जोड़ें',
  },
} as const