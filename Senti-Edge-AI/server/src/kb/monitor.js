// Real-life application: Public Sentiment Monitor. A government office or newsroom watches
// monitored websites and wants to know which people, places and issues are being discussed
// negatively, with the sentence behind every alert so a person can check it.
import { polarityLabel } from '../analytics/sentiment.js';
import { KbDocument } from './models.js';

const DAY_MS = 86400000;
const MAX_DOCS = 500;
const ALERT_MIN_MENTIONS = 3;
const ALERT_POLARITY = -0.15; // at or below this, an entity's coverage counts as negative
const HIGH_POLARITY = -0.35;
const HIGH_MENTIONS = 5;
const ALERT_TYPES = new Set(['PER', 'ORG', 'LOC']);
const round = (x) => Math.round(x * 1000) / 1000;
const norm = (s) => s.normalize('NFC').toLowerCase();

/** The most negative sentence in these documents that mentions `text`, with its page. */
function evidenceFor(text, docs) {
  const needle = norm(text);
  let best = null;
  for (const d of docs) {
    for (const s of d.analysis?.sentenceSentiments || []) {
      if (!s.text || !norm(s.text).includes(needle)) continue;
      if (!best || s.polarity < best.polarity) {
        best = { sentence: s.text, polarity: s.polarity, label: s.label, page: { id: d._id, title: d.title || d.url, url: d.url, language: d.language } };
      }
    }
  }
  return best;
}

function alerts(docs) {
  const byKey = new Map();
  for (const d of docs) {
    for (const e of d.entities || []) {
      if (!ALERT_TYPES.has(e.type)) continue;
      const cur = byKey.get(e.key) || { key: e.key, text: e.text, type: e.type, mentions: 0, polaritySum: 0, docs: [] };
      cur.mentions += e.mentions;
      cur.polaritySum += e.polarity * e.mentions;
      cur.docs.push(d);
      byKey.set(e.key, cur);
    }
  }
  return [...byKey.values()]
    .map((e) => ({ ...e, polarity: round(e.polaritySum / e.mentions) }))
    .filter((e) => e.mentions >= ALERT_MIN_MENTIONS && e.polarity <= ALERT_POLARITY)
    // Bigger and more negative coverage first.
    .sort((a, b) => b.mentions * -b.polarity - a.mentions * -a.polarity)
    .slice(0, 8)
    .map((e) => ({
      key: e.key, text: e.text, type: e.type, mentions: e.mentions, pages: e.docs.length, polarity: e.polarity,
      priority: e.polarity <= HIGH_POLARITY && e.mentions >= HIGH_MENTIONS ? 'high' : 'medium',
      evidence: evidenceFor(e.text, e.docs),
    }))
    .sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'high' ? -1 : 1)); // stable: keeps score order within each
}

function issues(docs) {
  const byTopic = new Map();
  for (const d of docs) {
    if (!d.mainTopic) continue;
    const cur = byTopic.get(d.mainTopic) || { topic: d.mainTopic, pages: 0, negative: 0, polaritySum: 0 };
    cur.pages++;
    if (d.sentimentLabel === 'negative') cur.negative++;
    cur.polaritySum += d.polarity || 0;
    byTopic.set(d.mainTopic, cur);
  }
  return [...byTopic.values()]
    .map((t) => {
      const negativeShare = round(t.negative / t.pages);
      const status = t.pages >= 2 && negativeShare >= 0.5 ? 'attention' : negativeShare >= 0.3 ? 'watch' : 'stable';
      return { topic: t.topic, pages: t.pages, negative: t.negative, negativeShare, polarity: round(t.polaritySum / t.pages), status };
    })
    .sort((a, b) => b.negativeShare - a.negativeShare || b.pages - a.pages);
}

function places(docs) {
  const byKey = new Map();
  for (const d of docs) {
    for (const e of d.entities || []) {
      if (e.type !== 'LOC') continue;
      const cur = byKey.get(e.key) || { key: e.key, text: e.text, mentions: 0, polaritySum: 0, pages: 0 };
      cur.mentions += e.mentions;
      cur.polaritySum += e.polarity * e.mentions;
      cur.pages++;
      byKey.set(e.key, cur);
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 10)
    .map(({ polaritySum, ...p }) => {
      const polarity = round(polaritySum / p.mentions);
      return { ...p, polarity, sentimentLabel: polarityLabel(polarity) };
    });
}

/** A watched word or name: every page whose text contains it, and how they read. */
function watch(term, docs) {
  const needle = norm(term);
  const hits = docs.filter((d) => norm(d.cleanText || '').includes(needle));
  if (!hits.length) return { term, pages: 0 };
  const sentences = hits.flatMap((d) => (d.analysis?.sentenceSentiments || []).filter((s) => s.text && norm(s.text).includes(needle)));
  const polarity = round(sentences.length ? sentences.reduce((n, s) => n + s.polarity, 0) / sentences.length : 0);
  const counts = { positive: 0, neutral: 0, negative: 0 };
  sentences.forEach((s) => { counts[s.label] = (counts[s.label] || 0) + 1; });
  return {
    term,
    pages: hits.length,
    sentences: sentences.length,
    polarity,
    sentimentLabel: polarityLabel(polarity),
    counts,
    evidence: evidenceFor(term, hits),
    latest: hits.map((d) => d.fetchedAt).sort().at(-1),
  };
}

export async function monitor(f) {
  const match = {};
  if (f.source) match.seeds = f.source;
  if (f.language) match.language = f.language;
  if (f.sentiment) match.sentimentLabel = f.sentiment;
  if (f.days) match.fetchedAt = { $gte: new Date(Date.now() - f.days * DAY_MS) };

  const docs = await KbDocument.find(match, {
    url: 1, title: 1, language: 1, fetchedAt: 1, polarity: 1, sentimentLabel: 1, mainTopic: 1, entities: 1, cleanText: 1,
    'analysis.sentenceSentiments': 1,
  }).sort({ fetchedAt: -1 }).limit(MAX_DOCS).lean();

  return {
    pages: docs.length,
    capped: docs.length === MAX_DOCS,
    alerts: alerts(docs),
    issues: issues(docs),
    places: places(docs),
    watchlist: (f.terms || []).map((t) => watch(t, docs)),
    generatedAt: new Date().toISOString(),
  };
}
