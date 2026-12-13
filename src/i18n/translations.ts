import type { LanguageCode } from "../types/chat";

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeName: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "auto", label: "Auto-detect", nativeName: "Auto" },
  { code: "uz", label: "Uzbek", nativeName: "O'zbekcha" },
  { code: "ru", label: "Russian", nativeName: "Русский" },
  { code: "en", label: "English", nativeName: "English" },
  { code: "tr", label: "Turkish", nativeName: "Türkçe" },
  { code: "kk", label: "Kazakh", nativeName: "Қазақша" },
];

export const AI_LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "auto", label: "Match user message automatically", nativeName: "Auto-detect" },
  { code: "uz", label: "Uzbek", nativeName: "O'zbekcha" },
  { code: "ru", label: "Russian", nativeName: "Русский" },
  { code: "en", label: "English", nativeName: "English" },
  { code: "tr", label: "Turkish", nativeName: "Türkçe" },
  { code: "ar", label: "Arabic", nativeName: "العربية" },
  { code: "kk", label: "Kazakh", nativeName: "Қазақша" },
];

export interface UIStrings {
  newChat: string;
  searchChats: string;
  pinned: string;
  today: string;
  yesterday: string;
  previous7Days: string;
  older: string;
  noChatsYet: string;
  noMatchingChats: string;
  clearHistory: string;
  clearHistoryConfirm: string;
  uploadLogo: string;
  languageLabel: string;
  voiceChat: string;
  greetingTitle: string;
  greetingSubtitle: string;
  inputPlaceholder: string;
  attachImage: string;
  voiceDictate: string;
  stopRecording: string;
  recordingActive: string;
  listeningSpeakNow: string;
  noSpeechDetected: string;
  transcribing: string;
  send: string;
  stop: string;
  copy: string;
  copied: string;
  listen: string;
  pauseAudio: string;
  resumeAudio: string;
  stopListening: string;
  regenerate: string;
  retry: string;
  rename: string;
  pin: string;
  unpin: string;
  delete: string;
  save: string;
  cancel: string;
  disclaimer: string;
  profileSettings: string;
  freePlan: string;
  proPlan: string;
  dailyUsageLabel: string;
  unlimited: string;
  imageQuickPrompts: Array<{ label: string; prompt: string }>;
  limitReachedMessage: string;
  limitImagePerMsgFree: string;
  openPlanSettings: string;
  adminConsole: string;
  adminDashboard: string;
  remainingToday: string;
  resetsAt: string;
  signOut: string;
  verifiedProBadge: string;
  proRequiresAdminVerification: string;
  upgradeProCta: string;
  daysUnit: string;
  subscriptionExpiresLabel: string;
  voiceUnsupported: string;
  auth: {
    subtitle: string;
    signInTab: string;
    registerTab: string;
    nameLabel: string;
    emailLabel: string;
    passwordLabel: string;
    signInBtn: string;
    registerBtn: string;
    ownerAdminLink: string;
    independentQuotaNote: string;
  };
  starters: Array<{
    title: string;
    subtitle: string;
    prompt: string;
    mode: "text" | "image";
  }>;
  voiceModal: {
    title: string;
    subtitle: string;
    readyToStart: string;
    connecting: string;
    listening: string;
    paused: string;
    muted: string;
    speaking: string;
    startCall: string;
    pauseCall: string;
    resumeCall: string;
    endCall: string;
    mute: string;
    unmute: string;
    retryMic: string;
    permissionTitle: string;
    saveTranscript: string;
    voiceSelect: string;
    styleSelect: string;
    modeLive: string;
    modeBrowser: string;
    emptyTranscript: string;
  };
  logoModal: {
    title: string;
    subtitle: string;
    dropzone: string;
    browse: string;
    resetDefault: string;
    done: string;
    fileLimit: string;
  };
  settingsModal: {
    title: string;
    tabProfile: string;
    tabSettings: string;
    tabPlan: string;
    displayName: string;
    email: string;
    customInstructions: string;
    customInstructionsHint: string;
    brandLogo: string;
    manageLogo: string;
    defaultLanguage: string;
    aiResponseLanguage: string;
    aiResponseLanguageHint: string;
    voiceEngine: string;
    engineAuto: string;
    engineBrowser: string;
    engineNeural: string;
    voicePersona: string;
    voiceStyle: string;
    voiceStyles: Record<"natural" | "clear" | "calm" | "energetic", string>;
    autoSpeak: string;
    autoSpeakHint: string;
    responseStyle: string;
    styleBalanced: string;
    styleConcise: string;
    styleDetailed: string;
    exportChats: string;
    clearAllChats: string;
    currentPlan: string;
    freeTitle: string;
    proTitle: string;
    freeDesc: string;
    proDesc: string;
    switchToFree: string;
    switchToPro: string;
    activeLabel: string;
    noBillingNote: string;
    usageMessages: string;
    usageImages: string;
    usageVoice: string;
    savedCount: string;
    featuresFree: string[];
    featuresPro: string[];
  };
}

const EN_STRINGS: UIStrings = {
  newChat: "New chat",
  searchChats: "Search chats",
  pinned: "Pinned",
  today: "Today",
  yesterday: "Yesterday",
  previous7Days: "Previous 7 days",
  older: "Older",
  noChatsYet: "Your conversation history will appear here.",
  noMatchingChats: "No matching conversations found.",
  clearHistory: "Clear history",
  clearHistoryConfirm: "Delete all chat history?",
  uploadLogo: "Custom logo",
  languageLabel: "Language",
  voiceChat: "Voice chat",
  greetingTitle: "How can SYNEX AI help today?",
  greetingSubtitle:
    "Ask any question in Uzbek, Russian, English, or other languages, analyze images, or start a live voice conversation.",
  inputPlaceholder: "Message SYNEX AI...",
  attachImage: "Analyze image",
  voiceDictate: "Voice input",
  stopRecording: "Stop",
  recordingActive: "Recording voice...",
  listeningSpeakNow: "Listening — speak now, then tap Stop",
  noSpeechDetected: "No speech was heard. Please check your microphone and speak clearly.",
  transcribing: "Transcribing speech...",
  send: "Send message",
  stop: "Stop generating",
  copy: "Copy",
  copied: "Copied",
  listen: "Listen",
  pauseAudio: "Pause",
  resumeAudio: "Resume",
  stopListening: "Stop",
  regenerate: "Regenerate",
  retry: "Retry",
  rename: "Rename",
  pin: "Pin chat",
  unpin: "Unpin chat",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  disclaimer: "SYNEX AI can make mistakes. Verify important information.",
  profileSettings: "Profile & Settings",
  freePlan: "FREE Plan",
  proPlan: "PRO Plan",
  dailyUsageLabel: "Daily messages",
  unlimited: "Unlimited",
  imageQuickPrompts: [
    { label: "Describe image", prompt: "Describe everything visible in this image clearly." },
    { label: "Extract text (OCR)", prompt: "Extract and transcribe all readable text from this image accurately." },
    { label: "Analyze data / chart", prompt: "Analyze the key insights, trends, or structure shown in this image." },
  ],
  limitReachedMessage: "Daily usage limit reached on your account.",
  limitImagePerMsgFree: "FREE plan supports 1 image per message. Verified PRO supports up to 4 images per message.",
  openPlanSettings: "View Plan & Limits",
  adminConsole: "Admin Console",
  adminDashboard: "Admin Dashboard",
  remainingToday: "left today",
  resetsAt: "Next daily reset",
  signOut: "Sign out",
  verifiedProBadge: "Verified PRO",
  proRequiresAdminVerification: "PRO access requires verified subscription approval by the platform owner (online billing is disabled).",
  upgradeProCta: "Upgrade to PRO",
  daysUnit: "days",
  subscriptionExpiresLabel: "Valid until",
  voiceUnsupported: "Speech recognition is not supported in this browser. Try Chrome, Edge, or Safari.",
  auth: {
    subtitle: "Sign in or create your personal account. Your messages, image analyses, and voice usage are tracked independently.",
    signInTab: "Sign In",
    registerTab: "Create Account",
    nameLabel: "Full name",
    emailLabel: "Email address",
    passwordLabel: "Password",
    signInBtn: "Sign in to SYNEX AI",
    registerBtn: "Create FREE Account",
    ownerAdminLink: "Owner Admin Dashboard",
    independentQuotaNote: "FREE starts with 20 messages/day · PRO (200 messages/day) for 30 days.",
  },
  starters: [
    {
      title: "Explain complex topics",
      subtitle: "Clear answers in Uzbek, Russian, or English",
      prompt: "Explain how neural networks learn in simple terms with a real-world example.",
      mode: "text",
    },
    {
      title: "Write and debug code",
      subtitle: "Clean TypeScript, Python, or SQL solutions",
      prompt: "Write a clean TypeScript debounce utility function with full types and usage example.",
      mode: "text",
    },
    {
      title: "Multilingual translation",
      subtitle: "Natural translation across Uzbek, Russian, and English",
      prompt: "Translate this business greeting naturally into Uzbek, Russian, and English: 'We are excited to launch our new platform this week.'",
      mode: "text",
    },
    {
      title: "Analyze an image",
      subtitle: "Upload photos, charts, or screenshots to inspect",
      prompt: "",
      mode: "image",
    },
  ],
  voiceModal: {
    title: "SYNEX Voice",
    subtitle: "Two-way multilingual voice conversation",
    readyToStart: "Ready — tap Start to begin speaking",
    connecting: "Connecting to voice session...",
    listening: "Listening — speak naturally",
    paused: "Voice conversation paused",
    muted: "Microphone muted",
    speaking: "SYNEX AI is speaking",
    startCall: "Start",
    pauseCall: "Pause",
    resumeCall: "Resume",
    endCall: "End",
    mute: "Mute",
    unmute: "Unmute",
    retryMic: "Allow Microphone",
    permissionTitle: "Microphone permission required",
    saveTranscript: "Save to chat",
    voiceSelect: "Voice",
    styleSelect: "Style",
    modeLive: "Live Voice",
    modeBrowser: "Browser Voice",
    emptyTranscript: "Speak in Uzbek, Russian, English, or any supported language.",
  },
  logoModal: {
    title: "Brand Logo",
    subtitle: "Upload your own logo to replace the temporary SYNEX AI emblem.",
    dropzone: "Drop PNG, JPG, SVG, or WebP logo here",
    browse: "Choose image file",
    resetDefault: "Use temporary logo",
    done: "Done",
    fileLimit: "Recommended square image up to 2 MB",
  },
  settingsModal: {
    title: "Account & Settings",
    tabProfile: "Profile",
    tabSettings: "Preferences",
    tabPlan: "FREE & PRO Plan",
    displayName: "Display name",
    email: "Email address",
    customInstructions: "Custom AI instructions",
    customInstructionsHint: "Tell SYNEX AI how you prefer responses formatted or your background context.",
    brandLogo: "Workspace logo",
    manageLogo: "Change logo",
    defaultLanguage: "Interface language",
    aiResponseLanguage: "AI response language",
    aiResponseLanguageHint: "Auto-detect matches each message's language.",
    voiceEngine: "Voice output engine",
    engineAuto: "Smart (Browser + Neural fallback)",
    engineBrowser: "Browser native (Free, instant)",
    engineNeural: "SYNEX Neural (Natural audio)",
    voicePersona: "Neural voice persona",
    voiceStyle: "Voice style",
    voiceStyles: {
      natural: "Natural",
      clear: "Clear",
      calm: "Calm",
      energetic: "Energetic",
    },
    autoSpeak: "Auto-speak AI replies",
    autoSpeakHint: "Automatically read new assistant responses aloud when finished.",
    responseStyle: "Response style",
    styleBalanced: "Balanced",
    styleConcise: "Concise",
    styleDetailed: "Detailed",
    exportChats: "Export history (JSON)",
    clearAllChats: "Clear all chats",
    currentPlan: "Current account tier",
    freeTitle: "SYNEX FREE",
    proTitle: "SYNEX PRO",
    freeDesc: "Everyday access with standard daily limits.",
    proDesc: "Full unlimited access for heavy research, coding, and voice workflows.",
    switchToFree: "Use FREE Plan",
    switchToPro: "Activate PRO Preview",
    activeLabel: "Active",
    noBillingNote: "Tier switching runs locally in your workspace with free-tier AI models — no billing or payment required.",
    usageMessages: "Messages today",
    usageImages: "Image analyses today",
    usageVoice: "Voice actions today",
    savedCount: "Saved conversations",
    featuresFree: [
      "20 AI messages per day",
      "5 image analyses per day (1 image/message)",
      "10 voice input/output actions per day",
      "Up to 25 saved chat sessions",
      "Uzbek, Russian, English & Auto language",
    ],
    featuresPro: [
      "200 AI messages per day",
      "Unlimited image analyses (up to 4 images/message)",
      "Unlimited voice input, output & live voice chat",
      "Unlimited saved conversations & JSON export",
      "Custom AI instructions & priority context",
    ],
  },
};

const UZ_STRINGS: UIStrings = {
  newChat: "Yangi chat",
  searchChats: "Chatlarni qidirish",
  pinned: "Qadalgan",
  today: "Bugun",
  yesterday: "Kecha",
  previous7Days: "So'nggi 7 kun",
  older: "Avvalgi",
  noChatsYet: "Suhbatlar tarixi shu yerda saqlanadi.",
  noMatchingChats: "Mos keladigan suhbat topilmadi.",
  clearHistory: "Tarixni tozalash",
  clearHistoryConfirm: "Barcha suhbatlar o'chirilsinmi?",
  uploadLogo: "Logo yuklash",
  languageLabel: "Til",
  voiceChat: "Ovozli chat",
  greetingTitle: "SYNEX AI bugun qanday yordam bera oladi?",
  greetingSubtitle:
    "O'zbek, rus, ingliz va boshqa tillarda savol bering, rasmlarni tahlil qiling yoki jonli ovozli suhbat boshlang.",
  inputPlaceholder: "SYNEX AI ga xabar yozing...",
  attachImage: "Rasmni tahlil qilish",
  voiceDictate: "Ovozli kiritish",
  stopRecording: "To'xtatish",
  recordingActive: "Ovoz yozilmoqda...",
  listeningSpeakNow: "Tinglanmoqda — gapiring, so'ng To'xtatish tugmasini bosing",
  noSpeechDetected: "Ovoz eshitilmadi. Mikrofonni tekshirib, aniqroq gapiring.",
  transcribing: "Nutq matnga aylantirilmoqda...",
  send: "Yuborish",
  stop: "To'xtatish",
  copy: "Nusxa olish",
  copied: "Nusxalandi",
  listen: "Tinglash",
  pauseAudio: "Pauza",
  resumeAudio: "Davom etish",
  stopListening: "To'xtatish",
  regenerate: "Qayta yaratish",
  retry: "Qayta urinish",
  rename: "Nomini o'zgartirish",
  pin: "Qadash",
  unpin: "Qadashdan olish",
  delete: "O'chirish",
  save: "Saqlash",
  cancel: "Bekor qilish",
  disclaimer: "SYNEX AI xato qilishi mumkin. Muhim ma'lumotlarni tekshiring.",
  profileSettings: "Profil va Sozlamalar",
  freePlan: "FREE Tarif",
  proPlan: "PRO Tarif",
  dailyUsageLabel: "Kunlik xabarlar",
  unlimited: "Cheksiz",
  imageQuickPrompts: [
    { label: "Rasmni tasvirla", prompt: "Ushbu rasmda ko'ringan barcha narsani aniq tasvirlab bering." },
    { label: "Matnni o'qish (OCR)", prompt: "Ushbu rasmdagi barcha o'qiladigan matnni aniq ajratib yozib bering." },
    { label: "Grafik / jadval tahlili", prompt: "Ushbu rasmdagi asosiy ma'lumotlar, ko'rsatkichlar yoki tuzilmani tahlil qiling." },
  ],
  limitReachedMessage: "Akkauntingizdagi kunlik limit tugadi.",
  limitImagePerMsgFree: "FREE tarifida har bir xabarda 1 ta rasm yuborish mumkin. Tasdiqlangan PRO da 4 tagacha.",
  openPlanSettings: "Tarif va Limitlar",
  adminConsole: "Admin Boshqaruvi",
  adminDashboard: "Admin Dashboard",
  remainingToday: "bugun qoldi",
  resetsAt: "Keyingi yangilanish",
  signOut: "Chiqish",
  verifiedProBadge: "Tasdiqlangan PRO",
  proRequiresAdminVerification: "PRO tarifi faqat platforma egasi tomonidan tasdiqlangan obuna orqali yoqiladi (onlayn to'lov o'chirilgan).",
  upgradeProCta: "PRO ga o'tish",
  daysUnit: "kun",
  subscriptionExpiresLabel: "Amal qilish muddati",
  voiceUnsupported: "Bu brauzerda ovozdan matnga o'girish qo'llab-quvvatlanmaydi. Chrome, Edge yoki Safari dan foydalaning.",
  auth: {
    subtitle: "Shaxsiy hisobingizga kiring yoki ro'yxatdan o'ting. Har bir hisob limiti alohida hisoblanadi.",
    signInTab: "Kirish",
    registerTab: "Ro'yxatdan o'tish",
    nameLabel: "Ismingiz",
    emailLabel: "Elektron pochta",
    passwordLabel: "Parol",
    signInBtn: "SYNEX AI ga kirish",
    registerBtn: "FREE hisob yaratish",
    ownerAdminLink: "Owner Admin Dashboard",
    independentQuotaNote: "FREE kuniga 20 ta xabar · PRO (kuniga 200 ta xabar) 30 kunga.",
  },
  starters: [
    {
      title: "Murakkab mavzularni tushuntirish",
      subtitle: "O'zbek, rus yoki ingliz tilida aniq javoblar",
      prompt: "Neyron tarmoqlar qanday o'rganishini hayotiy misol bilan sodda tilda tushuntirib bering.",
      mode: "text",
    },
    {
      title: "Kod yozish va tekshirish",
      subtitle: "TypeScript, Python yoki SQL bo'yicha yordam",
      prompt: "TypeScript da debounce funksiyasini turlari va ishlatish misoli bilan yozib bering.",
      mode: "text",
    },
    {
      title: "Ko'p tilli tarjima",
      subtitle: "O'zbek, rus va ingliz tillariga tabiiy tarjima",
      prompt: "Ushbu matnni o'zbek, rus va ingliz tillariga tabiiy tarzda tarjima qiling: 'Biz yangi raqamli platformamizni shu hafta ishga tushiramiz.'",
      mode: "text",
    },
    {
      title: "Rasmni tahlil qilish",
      subtitle: "Surat, grafik yoki skrinshot yuklab tahlil oling",
      prompt: "",
      mode: "image",
    },
  ],
  voiceModal: {
    title: "SYNEX Ovoz",
    subtitle: "Ikki tomonlama ko'p tilli ovozli suhbat",
    readyToStart: "Tayyor — boshlash uchun Boshlash tugmasini bosing",
    connecting: "Ovozli aloqaga ulanmoqda...",
    listening: "Tinglanmoqda — erkin gapiring",
    paused: "Ovozli suhbat pauzada",
    muted: "Mikrofon o'chirilgan",
    speaking: "SYNEX AI gapirmoqda",
    startCall: "Boshlash",
    pauseCall: "Pauza",
    resumeCall: "Davom etish",
    endCall: "Yakunlash",
    mute: "Ovozni o'chirish",
    unmute: "Yoqish",
    retryMic: "Mikrofonga ruxsat berish",
    permissionTitle: "Mikrofon ruxsati kerak",
    saveTranscript: "Chatga saqlash",
    voiceSelect: "Ovoz",
    styleSelect: "Uslub",
    modeLive: "Jonli Ovoz",
    modeBrowser: "Brauzer Ovozi",
    emptyTranscript: "O'zbek, rus, ingliz yoki boshqa tilda gapiring.",
  },
  logoModal: {
    title: "Brend logotipi",
    subtitle: "Vaqtinchalik SYNEX AI logotipi o'rniga o'z logotipingizni yuklang.",
    dropzone: "PNG, JPG, SVG yoki WebP logotipni shu yerga tashlang",
    browse: "Fayl tanlash",
    resetDefault: "Vaqtinchalik logotipga qaytish",
    done: "Tayyor",
    fileLimit: "Tavsiya etilgan kvadrat rasm (2 MB gacha)",
  },
  settingsModal: {
    title: "Akkaunt va Sozlamalar",
    tabProfile: "Profil",
    tabSettings: "Sozlamalar",
    tabPlan: "FREE va PRO Tarif",
    displayName: "Ism",
    email: "Elektron pochta",
    customInstructions: "AI uchun maxsus ko'rsatmalar",
    customInstructionsHint: "SYNEX AI javoblarni qanday uslubda berishini yozing.",
    brandLogo: "Platforma logotipi",
    manageLogo: "Logotipni o'zgartirish",
    defaultLanguage: "Interfeys tili",
    aiResponseLanguage: "AI javob tili",
    aiResponseLanguageHint: "Avto rejim har bir xabar tiliga mos javob beradi.",
    voiceEngine: "Ovoz chiqarish dvigateli",
    engineAuto: "Aqlli (Brauzer + Neyron)",
    engineBrowser: "Brauzer ovozi (Bepul, tezkor)",
    engineNeural: "SYNEX Neyron (Tabiiy ovoz)",
    voicePersona: "Ovoz turi",
    voiceStyle: "Ovoz uslubi",
    voiceStyles: {
      natural: "Tabiiy",
      clear: "Aniq",
      calm: "Sokin",
      energetic: "Jo'shqin",
    },
    autoSpeak: "Javoblarni avtomatik o'qish",
    autoSpeakHint: "Yangi AI javobi tayyor bo'lganda avtomatik ovozda ijro etish.",
    responseStyle: "Javob uslubi",
    styleBalanced: "Muvozanatli",
    styleConcise: "Qisqa va aniq",
    styleDetailed: "Batafsil",
    exportChats: "Tarixni yuklab olish (JSON)",
    clearAllChats: "Barcha chatlarni tozalash",
    currentPlan: "Joriy tarif",
    freeTitle: "SYNEX FREE",
    proTitle: "SYNEX PRO",
    freeDesc: "Kunlik standart limitlar bilan bepul foydalanish.",
    proDesc: "Tadqiqot, dasturlash va ovozli chat uchun cheksiz imkoniyatlar.",
    switchToFree: "FREE tarifga o'tish",
    switchToPro: "PRO rejimni yoqish",
    activeLabel: "Faol",
    noBillingNote: "Tarif almashtirish bepul AI modellari asosida mahalliy ishlaydi — to'lov talab qilinmaydi.",
    usageMessages: "Bugungi xabarlar",
    usageImages: "Bugungi rasm tahlillari",
    usageVoice: "Bugungi ovozli amallar",
    savedCount: "Saqlangan suhbatlar",
    featuresFree: [
      "Kuniga 20 ta AI xabari",
      "Kuniga 5 ta rasm tahlili (1 rasm/xabar)",
      "Kuniga 10 ta ovozli kiritish/chiqarish",
      "25 tagacha saqlangan suhbat",
      "O'zbek, rus, ingliz va Avto til",
    ],
    featuresPro: [
      "Kuniga 200 ta AI xabari",
      "Cheksiz rasm tahlili (4 rasm/xabar)",
      "Cheksiz ovozli kiritish, chiqarish va jonli chat",
      "Cheksiz saqlangan suhbatlar va JSON eksport",
      "Maxsus AI ko'rsatmalari",
    ],
  },
};

const RU_STRINGS: UIStrings = {
  newChat: "Новый чат",
  searchChats: "Поиск чатов",
  pinned: "Закрепленные",
  today: "Сегодня",
  yesterday: "Вчера",
  previous7Days: "За 7 дней",
  older: "Ранее",
  noChatsYet: "История ваших диалогов появится здесь.",
  noMatchingChats: "Подходящие чаты не найдены.",
  clearHistory: "Очистить историю",
  clearHistoryConfirm: "Удалить всю историю чатов?",
  uploadLogo: "Свой логотип",
  languageLabel: "Язык",
  voiceChat: "Голосовой чат",
  greetingTitle: "Чем SYNEX AI может помочь сегодня?",
  greetingSubtitle:
    "Задавайте вопросы на узбекском, русском, английском и других языках, анализируйте изображения или общайтесь голосом.",
  inputPlaceholder: "Напишите сообщение SYNEX AI...",
  attachImage: "Анализ изображения",
  voiceDictate: "Голосовой ввод",
  stopRecording: "Стоп",
  recordingActive: "Идёт запись голоса...",
  listeningSpeakNow: "Слушаю — говорите, затем нажмите Стоп",
  noSpeechDetected: "Речь не распознана. Проверьте микрофон и скажите чуть громче.",
  transcribing: "Распознавание речи...",
  send: "Отправить",
  stop: "Остановить",
  copy: "Копировать",
  copied: "Скопировано",
  listen: "Озвучить",
  pauseAudio: "Пауза",
  resumeAudio: "Продолжить",
  stopListening: "Стоп",
  regenerate: "Повторить",
  retry: "Повторить",
  rename: "Переименовать",
  pin: "Закрепить",
  unpin: "Открепить",
  delete: "Удалить",
  save: "Сохранить",
  cancel: "Отмена",
  disclaimer: "SYNEX AI может ошибаться. Проверяйте важную информацию.",
  profileSettings: "Профиль и настройки",
  freePlan: "FREE Тариф",
  proPlan: "PRO Тариф",
  dailyUsageLabel: "Сообщений сегодня",
  unlimited: "Безлимит",
  imageQuickPrompts: [
    { label: "Описать фото", prompt: "Подробно опишите всё, что изображено на этой картинке." },
    { label: "Распознать текст", prompt: "Извлеките и точно перепишите весь читаемый текст с этого изображения." },
    { label: "Анализ графика / схемы", prompt: "Проанализируйте ключевые данные, тренды и структуру на этом изображении." },
  ],
  limitReachedMessage: "Достигнут дневной лимит для вашего аккаунта.",
  limitImagePerMsgFree: "Тариф FREE поддерживает 1 изображение в сообщении. PRO — до 4 изображений.",
  openPlanSettings: "Тарифы и лимиты",
  adminConsole: "Панель администратора",
  adminDashboard: "Admin Dashboard",
  remainingToday: "осталось сегодня",
  resetsAt: "Следующий сброс",
  signOut: "Выйти",
  verifiedProBadge: "Подтверждённый PRO",
  proRequiresAdminVerification: "Доступ PRO требует подтверждённого статуса подписки от владельца платформы (онлайн-оплата отключена).",
  upgradeProCta: "Перейти на PRO",
  daysUnit: "дней",
  subscriptionExpiresLabel: "Действует до",
  voiceUnsupported: "Распознавание речи не поддерживается в этом браузере. Попробуйте Chrome, Edge или Safari.",
  auth: {
    subtitle: "Войдите или создайте личный аккаунт. Дневные лимиты сообщений, фото и голоса ведутся отдельно для каждого пользователя.",
    signInTab: "Вход",
    registerTab: "Регистрация",
    nameLabel: "Ваше имя",
    emailLabel: "Электронная почта",
    passwordLabel: "Пароль",
    signInBtn: "Войти в SYNEX AI",
    registerBtn: "Создать FREE аккаунт",
    ownerAdminLink: "Панель владельца (Admin)",
    independentQuotaNote: "На тарифе FREE доступно 20 сообщений в день · PRO (200 сообщений/день) на 30 дней.",
  },
  starters: [
    {
      title: "Объяснить сложную тему",
      subtitle: "Понятные ответы на русском, узбекском и английском",
      prompt: "Объясни простыми словами, как обучаются нейросети, на понятном жизненном примере.",
      mode: "text",
    },
    {
      title: "Написать и проверить код",
      subtitle: "Чистые решения на TypeScript, Python или SQL",
      prompt: "Напиши чистую функцию debounce на TypeScript с полной типизацией и примером использования.",
      mode: "text",
    },
    {
      title: "Многоязычный перевод",
      subtitle: "Естественный перевод между узбекским, русским и английским",
      prompt: "Переведи естественно на русский, узбекский и английский: 'Мы рады представить нашу новую платформу на этой неделе.'",
      mode: "text",
    },
    {
      title: "Анализ изображения",
      subtitle: "Загрузите фото, схему или скриншот для разбора",
      prompt: "",
      mode: "image",
    },
  ],
  voiceModal: {
    title: "SYNEX Голос",
    subtitle: "Двустороннее голосовое общение",
    readyToStart: "Готово — нажмите Старт, чтобы начать разговор",
    connecting: "Подключение к голосовому каналу...",
    listening: "Слушаю — говорите свободно",
    paused: "Голосовой диалог на паузе",
    muted: "Микрофон выключен",
    speaking: "SYNEX AI отвечает",
    startCall: "Старт",
    pauseCall: "Пауза",
    resumeCall: "Продолжить",
    endCall: "Завершить",
    mute: "Выкл. микрофон",
    unmute: "Вкл. микрофон",
    retryMic: "Разрешить микрофон",
    permissionTitle: "Нужен доступ к микрофону",
    saveTranscript: "Сохранить в чат",
    voiceSelect: "Голос",
    styleSelect: "Стиль",
    modeLive: "Живой голос",
    modeBrowser: "Голос браузера",
    emptyTranscript: "Говорите на русском, узбекском, английском или другом языке.",
  },
  logoModal: {
    title: "Логотип бренда",
    subtitle: "Загрузите свой логотип вместо временного знака SYNEX AI.",
    dropzone: "Перетащите файл PNG, JPG, SVG или WebP сюда",
    browse: "Выбрать файл",
    resetDefault: "Вернуть временный логотип",
    done: "Готово",
    fileLimit: "Рекомендуется квадратное изображение до 2 МБ",
  },
  settingsModal: {
    title: "Профиль и настройки",
    tabProfile: "Профиль",
    tabSettings: "Настройки",
    tabPlan: "Тарифы FREE и PRO",
    displayName: "Имя",
    email: "Электронная почта",
    customInstructions: "Инструкции для ИИ",
    customInstructionsHint: "Укажите стиль ответов или контекст, который SYNEX AI должен учитывать.",
    brandLogo: "Логотип платформы",
    manageLogo: "Изменить логотип",
    defaultLanguage: "Язык интерфейса",
    aiResponseLanguage: "Язык ответов ИИ",
    aiResponseLanguageHint: "Авторежим подбирает язык под каждое сообщение.",
    voiceEngine: "Движок озвучки",
    engineAuto: "Умный (Браузер + Нейросеть)",
    engineBrowser: "Встроенный голос браузера (Бесплатно)",
    engineNeural: "Нейросеть SYNEX (Живой голос)",
    voicePersona: "Голос нейросети",
    voiceStyle: "Стиль голоса",
    voiceStyles: {
      natural: "Естественный",
      clear: "Чёткий",
      calm: "Спокойный",
      energetic: "Энергичный",
    },
    autoSpeak: "Автоозвучка ответов",
    autoSpeakHint: "Автоматически зачитывать новые ответы ИИ после завершения генерации.",
    responseStyle: "Стиль ответов",
    styleBalanced: "Сбалансированный",
    styleConcise: "Краткий",
    styleDetailed: "Подробный",
    exportChats: "Экспорт чатов (JSON)",
    clearAllChats: "Удалить все чаты",
    currentPlan: "Текущий тариф",
    freeTitle: "SYNEX FREE",
    proTitle: "SYNEX PRO",
    freeDesc: "Ежедневный доступ со стандартными лимитами.",
    proDesc: "Полный безлимитный доступ для работы, кода и голосового общения.",
    switchToFree: "Перейти на FREE",
    switchToPro: "Активировать PRO",
    activeLabel: "Активен",
    noBillingNote: "Переключение тарифа работает локально с бесплатными моделями — оплата и карта не требуются.",
    usageMessages: "Сообщений сегодня",
    usageImages: "Анализов фото сегодня",
    usageVoice: "Голосовых действий сегодня",
    savedCount: "Сохранённых чатов",
    featuresFree: [
      "20 сообщений ИИ в день",
      "5 анализов изображений в день (1 фото/сообщение)",
      "10 голосовых запросов/озвучек в день",
      "До 25 сохранённых диалогов",
      "Узбекский, русский, английский и Авто-язык",
    ],
    featuresPro: [
      "200 сообщений ИИ в день",
      "Безлимитный анализ фото (до 4 фото/сообщение)",
      "Безлимитный голосовой ввод, вывод и живой чат",
      "Безлимитная история и экспорт в JSON",
      "Персональные инструкции для ИИ",
    ],
  },
};

export function getUIStrings(language: LanguageCode): UIStrings {
  if (language === "uz") return UZ_STRINGS;
  if (language === "ru") return RU_STRINGS;
  return EN_STRINGS;
}
