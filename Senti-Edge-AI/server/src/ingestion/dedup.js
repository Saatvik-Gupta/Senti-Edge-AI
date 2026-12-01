// In-memory exact + near-duplicate detection (SHA-256 and 64-bit SimHash).
import { createHash } from 'node:crypto';

const WORD = /[\p{L}\p{M}\p{N}]+/gu;

const popcount32 = (x) => {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

/** 64-bit SimHash over word 3-shingles, returned as [hi32, lo32]. */
function simhash(text, shingle = 3) {
  const words = text.toLowerCase().match(WORD) || [];
  const grams = words.length < shingle
    ? [words.join(' ')]
    : words.slice(0, words.length - shingle + 1).map((_, i) => words.slice(i, i + shingle).join(' '));
  const v = new Int32Array(64);
  for (const g of grams) {
    const h = createHash('md5').update(g).digest();
    const hi = h.readUInt32BE(0);
    const lo = h.readUInt32BE(4);
    for (let i = 0; i < 32; i++) {
      v[i] += (lo >>> i) & 1 ? 1 : -1;
      v[i + 32] += (hi >>> i) & 1 ? 1 : -1;
    }
  }
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < 32; i++) {
    if (v[i] > 0) lo |= 1 << i;
    if (v[i + 32] > 0) hi |= 1 << i;
  }
  return [hi >>> 0, lo >>> 0];
}

/** Lives only for the duration of one ingestion job. */
export class Deduplicator {
  constructor(maxHamming = 3) {
    this.maxHamming = maxHamming;
    this.exact = new Set();
    this.sims = [];
  }

  /** Returns a reason string if duplicate, otherwise registers the text and returns null. */
  checkAndAdd(text) {
    const digest = createHash('sha256').update(text.trim().split(/\s+/).join(' ').toLowerCase()).digest('hex');
    if (this.exact.has(digest)) return 'duplicate_exact';
    const [hi, lo] = simhash(text);
    for (const [h2, l2] of this.sims) {
      if (popcount32(hi ^ h2) + popcount32(lo ^ l2) <= this.maxHamming) return 'duplicate_near';
    }
    this.exact.add(digest);
    this.sims.push([hi, lo]);
    return null;
  }
}
