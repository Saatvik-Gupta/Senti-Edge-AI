// Multilingual sentence & word tokenisation.
// Unicode properties (\p{L} letters + \p{M} combining marks) keep Indic words with
// matras / virama intact (e.g. "हिंदी", "ગુજરાતી"). Subword tokenisation for the
// transformer models happens later in Module 2 with the Hugging Face tokenizer.

// Sentence enders: . ! ? plus Devanagari danda (।) and double danda (॥).
const SENT_SPLIT = /(?<=[.!?।॥])\s+|\n+/u;
const WORD = /[\p{L}\p{M}\p{N}]+(?:['\-][\p{L}\p{M}\p{N}]+)*/gu;
const MIN_SENT_CHARS = 3;

export const splitSentences = (text) =>
  text.split(SENT_SPLIT).map((s) => s.trim()).filter((s) => s.length >= MIN_SENT_CHARS);

export const tokenizeWords = (text) => text.match(WORD) || [];
