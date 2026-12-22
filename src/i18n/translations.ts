export type Language = 'en' | 'hi'

export const translations = {
  en: {
    brand: 'KiosksConnect',
    title: 'Community Healthcare Kiosk',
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
    brand: 'किओस्क्सकनेक्ट',
    title: 'सामुदायिक स्वास्थ्य सेवा केंद्र',
    secureChat: 'सुरक्षित चैट',

    medicationReminder: 'दवा की याद दिलाना',
    symptomCheck: 'लक्षणों की जाँच',
    carePlan: 'देखभाल योजना',

    placeholder: 'आज आप कैसा महसूस कर रहे हैं, बताएं...',
    typeMessage: 'अपना संदेश लिखें',
    send: 'भेजें',

    startVoice: 'आवाज़ से लिखें',
    stopVoice: 'रिकॉर्डिंग बंद करें',
    listening: 'सुन रहे हैं...',
    speechCaptured: 'आवाज़ रिकॉर्ड हो गई।',
    recordingStopped: 'रिकॉर्डिंग बंद हो गई।',
    voiceUnsupported: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है।',
    microphoneError: 'माइक्रोफ़ोन की अनुमति नहीं मिली या उपलब्ध नहीं है।',

    medicalDisclaimer:
      'यह पेशेवर चिकित्सा सलाह का विकल्प नहीं है।',

    remove: 'हटाएं',
    addImage: 'चित्र जोड़ें',
  },
} as const