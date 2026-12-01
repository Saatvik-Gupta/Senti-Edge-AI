// Named Entity Recognition: routes each sentence to the Indic (MuRIL) or Latin (mBERT)
// model by script, rebuilds entities from BIO-tagged word pieces, and merges mentions.
import { getModel } from './models.js';
import { isStopword } from './stopwords.js';

const TYPES = new Set(['PER', 'ORG', 'LOC']);
// Indic model scores run lower than the Latin one for equally good predictions.
const MIN_SCORE = { nerIndic: 0.5, nerLatin: 0.7 };
const MAX_SUFFIX = 5; // code points; covers case markers like "માં", "तील", "ের"
const INDIC = /[ऀ-෿]/g; // Devanagari ... Malayalam
const LETTER = /\p{L}/gu;
const EDGE_PUNCT = /^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu;

const isIndic = (s) => (s.match(INDIC)?.length || 0) > (s.match(LETTER)?.length || 1) * 0.4;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u;

/**
 * Tokens lose the original spacing ("U . S", "Bengal uru"), so recover the entity as it
 * is written in the sentence, widened to whole words so it never stops mid-word.
 */
function restoreText(pieces, sentence) {
  const fallback = pieces.join(' ');
  const m = sentence.match(new RegExp(pieces.map(escapeRe).join('\\s*'), 'u'));
  if (!m) return fallback;
  const chars = [...sentence];
  let start = [...sentence.slice(0, m.index)].length;
  let end = start + [...m[0]].length;
  while (start > 0 && WORD_CHAR.test(chars[start - 1])) start--;
  while (end < chars.length && WORD_CHAR.test(chars[end])) end++;
  return chars.slice(start, end).join('');
}

/** Turn token-level BIO predictions into entity spans. */
function aggregate(tokens, sentence, minScore) {
  const out = [];
  let cur = null;
  let prev = -2;
  for (const t of [...tokens].sort((a, b) => a.index - b.index)) {
    const [bio, type] = t.entity.split('-');
    const cont = t.word.startsWith('##');
    const piece = cont ? t.word.slice(2) : t.word;
    const adjacent = t.index === prev + 1;
    if (cur && adjacent && (cont || (bio === 'I' && type === cur.type))) {
      cur.pieces.push(piece);
      cur.scores.push(t.score);
    } else if (!cont) {
      if (cur) out.push(cur);
      cur = { type, pieces: [piece], scores: [t.score] };
    }
    prev = t.index;
  }
  if (cur) out.push(cur);
  return out
    .map((e) => ({ type: e.type, text: restoreText(e.pieces, sentence).replace(EDGE_PUNCT, '').trim(), score: mean(e.scores) }))
    .filter((e) => TYPES.has(e.type) && e.score >= minScore && [...e.text].length >= 2);
}

const LATIN_WORD = /[A-Za-z][A-Za-z0-9+#]*/g;
const MAX_TERMS = 15;
const MAX_BARE_RATIO = 3;
const isAcronymOrCamel = (w) => /^[A-Z][A-Z0-9+#]+$/.test(w) || /^[A-Z][a-z0-9]+[A-Z]/.test(w);
const TERM_SCORE = 0.6; // rule-based, so reported below the models' usual confidence

/**
 * The NER models only know people, organisations and locations, so pages about
 * technology or education ("HTML", "Python") come out nearly empty. This adds those as
 * TERM entities: Latin-script words repeated in the page that are acronyms, CamelCase, or
 * capitalised right after a lowercase word (so not a Title Case heading) and never written
 * in lowercase. It can't work for Indic
 * scripts, which have no capital letters.
 */
function extractTerms(sentences, entities) {
  const seen = new Map();
  const lower = new Set();
  sentences.forEach((s, i) => {
    let previous = null;
    const words = [...s.matchAll(LATIN_WORD)].map((m) => m[0]);
    const inList = words.filter(isAcronymOrCamel).length >= 2;
    for (const word of words) {
      if (word === word.toLowerCase()) lower.add(word);
      const t = seen.get(word) || { text: word, count: 0, mid: 0, sentences: new Set() };
      t.count++;
      if (inList) t.listed = true;
      if (previous && previous === previous.toLowerCase()) t.mid++;
      t.sentences.add(i);
      seen.set(word, t);
      previous = word;
    }
  });
  const known = new Set(entities.flatMap((e) => keyOf(e.text).split(' ')));
  return [...seen.values()]
    .filter((t) => {
      const w = t.text;
      if (t.count < 2 || w.length < 2 || !/^[A-Z]/.test(w) || isStopword(w) || known.has(w.toLowerCase())) return false;
      if (isAcronymOrCamel(w)) return true; // HTML, JavaScript
      return (t.mid >= 2 || t.listed) && !lower.has(w.toLowerCase()); // Python, but not Learn / learn
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_TERMS)
    .map((t) => ({ text: t.text, type: 'TERM', mentions: t.count, score: TERM_SCORE, sentences: [...t.sentences] }));
}

const keyOf = (text) => text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');

/**
 * @param {string[]} sentences
 * @returns {Promise<{entities: object[], perSentence: object[][], modelsUsed: string[]}>}
 */
export async function extractEntities(sentences) {
  const groups = { nerIndic: [], nerLatin: [] };
  sentences.forEach((s, i) => groups[isIndic(s) ? 'nerIndic' : 'nerLatin'].push(i));

  const perSentence = sentences.map(() => []);
  const modelsUsed = [];
  for (const [key, idxs] of Object.entries(groups)) {
    if (!idxs.length) continue;
    modelsUsed.push(key);
    const ner = await getModel(key);
    for (const i of idxs) {
      const sentence = sentences[i].slice(0, 600);
      perSentence[i] = aggregate(await ner(sentence), sentence, MIN_SCORE[key]);
    }
  }

  // ---- merge mentions across the document ----
  const byKey = new Map();
  perSentence.forEach((ents, sIdx) => {
    for (const e of ents) {
      const k = keyOf(e.text);
      if (!byKey.has(k)) byKey.set(k, { text: e.text, types: {}, scores: [], sentences: new Set() });
      const agg = byKey.get(k);
      agg.types[e.type] = (agg.types[e.type] || 0) + 1;
      agg.scores.push(e.score);
      agg.sentences.add(sIdx);
    }
  });

  let entities = [...byKey.values()].map((a) => ({
    text: a.text,
    type: Object.entries(a.types).sort((x, y) => y[1] - x[1])[0][0],
    mentions: a.scores.length,
    score: Math.round(mean(a.scores) * 1000) / 1000,
    sentences: [...a.sentences].sort((x, y) => x - y),
  }));

  // Merge inflected forms into their stem: Gujarati / Marathi / Bengali attach case
  // markers to the noun ("ગુજરાતમાં" = in Gujarat, "मुंबईतील" = of Mumbai).
  const byText = new Map(entities.map((e) => [keyOf(e.text), e]));
  entities = entities.filter((e) => {
    const k = keyOf(e.text);
    for (let cut = 1; cut <= MAX_SUFFIX && cut < [...k].length - 1; cut++) {
      const stem = byText.get([...k].slice(0, -cut).join(''));
      if (stem && stem !== e && stem.type === e.type) {
        stem.mentions += e.mentions;
        stem.sentences = [...new Set([...stem.sentences, ...e.sentences])].sort((x, y) => x - y);
        return false;
      }
    }
    return true;
  });

  // Merge a single-word person name into the unique full name ending with it ("Modi" -> "Narendra Modi").
  const fullNames = entities.filter((e) => e.type === 'PER' && e.text.includes(' '));
  entities = entities.filter((e) => {
    if (e.type !== 'PER' || e.text.includes(' ')) return true;
    const matches = fullNames.filter((f) => keyOf(f.text).split(' ').at(-1) === keyOf(e.text));
    if (matches.length !== 1 || matches[0].sentences[0] > e.sentences[0] || e.mentions > matches[0].mentions * MAX_BARE_RATIO) return true;
    const f = matches[0];
    f.mentions += e.mentions;
    f.sentences = [...new Set([...f.sentences, ...e.sentences])].sort((x, y) => x - y);
    return false;
  });

  entities.push(...extractTerms(sentences, entities));
  entities.sort((a, b) => b.mentions - a.mentions || b.score - a.score);
  return { entities, perSentence, modelsUsed };
}
