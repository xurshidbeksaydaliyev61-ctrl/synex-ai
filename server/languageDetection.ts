export interface DetectedLanguageInfo {
  code: string;
  label: string;
  script: "latin" | "cyrillic" | "arabic" | "cjk" | "other";
  confident: boolean;
  dominantReason: string;
}

export interface ChatTurnLike {
  role: "user" | "assistant";
  content: string;
}

const UZBEK_LATIN_UNIQUE_RE = /\b[a-z']*(?:o['ʻ‘’]|g['ʻ‘’])[a-z']*\b/i;

const UZBEK_LATIN_WORDS = new Set([
  "salom",
  "assalomu",
  "alaykum",
  "rahmat",
  "raxmat",
  "qanday",
  "qanaqa",
  "qachon",
  "qayerda",
  "qayer",
  "qayerga",
  "qayerdan",
  "nega",
  "nimaga",
  "nima",
  "kim",
  "kimdir",
  "men",
  "menga",
  "mening",
  "sen",
  "senga",
  "siz",
  "sizga",
  "sizning",
  "biz",
  "bizga",
  "bizning",
  "ular",
  "ularga",
  "bilan",
  "uchun",
  "haqida",
  "haqida",
  "kerak",
  "kerakmi",
  "mumkin",
  "mumkinmi",
  "yaxshi",
  "yaxshimi",
  "yomon",
  "yordam",
  "bering",
  "ber",
  "aytib",
  "ayting",
  "tushuntirib",
  "tushuntiring",
  "yozib",
  "yozing",
  "qilib",
  "qiling",
  "qilish",
  "qilaman",
  "qilamiz",
  "bo'ladi",
  "boladi",
  "bo'lgan",
  "bolgan",
  "bo'lsa",
  "bolsa",
  "bo'ldi",
  "bor",
  "bormi",
  "yo'q",
  "yoq",
  "yo'qmi",
  "va",
  "yoki",
  "lekin",
  "ammo",
  "chunki",
  "agar",
  "ham",
  "bu",
  "shu",
  "o'sha",
  "mana",
  "bugun",
  "ertaga",
  "kecha",
  "hozir",
  "endi",
  "qancha",
  "nechta",
  "iltimos",
  "albatta",
  "to'g'ri",
  "togri",
  "xato",
  "savol",
  "javob",
  "dastur",
  "dasturlash",
  "til",
  "tili",
  "tilida",
  "tiliga",
  "o'zbek",
  "ozbek",
  "toshkent",
  "ma'lumot",
  "malumot",
  "misol",
  "misollar",
  "boshqa",
  "katta",
  "kichik",
  "yangi",
  "eski",
  "ko'p",
  "har",
  "bir",
  "ikki",
  "uch",
  "to'rt",
  "besh",
  "ekan",
  "edim",
  "tarjima",
  "qil",
  "ishlaydi",
  "ishlamayapti",
  "xayr",
  "salomat",
  "rahmatli",
  "bilmoqchiman",
  "o'rganish",
  "organish",
  "kerakli",
  "haqiqatan",
  "qaysi",
  "biri",
  "yaxshiroq",
  "farqi",
  "ishlatiladi",
  "yoziladi",
  "qilinadi",
  "tushuntir",
  "ayt",
  "yoz",
  "gapir",
  "bilaman",
  "bilmayman",
  "muammo",
  "yechim",
  "o'rtasidagi",
  "ortasidagi",
]);

const UZBEK_LATIN_SUFFIXES = [
  "yapman",
  "yapsiz",
  "yapti",
  "moqda",
  "digan",
  "larning",
  "lardan",
  "larga",
  "larda",
  "lari",
  "ning",
  "dagi",
  "uchun",
  "chi",
  "lik",
  "lar",
  "dan",
  "miz",
  "siz",
  "gan",
];

const TURKISH_UNIQUE_CHARS_RE = /[ğışçöüĞİŞÇÖÜ]/;

const TURKISH_WORDS = new Set([
  "merhaba",
  "selam",
  "teşekkürler",
  "tesekkurler",
  "teşekkür",
  "ederim",
  "nasıl",
  "nasılsın",
  "nasilsin",
  "nedir",
  "neden",
  "niçin",
  "nerede",
  "kim",
  "ben",
  "bana",
  "benim",
  "sen",
  "sana",
  "biz",
  "bize",
  "siz",
  "size",
  "onlar",
  "ile",
  "için",
  "icin",
  "hakkında",
  "hakkinda",
  "gerek",
  "lazım",
  "lütfen",
  "lutfen",
  "evet",
  "hayır",
  "hayir",
  "tamam",
  "güzel",
  "guzel",
  "yardım",
  "yardim",
  "yapabilir",
  "olur",
  "değil",
  "degil",
  "var",
  "yok",
  "ama",
  "fakat",
  "çünkü",
  "cunku",
  "eğer",
  "eger",
  "veya",
  "daha",
  "çok",
  "cok",
  "bugün",
  "yarın",
  "şimdi",
  "örnek",
  "bilgi",
  "türkçe",
  "turkce",
  "misin",
  "mısın",
  "musun",
  "verir",
  "hazırla",
  "öğrenmek",
  "çalışır",
  "anlat",
  "açıkla",
]);

const ENGLISH_WORDS = new Set([
  "the",
  "is",
  "are",
  "was",
  "were",
  "am",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "can",
  "could",
  "should",
  "may",
  "might",
  "must",
  "what",
  "how",
  "why",
  "when",
  "where",
  "who",
  "which",
  "that",
  "this",
  "these",
  "those",
  "with",
  "for",
  "from",
  "about",
  "into",
  "through",
  "between",
  "and",
  "or",
  "but",
  "if",
  "then",
  "because",
  "not",
  "yes",
  "hello",
  "hi",
  "hey",
  "thanks",
  "thank",
  "please",
  "help",
  "explain",
  "write",
  "create",
  "make",
  "tell",
  "show",
  "give",
  "you",
  "your",
  "my",
  "our",
  "their",
  "they",
  "we",
  "she",
  "it",
  "in",
  "on",
  "at",
  "to",
  "of",
  "by",
  "as",
  "an",
  "more",
  "most",
  "some",
  "any",
  "all",
  "much",
  "many",
  "work",
  "works",
  "does",
  "mean",
  "translate",
  "need",
  "want",
  "learn",
  "today",
  "good",
  "morning",
  "know",
  "think",
  "best",
  "example",
  "problem",
  "solution",
  "he",
  "her",
  "his",
  "him",
  "very",
  "really",
  "between",
  "difference",
]);

const SPANISH_WORDS = new Set([
  "hola",
  "gracias",
  "cómo",
  "como",
  "qué",
  "que",
  "por",
  "para",
  "con",
  "una",
  "los",
  "las",
  "del",
  "está",
  "estás",
  "estoy",
  "puedes",
  "explica",
  "explicar",
  "hacer",
  "sobre",
  "pero",
  "porque",
  "buenos",
  "días",
  "español",
  "buenas",
  "tardes",
]);

const FRENCH_WORDS = new Set([
  "bonjour",
  "salut",
  "merci",
  "comment",
  "pourquoi",
  "avec",
  "pour",
  "dans",
  "les",
  "des",
  "une",
  "est",
  "sont",
  "être",
  "avoir",
  "faire",
  "explique",
  "expliquer",
  "pouvez",
  "français",
  "très",
  "mais",
  "parce",
  "quel",
  "quelle",
  "allez",
  "vous",
]);

const GERMAN_WORDS = new Set([
  "hallo",
  "guten",
  "danke",
  "bitte",
  "wie",
  "was",
  "warum",
  "wann",
  "wo",
  "und",
  "oder",
  "aber",
  "für",
  "mit",
  "von",
  "der",
  "die",
  "das",
  "ein",
  "eine",
  "ist",
  "sind",
  "kann",
  "kannst",
  "erkläre",
  "deutsch",
  "nicht",
  "auch",
  "geht",
  "mir",
]);

const PORTUGUESE_WORDS = new Set([
  "olá",
  "ola",
  "obrigado",
  "obrigada",
  "como",
  "por",
  "para",
  "com",
  "não",
  "nao",
  "sim",
  "você",
  "voce",
  "está",
  "fazer",
  "sobre",
  "português",
  "portugues",
  "mais",
  "muito",
  "isso",
  "porque",
  "tudo",
  "bem",
]);

const UZBEK_CYRILLIC_WORDS = new Set([
  "салом",
  "ассалому",
  "алайкум",
  "рахмат",
  "раҳмат",
  "қандай",
  "кандай",
  "нима",
  "учун",
  "билан",
  "керак",
  "ёрдам",
  "менга",
  "сизга",
  "бугун",
  "яхши",
  "ҳақида",
  "хакида",
  "бораман",
  "қилиш",
  "килиш",
  "бўлади",
  "булади",
  "йўқ",
  "йук",
  "мен",
  "сиз",
  "биз",
  "тушунтириб",
  "беринг",
]);

function stripCodeAndUrls(raw: string): string {
  const withoutBlocks = raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/gi, " ");
  return withoutBlocks.trim() ? withoutBlocks : raw;
}

function tokenizeLatinWords(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/[ʻ‘’`]/g, "'");
  const matches = normalized.match(/[a-zà-öø-ÿğışçüİ'’-]+/gi) ?? [];
  return matches
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length > 0);
}

function tokenizeCyrillicWords(text: string): string[] {
  const matches = text.toLowerCase().match(/[\u0400-\u04FF]+/g) ?? [];
  return matches.filter((w) => w.length > 0);
}

export function detectDominantLanguage(
  rawText: string,
  history?: ChatTurnLike[]
): DetectedLanguageInfo {
  const trimmed = (rawText || "").trim();
  const cleaned = stripCodeAndUrls(trimmed);

  const latinChars = (cleaned.match(/[A-Za-zÀ-ÖØ-öø-ÿğışçöüĞİŞÇÖÜ]/g) ?? []).length;
  const cyrillicChars = (cleaned.match(/[\u0400-\u04FF]/g) ?? []).length;
  const arabicChars = (cleaned.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) ?? []).length;
  const hangulChars = (cleaned.match(/[\uAC00-\uD7AF\u1100-\u11FF]/g) ?? []).length;
  const kanaChars = (cleaned.match(/[\u3040-\u30FF]/g) ?? []).length;
  const hanChars = (cleaned.match(/[\u4E00-\u9FFF]/g) ?? []).length;
  const devanagariChars = (cleaned.match(/[\u0900-\u097F]/g) ?? []).length;
  const hebrewChars = (cleaned.match(/[\u0590-\u05FF]/g) ?? []).length;
  const georgianChars = (cleaned.match(/[\u10A0-\u10FF]/g) ?? []).length;
  const thaiChars = (cleaned.match(/[\u0E00-\u0E7F]/g) ?? []).length;

  const totalLetters =
    latinChars +
    cyrillicChars +
    arabicChars +
    hangulChars +
    kanaChars +
    hanChars +
    devanagariChars +
    hebrewChars +
    georgianChars +
    thaiChars;

  // If the current message has virtually no letters (e.g. only image, emoji, or numbers),
  // look at the most recent previous user message that contained readable text.
  if (totalLetters < 2 && history && history.length > 1) {
    for (let i = history.length - 2; i >= 0; i--) {
      if (history[i].role === "user" && history[i].content?.trim()) {
        const prevDetected = detectDominantLanguage(history[i].content);
        if (prevDetected.confident) {
          return {
            ...prevDetected,
            dominantReason: `inherited from previous user turn (${prevDetected.label})`,
          };
        }
      }
    }
  }

  // Non-Latin script dominance checks
  const nonLatinBuckets = [
    { key: "arabic", count: arabicChars },
    { key: "cyrillic", count: cyrillicChars },
    { key: "hangul", count: hangulChars },
    { key: "japanese", count: kanaChars > 0 ? kanaChars + hanChars : 0 },
    { key: "han", count: kanaChars === 0 ? hanChars : 0 },
    { key: "devanagari", count: devanagariChars },
    { key: "hebrew", count: hebrewChars },
    { key: "georgian", count: georgianChars },
    { key: "thai", count: thaiChars },
  ].sort((a, b) => b.count - a.count);

  const topNonLatin = nonLatinBuckets[0];
  if (topNonLatin && topNonLatin.count > 0 && topNonLatin.count >= latinChars * 0.6) {
    if (topNonLatin.key === "arabic") {
      if (/[پچژگ]/.test(cleaned)) {
        return {
          code: "fa",
          label: "Persian",
          script: "arabic",
          confident: true,
          dominantReason: "Persian characters dominate the message",
        };
      }
      return {
        code: "ar",
        label: "Arabic",
        script: "arabic",
        confident: true,
        dominantReason: "Arabic script dominates the message",
      };
    }

    if (topNonLatin.key === "cyrillic") {
      const cyrWords = tokenizeCyrillicWords(cleaned);
      const hasUzOnlyLetters = /[ўҳ]/i.test(cleaned);
      const hasUzLetters = /[ўқғҳ]/i.test(cleaned);
      const hasKkLetters = /[әіңүұөһ]/i.test(cleaned);
      const hasUkLetters = /[єіїґ]/i.test(cleaned);
      const uzCyrWordHits = cyrWords.filter((w) => UZBEK_CYRILLIC_WORDS.has(w)).length;

      if (hasKkLetters && !hasUzOnlyLetters && uzCyrWordHits === 0) {
        return {
          code: "kk",
          label: "Kazakh",
          script: "cyrillic",
          confident: true,
          dominantReason: "Kazakh Cyrillic script dominates the message",
        };
      }
      if (hasUkLetters && !hasKkLetters) {
        return {
          code: "uk",
          label: "Ukrainian",
          script: "cyrillic",
          confident: true,
          dominantReason: "Ukrainian Cyrillic script dominates the message",
        };
      }
      if (hasUzLetters || uzCyrWordHits >= 2 || (uzCyrWordHits >= 1 && cyrWords.length <= 4)) {
        return {
          code: "uz-Cyrl",
          label: "Uzbek (Cyrillic script)",
          script: "cyrillic",
          confident: true,
          dominantReason: "Uzbek Cyrillic words/characters dominate the message",
        };
      }
      return {
        code: "ru",
        label: "Russian",
        script: "cyrillic",
        confident: true,
        dominantReason: "Russian Cyrillic script dominates the message",
      };
    }

    if (topNonLatin.key === "hangul") {
      return {
        code: "ko",
        label: "Korean",
        script: "cjk",
        confident: true,
        dominantReason: "Korean Hangul script dominates the message",
      };
    }
    if (topNonLatin.key === "japanese") {
      return {
        code: "ja",
        label: "Japanese",
        script: "cjk",
        confident: true,
        dominantReason: "Japanese script dominates the message",
      };
    }
    if (topNonLatin.key === "han") {
      return {
        code: "zh",
        label: "Chinese",
        script: "cjk",
        confident: true,
        dominantReason: "Chinese characters dominate the message",
      };
    }
    if (topNonLatin.key === "devanagari") {
      return {
        code: "hi",
        label: "Hindi",
        script: "other",
        confident: true,
        dominantReason: "Devanagari script dominates the message",
      };
    }
    if (topNonLatin.key === "hebrew") {
      return {
        code: "he",
        label: "Hebrew",
        script: "other",
        confident: true,
        dominantReason: "Hebrew script dominates the message",
      };
    }
    if (topNonLatin.key === "georgian") {
      return {
        code: "ka",
        label: "Georgian",
        script: "other",
        confident: true,
        dominantReason: "Georgian script dominates the message",
      };
    }
    if (topNonLatin.key === "thai") {
      return {
        code: "th",
        label: "Thai",
        script: "other",
        confident: true,
        dominantReason: "Thai script dominates the message",
      };
    }
  }

  // Latin script scoring
  const words = tokenizeLatinWords(cleaned);
  if (words.length === 0) {
    return {
      code: "auto",
      label: "the user's language",
      script: "latin",
      confident: false,
      dominantReason: "no lexical tokens detected",
    };
  }

  const scores: Record<string, number> = {
    uz: 0,
    tr: 0,
    en: 0,
    es: 0,
    fr: 0,
    de: 0,
    pt: 0,
  };

  if (TURKISH_UNIQUE_CHARS_RE.test(cleaned)) {
    const trCharHits = (cleaned.match(/[ğışçöüĞİŞÇÖÜ]/g) ?? []).length;
    scores.tr += trCharHits * 3;
  }

  if (/[¿¡ñ]/.test(cleaned)) scores.es += 6;
  if (/[ßä]/.test(cleaned)) scores.de += 5;
  if (/[çàéèêëîïôùûœ]/i.test(cleaned) && !TURKISH_UNIQUE_CHARS_RE.test(cleaned)) {
    scores.fr += 2;
  }
  if (/[ãõ]/.test(cleaned)) scores.pt += 5;

  for (const w of words) {
    if (UZBEK_LATIN_WORDS.has(w)) {
      scores.uz += 3;
    } else if (UZBEK_LATIN_UNIQUE_RE.test(w)) {
      scores.uz += 4;
    } else if (w.length >= 5 && !ENGLISH_WORDS.has(w)) {
      for (const suf of UZBEK_LATIN_SUFFIXES) {
        if (w.endsWith(suf) && w.length - suf.length >= 2) {
          scores.uz += 1.5;
          break;
        }
      }
    }

    if (TURKISH_WORDS.has(w)) scores.tr += 3;
    if (ENGLISH_WORDS.has(w)) scores.en += 2.5;
    if (SPANISH_WORDS.has(w)) scores.es += 2.8;
    if (FRENCH_WORDS.has(w)) scores.fr += 2.8;
    if (GERMAN_WORDS.has(w)) scores.de += 2.8;
    if (PORTUGUESE_WORDS.has(w)) scores.pt += 2.8;
  }

  // Disambiguate English vs Uzbek when both have common words (e.g. "i" or "a" vs "va")
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [bestCode, bestScore] = ranked[0];
  const [, secondScore] = ranked[1];

  const LABELS: Record<string, string> = {
    uz: "Uzbek (Latin script)",
    tr: "Turkish",
    en: "English",
    es: "Spanish",
    fr: "French",
    de: "German",
    pt: "Portuguese",
  };

  if (bestScore >= 2.5 && bestScore > secondScore) {
    return {
      code: bestCode,
      label: LABELS[bestCode] ?? bestCode,
      script: "latin",
      confident: true,
      dominantReason: `${LABELS[bestCode]} signals dominate (${bestScore.toFixed(1)} vs ${secondScore.toFixed(1)})`,
    };
  }

  // Fallback for very short 1-word English greetings or unambiguous short queries
  if (bestScore >= 2 && bestScore === secondScore && scores.en >= 2) {
    return {
      code: "en",
      label: "English",
      script: "latin",
      confident: false,
      dominantReason: "close Latin tie; deferring to model auto-detection",
    };
  }

  return {
    code: "auto",
    label: "the user's language",
    script: "latin",
    confident: false,
    dominantReason: "ambiguous or unsupported Latin language; model will auto-detect",
  };
}

export function detectConversationLanguageSwitch(
  history: ChatTurnLike[],
  currentDetected: DetectedLanguageInfo
): boolean {
  if (!currentDetected.confident || history.length < 2) return false;
  const currentFamily = currentDetected.code.split("-")[0];
  for (let i = history.length - 2; i >= 0; i--) {
    const turn = history[i];
    if (turn.role !== "user" || !turn.content?.trim()) continue;
    const prev = detectDominantLanguage(turn.content);
    if (prev.confident) {
      return prev.code.split("-")[0] !== currentFamily;
    }
  }
  return false;
}
