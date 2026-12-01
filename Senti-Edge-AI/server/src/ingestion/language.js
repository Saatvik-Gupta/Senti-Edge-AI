// Language detection: Unicode-script analysis + franc (n-gram classifier).
// Script analysis is reliable for most Indic languages (each has its own script);
// franc disambiguates languages sharing a script, e.g. Hindi vs Marathi (Devanagari).
import { francAll } from 'franc';

const SCRIPT_RANGES = [
  ['Devanagari', 0x0900, 0x097f],
  ['Bengali', 0x0980, 0x09ff],
  ['Gurmukhi', 0x0a00, 0x0a7f],
  ['Gujarati', 0x0a80, 0x0aff],
  ['Odia', 0x0b00, 0x0b7f],
  ['Tamil', 0x0b80, 0x0bff],
  ['Telugu', 0x0c00, 0x0c7f],
  ['Kannada', 0x0c80, 0x0cff],
  ['Malayalam', 0x0d00, 0x0d7f],
  ['Arabic', 0x0600, 0x06ff], // Urdu
  ['Latin', 0x0041, 0x024f],
];

// Scripts that map to exactly one language in our scope.
const SCRIPT_TO_LANG = { Gujarati: 'gu', Gurmukhi: 'pa', Odia: 'or', Tamil: 'ta', Telugu: 'te', Kannada: 'kn', Malayalam: 'ml' };

// franc candidates (ISO 639-3) per shared script, and mapping to ISO 639-1.
const CANDIDATES = {
  Devanagari: ['hin', 'mar', 'nep', 'san'],
  Bengali: ['ben', 'asm'],
  Arabic: ['urd', 'arb', 'pes'],
  Latin: ['eng', 'fra', 'deu', 'spa', 'por', 'ita', 'nld', 'ind', 'tur', 'vie', 'pol', 'swe'],
};
const ISO1 = {
  hin: 'hi', mar: 'mr', nep: 'ne', san: 'sa', ben: 'bn', asm: 'as', urd: 'ur', arb: 'ar', pes: 'fa',
  eng: 'en', fra: 'fr', deu: 'de', spa: 'es', por: 'pt', ita: 'it', nld: 'nl', ind: 'id', tur: 'tr',
  vie: 'vi', pol: 'pl', swe: 'sv',
};
const DEFAULT_FOR_SCRIPT = { Devanagari: 'hi', Bengali: 'bn', Arabic: 'ur', Latin: 'en' };

const round = (x, d = 4) => Math.round(x * 10 ** d) / 10 ** d;

export function scriptDistribution(text) {
  const counts = {};
  let total = 0;
  for (const ch of text) {
    if (!/\p{L}|\p{M}/u.test(ch)) continue;
    const cp = ch.codePointAt(0);
    const hit = SCRIPT_RANGES.find(([, lo, hi]) => cp >= lo && cp <= hi);
    const name = hit ? hit[0] : 'Other';
    counts[name] = (counts[name] || 0) + 1;
    total++;
  }
  return Object.fromEntries(
    Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round(v / total)]),
  );
}

export function detectLanguage(text) {
  const dist = scriptDistribution(text);
  const entries = Object.entries(dist);
  if (!entries.length) return { language: 'unknown', confidence: 0, script: 'unknown', scriptDistribution: {} };
  const [script, share] = entries[0];

  if (SCRIPT_TO_LANG[script]) {
    return { language: SCRIPT_TO_LANG[script], confidence: round(share), script, scriptDistribution: dist };
  }

  const only = CANDIDATES[script];
  if (!only) return { language: 'unknown', confidence: 0, script, scriptDistribution: dist };

  // Sentence-level voting: classify each chunk separately, weight by its length.
  // Confidence = script purity x share of text agreeing with the winning language.
  const votes = {};
  let totalWeight = 0;
  for (const chunk of chunks(text)) {
    const [top] = francAll(chunk, { only, minLength: 10 });
    if (!top || top[0] === 'und') continue;
    votes[top[0]] = (votes[top[0]] || 0) + chunk.length;
    totalWeight += chunk.length;
  }
  if (!totalWeight) {
    return { language: DEFAULT_FOR_SCRIPT[script], confidence: round(0.5 * share), script, scriptDistribution: dist };
  }
  const [winner, weight] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  return {
    language: ISO1[winner] || winner,
    confidence: round(share * (weight / totalWeight)),
    script,
    scriptDistribution: dist,
  };
}

/** Sentence-ish chunks of >= 25 chars (short ones merged), capped for speed. */
function chunks(text, maxChunks = 60) {
  const out = [];
  let buf = '';
  for (const part of text.split(/(?<=[.!?।॥])\s+|\n+/u)) {
    buf = buf ? `${buf} ${part}` : part;
    if (buf.length >= 25) {
      out.push(buf);
      buf = '';
      if (out.length >= maxChunks) break;
    }
  }
  if (buf.length >= 10 && out.length < maxChunks) out.push(buf);
  return out;
}
