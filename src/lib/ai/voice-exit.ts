/**
 * Context-aware natural voice exit intent detection for CARBONA Voice Chat.
 *
 * Distinguishes genuine farewell / exit / switch-to-text commands from
 * greetings or conversational uses of "سلام" (e.g., "السلام عليكم", "وعليكم السلام").
 */

const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const PUNCTUATION = /[.,!?؟،؛:"'()[\]{}<>«»ـ…\-_/\\]+/g;

export function normalizeVoiceCommand(input: string): string {
  return input
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Greetings and common Arabic phrases containing "سلام" that must NOT trigger exit.
 */
const NON_EXIT_PHRASES = [
  "السلام عليكم",
  "عليكم السلام",
  "وعليكم السلام",
  "سلام عليكم",
  "يا سلام",
  "الف سلامه",
  "سلامتك",
  "سلامات",
  "بسلامه",
  "بالسلامه",
  "سلامه",
  "اهلا وسهلا",
  "صباح الخير",
  "مساء الخير",
  "ازيك",
  "عامل ايه",
].map(normalizeVoiceCommand);

/**
 * Standalone or short farewell phrases (normalized) that clearly mean "end the conversation".
 */
const STANDALONE_FAREWELLS = new Set(
  [
    "سلام",
    "يلا سلام",
    "سلام يلا",
    "خلاص سلام",
    "تمام سلام",
    "شكرا سلام",
    "اوكي سلام",
    "مع السلامه",
    "يلا مع السلامه",
    "باي",
    "باي باي",
    "يلا باي",
    "تمام باي",
    "شكرا باي",
    "تصبح علي خير",
    "اشوفك بعدين",
    "bye",
    "bye bye",
    "goodbye",
    "good bye",
    "ok bye",
    "okay bye",
    "thanks bye",
    "thank you bye",
    "see you",
    "see ya",
    "see you later",
    "cya",
  ].map(normalizeVoiceCommand),
);

/**
 * Explicit Arabic and English commands to close voice mode or return to text chat.
 */
const EXPLICIT_EXIT_PATTERNS: RegExp[] = [
  // Arabic: close / stop / end / exit voice chat / mode / session
  /^(?:تمام |خلاص |يلا |لو سمحت |من فضلك |ممكن )?(?:اقفل|قفل|وقف|اوقف|انهي|انه|انهاء|سكر|غلق|اطفي|اطلع من|اخرج من|خروج من)\s+(?:لي\s+)?(?:الشات|المحادثه|الوضع|المود|الجلسه|المساعد|الوضع الصوتي|المحادثه الصوتيه|الشات الصوتي)(?:\s+(?:الصوتي|الصوتيه|الصوت|فويس))?(?:\s+(?:دلوقتي|خلاص|يا كربونه|كربونه))?$/,
  // Arabic: switch / return to normal / text chat
  /^(?:تمام |خلاص |يلا |لو سمحت |من فضلك |ممكن )?(?:ارجع|الرجوع|حول|بدل|روح|انقل|انتقل)\s+(?:(?:لي|ل|الي|علي)\s+)?(?:ال|لل)?(?:شات|محادثه|كتابه|وضع|نمط)(?:\s+(?:العادي|النصي|المكتوب|بالكتابه|تكست))?(?:\s+(?:يا كربونه|كربونه))?$/,
  // Arabic trailing farewell with short polite prefix (e.g. "تمام شكرا يلا سلام")
  /^(?:تمام|شكرا|متشكر|طيب|اوكي|خلاص|حاضر)(?:\s+(?:تمام|شكرا|متشكر|طيب|اوكي|خلاص|جدا|ليك|يا كربونه|كربونه))*\s+(?:يلا\s+سلام|مع\s+السلامه|سلام|باي|باي\s+باي)$/,
  // English: exit / close / end / stop / quit / leave voice chat/mode/session
  /^(?:please\s+|ok\s+|okay\s+|thanks\s+)?(?:exit|close|end|stop|quit|leave|turn off|shut down)\s+(?:the\s+|this\s+)?voice(?:\s+(?:chat|mode|assistant|session|call))?(?:\s+(?:please|now|carbona))?$/,
  // English: back / return / switch to text / normal / regular chat
  /^(?:please\s+|ok\s+|okay\s+|thanks\s+)?(?:go\s+back|back|return|switch)\s+to\s+(?:the\s+)?(?:text|normal|regular|typed|chat)(?:\s+(?:chat|mode))?(?:\s+(?:please|now|carbona))?$/,
];

/**
 * Returns true only when the utterance is genuinely asking to exit voice mode,
 * end the voice conversation, or return to normal text chat.
 */
export function isVoiceExitCommand(rawText: string): boolean {
  const normalized = normalizeVoiceCommand(rawText);
  if (!normalized) return false;

  // Exact standalone farewells ("سلام", "يلا سلام", "مع السلامة", "goodbye", etc.)
  if (STANDALONE_FAREWELLS.has(normalized)) {
    return true;
  }

  // Never treat greetings or health/well-wishing expressions as exit commands.
  for (const phrase of NON_EXIT_PHRASES) {
    if (normalized === phrase || normalized.startsWith(`${phrase} `) || normalized.includes(phrase)) {
      return false;
    }
  }

  // Explicit Arabic / English voice exit or switch-to-text patterns
  for (const pattern of EXPLICIT_EXIT_PATTERNS) {
    if (pattern.test(normalized)) {
      return true;
    }
  }

  return false;
}
