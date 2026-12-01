// Sentence-level sentiment with XLM-RoBERTa, aggregated to document level.
import { getModel } from './models.js';

const BATCH = 16;
const THRESHOLD = 0.1; // |polarity| below this = neutral
const round = (x) => Math.round(x * 1000) / 1000;

export const polarityLabel = (p) => (p > THRESHOLD ? 'positive' : p < -THRESHOLD ? 'negative' : 'neutral');

/**
 * @param {string[]} sentences
 * @returns {Promise<{document: object, sentences: object[]}>}
 */
export async function analyzeSentiment(sentences) {
  const clf = await getModel('sentiment');
  const results = [];
  for (let i = 0; i < sentences.length; i += BATCH) {
    const batch = sentences.slice(i, i + BATCH).map((s) => s.slice(0, 600));
    const out = await clf(batch, { top_k: null });
    // A single input returns a flat list; normalise to list-of-lists.
    const lists = batch.length === 1 && !Array.isArray(out[0]) ? [out] : out;
    for (const scores of lists) {
      const p = Object.fromEntries(scores.map((s) => [s.label.toLowerCase(), s.score]));
      const top = scores.reduce((a, b) => (b.score > a.score ? b : a));
      results.push({
        label: top.label.toLowerCase(),
        confidence: round(top.score),
        polarity: round((p.positive || 0) - (p.negative || 0)),
        scores: { positive: round(p.positive || 0), neutral: round(p.neutral || 0), negative: round(p.negative || 0) },
      });
    }
  }

  const n = results.length || 1;
  const polarity = round(results.reduce((a, r) => a + r.polarity, 0) / n);
  const counts = { positive: 0, neutral: 0, negative: 0 };
  results.forEach((r) => counts[r.label]++);

  return {
    document: {
      label: polarityLabel(polarity),
      polarity, // -1 (very negative) .. +1 (very positive)
      distribution: {
        positive: round(counts.positive / n),
        neutral: round(counts.neutral / n),
        negative: round(counts.negative / n),
      },
      sentenceCounts: counts,
    },
    sentences: results,
  };
}
