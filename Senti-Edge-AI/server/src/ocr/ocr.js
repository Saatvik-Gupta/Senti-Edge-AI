// Reads text (and any web addresses) from a photo or screenshot, using Tesseract OCR.
// The image is only held in memory while it's read; nothing is saved. Language data is
// downloaded once per language into server/models/tessdata, like the AI models.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createWorker } from 'tesseract.js';

const CACHE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../models/tessdata');

// App language codes -> Tesseract language data.
export const OCR_LANGUAGES = {
  en: 'eng', hi: 'hin', mr: 'mar', gu: 'guj', bn: 'ben', pa: 'pan', ta: 'tam', te: 'tel', kn: 'kan', ml: 'mal', ur: 'urd',
};
const MAX_WORKERS = 2; // each set of languages keeps one reader in memory

const workers = new Map(); // "eng+hin" -> Promise<worker>

function workerFor(langs) {
  const key = [...langs].sort().join('+');
  if (!workers.has(key)) {
    if (workers.size >= MAX_WORKERS) {
      const [oldKey, old] = workers.entries().next().value;
      workers.delete(oldKey);
      old.then((w) => w.terminate()).catch(() => {});
    }
    const p = createWorker(langs, 1, { cachePath: CACHE }).catch((err) => {
      workers.delete(key);
      throw err;
    });
    workers.set(key, p);
  }
  return workers.get(key);
}

// Common web endings, so ordinary words with a dot ("e.g", "Rs.500") aren't taken as sites.
const TLD = '(?:com|in|org|net|gov|edu|co|io|info|news|ac|nic|res|int|uk|us|me|tv|ai|app|dev|live|online|site|tech|blog)';
const URL_RE = new RegExp(`(?<![@\\w.])((?:https?:\\/\\/)?(?:www\\.)?[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.${TLD}(?:\\.[a-z]{2})?)(\\/[^\\s"'<>()\\[\\]{}]*)?(?![\\w@])`, 'gi');

/** Web addresses in OCR text, repaired for typical OCR slips and made into full URLs. */
export function findUrls(text) {
  const cleaned = text
    // "https: //", "http :/ /" -> "https://"
    .replace(/h\s*t\s*t\s*p\s*(s?)\s*:\s*\/\s*\//gi, (_, s) => `http${s}://`)
    // "www .bbc. com" -> "www.bbc.com": only after "www" or before a lowercase web ending,
    // so the end of a sentence ("…/india. Also") is never glued onto an address.
    .replace(/\bwww\s*\.\s*/gi, 'www.')
    // (Short endings like "in", "me", "us" are also ordinary words, so they aren't joined.)
    .replace(/([a-z0-9])[ \t]*\.[ \t]*(?=(?:com|org|net|gov|edu|info|news|nic)(?![a-z0-9-]))/g, '$1.');
  const seen = new Set();
  const urls = [];
  for (const m of cleaned.matchAll(URL_RE)) {
    let candidate = `${m[1]}${m[2] || ''}`.replace(/[.,;:!?'"’”)]+$/, '');
    if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;
    let url;
    try {
      url = new URL(candidate);
    } catch {
      continue;
    }
    const key = url.href.replace(/\/$/, '');
    if (!seen.has(key)) {
      seen.add(key);
      urls.push(url.href);
    }
    if (urls.length >= 10) break;
  }
  return urls;
}

/**
 * @param {Buffer} image  PNG / JPEG / WebP / BMP / GIF bytes
 * @param {string[]} languages  app codes, e.g. ['en', 'hi']
 */
export async function readImage(image, languages) {
  const langs = [...new Set(languages.map((l) => OCR_LANGUAGES[l]).filter(Boolean))];
  if (!langs.length) langs.push('eng');
  const t0 = performance.now();
  const worker = await workerFor(langs);
  const { data } = await worker.recognize(image);
  const text = data.text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    text,
    confidence: Math.round(data.confidence),
    words: text ? text.split(/\s+/).length : 0,
    urls: findUrls(text),
    languages: langs,
    ms: Math.round(performance.now() - t0),
  };
}
