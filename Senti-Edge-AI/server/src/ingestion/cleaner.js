// Text cleaning & normalisation that is safe for Indic scripts.

// Zero-width chars to drop. ZWJ (U+200D) and ZWNJ (U+200C) are KEPT: they change
// conjunct rendering / meaning in Devanagari, Gujarati and other Indic scripts.
const ZERO_WIDTH = /[​⁠﻿­]/g;
const CONTROL = /[^\P{Cc}\n\t]/gu;
const URL_RE = /https?:\/\/\S+|www\.\S+/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const HTML_TAG = /<[^>]{1,200}>/g;
const HTML_ENTITY = /&(?:[a-z]+|#\d+);/gi;
const MULTI_SPACE = /[ \t ]+/g;
const MULTI_NEWLINE = /\n{3,}/g;
const REPEAT_PUNCT = /([!?.।,])\1{2,}/g;
const SENT_END = /[.!?।॥:"')\]]$/u;
// Media duration labels on news sites, e.g. "अवधि 20,12", "વેળ 3:05", "Duration 1:20".
const DURATION = /,?\s*(?:अवधि|અવધિ|वेळ|সময়|Duration)\s*\d{1,2}[,:]\d{2}/giu;

const QUOTES = { '“': '"', '”': '"', '„': '"', '‘': "'", '’': "'", '‚': "'", '–': '-', '—': '-', '…': '...' };
const QUOTE_RE = new RegExp(`[${Object.keys(QUOTES).join('')}]`, 'g');

// Common web boilerplate lines (English + Hindi) that survive extraction.
// (\b doesn't work for Devanagari in JS, so a lookahead on whitespace/end is used.)
const BOILERPLATE =
  /^(?:share(?: this)?|read more|click here|subscribe|advertisement|follow us|all rights reserved|cookies?|accept cookies|sign in|log in|skip to (?:main )?content|और पढ़ें|यह भी पढ़ें|विज्ञापन|शेयर करें|सामग्री को स्किप करें)(?=\s|$|[:.!,-]).*$/gimu;

/** Short line without sentence punctuation, e.g. a navigation item. */
const isMenuLike = (line) => {
  const n = line.split(' ').filter(Boolean).length;
  return n > 0 && n <= 3 && !SENT_END.test(line);
};

/** Remove runs of >= minRun consecutive menu-like lines (navigation bars).
 *  A single short line (e.g. a heading) is kept. */
function dropMenuRuns(lines, minRun = 3) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    if (isMenuLike(lines[i])) {
      let j = i;
      while (j < lines.length && (isMenuLike(lines[j]) || !lines[j])) j++;
      const run = lines.slice(i, j);
      if (run.filter(Boolean).length < minRun) out.push(...run);
      i = j;
    } else {
      out.push(lines[i++]);
    }
  }
  return out;
}

export function cleanText(text) {
  let t = text.normalize('NFC');
  t = t
    .replace(HTML_TAG, ' ')
    .replace(HTML_ENTITY, ' ')
    .replace(ZERO_WIDTH, '')
    .replace(CONTROL, ' ')
    .replace(URL_RE, ' ')
    .replace(EMAIL, ' ')
    .replace(QUOTE_RE, (c) => QUOTES[c])
    .replace(REPEAT_PUNCT, '$1')
    .replace(DURATION, '')
    .replace(BOILERPLATE, '');

  const seen = new Set();
  const lines = [];
  for (let line of t.split('\n')) {
    line = line.replace(MULTI_SPACE, ' ').trim();
    if (line && seen.has(line)) continue; // drop repeated lines within a page
    if (line) seen.add(line);
    lines.push(line);
  }
  return dropMenuRuns(lines).join('\n').replace(MULTI_NEWLINE, '\n\n').trim();
}
