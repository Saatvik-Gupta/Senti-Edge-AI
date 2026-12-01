// Module 4: everything the analytics dashboard shows, for one set of filters. All numbers
// come from the same slice of documents, so the charts always agree with each other.
import { polarityLabel } from '../analytics/sentiment.js';
import { KbDocument, SentimentHistory } from './models.js';

const round = (x, d = 3) => Math.round((x + Number.EPSILON) * 10 ** d) / 10 ** d;
const MAX_DOMAINS = 8;
const MAX_TABLE_ROWS = 500;
const DAY_MS = 86400000;
const LANGUAGE_NAMES = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'code' });
const countLabel = (label) => ({ $sum: { $cond: [{ $eq: ['$sentimentLabel', label] }, 1, 0] } });
const SENTIMENT_COUNTS = { positive: countLabel('positive'), neutral: countLabel('neutral'), negative: countLabel('negative') };

/** Hour buckets for a few days of data, days up to two months, then months. */
function bucketUnit(from, to) {
  const days = (to - from) / DAY_MS;
  if (days <= 3) return 'hour';
  return days <= 62 ? 'day' : 'month';
}

async function sentimentTrend(f, since) {
  const match = {};
  if (f.source) match.seeds = f.source;
  if (f.language) match.language = f.language;
  if (f.sentiment) match.sentimentLabel = f.sentiment;
  if (since) match.at = { $gte: since };

  const [span] = await SentimentHistory.aggregate([
    { $match: match },
    { $group: { _id: null, from: { $min: '$at' }, to: { $max: '$at' } } },
  ]);
  if (!span) return { unit: null, points: [] };
  const unit = bucketUnit(span.from, span.to);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const rows = await SentimentHistory.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateTrunc: { date: '$at', unit, timezone } },
        polarity: { $avg: '$polarity' },
        pages: { $sum: 1 },
        ...SENTIMENT_COUNTS,
      },
    },
    { $sort: { _id: 1 } },
  ]);
  return { unit, points: rows.map(({ _id, polarity, ...r }) => ({ at: _id, polarity: round(polarity), ...r })) };
}

/** Plain statements of what the numbers show. Nothing is inferred beyond them. */
function buildInsights(d) {
  const out = [];
  const n = d.totals.documents;
  const pct = (x) => Math.round((x / n) * 100);
  const top = [...d.sentiment].sort((a, b) => b.count - a.count)[0];
  if (top) out.push(`${pct(top.count)}% of the ${n} page${n === 1 ? ' is' : 's are'} ${top.value}, and average polarity is ${d.totals.polarity > 0 ? '+' : ''}${d.totals.polarity}.`);
  if (d.topics[0]) out.push(`The most common main topic is ${d.topics[0].value} (${d.topics[0].count} page${d.topics[0].count === 1 ? '' : 's'}).`);
  if (d.languages.length > 1) out.push(`Pages are in ${d.languages.length} languages; the largest share is ${LANGUAGE_NAMES.of(d.languages[0].value)} (${pct(d.languages[0].count)}%).`);
  const e = d.topEntities[0];
  if (e) out.push(`The most mentioned entity is ${e.text}, with ${e.mentions} mentions across ${e.documents} page${e.documents === 1 ? '' : 's'}.`);
  const pts = d.trend.points;
  if (pts.length >= 2) {
    const change = round(pts.at(-1).polarity - pts[0].polarity);
    out.push(change === 0
      ? `Average polarity is unchanged across the ${pts.length} time points shown.`
      : `Average polarity ${change > 0 ? 'rose' : 'fell'} by ${Math.abs(change)} between the first and last time points (the pages at each point can differ).`);
  }
  return out;
}

export async function dashboard(f) {
  const since = f.days ? new Date(Date.now() - f.days * DAY_MS) : null;
  const match = {};
  if (f.source) match.seeds = f.source;
  if (f.language) match.language = f.language;
  if (f.sentiment) match.sentimentLabel = f.sentiment;
  if (since) match.fetchedAt = { $gte: since };

  const [facets] = await KbDocument.aggregate([
    { $match: match },
    {
      $project: {
        url: 1, domain: 1, title: 1, language: 1, sentimentLabel: 1, polarity: 1, mainTopic: 1,
        wordCount: 1, fetchedAt: 1, entities: 1, concepts: 1,
      },
    },
    {
      $facet: {
        totals: [{ $group: { _id: null, documents: { $sum: 1 }, words: { $sum: '$wordCount' }, polarity: { $avg: '$polarity' } } }],
        sentiment: [{ $group: { _id: '$sentimentLabel', count: { $sum: 1 } } }],
        languages: [
          { $group: { _id: '$language', count: { $sum: 1 }, words: { $sum: '$wordCount' }, polarity: { $avg: '$polarity' }, ...SENTIMENT_COUNTS } },
          { $sort: { count: -1 } },
        ],
        topics: [
          { $match: { mainTopic: { $ne: null } } },
          { $group: { _id: '$mainTopic', count: { $sum: 1 }, polarity: { $avg: '$polarity' } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        domains: [
          { $group: { _id: '$domain', count: { $sum: 1 }, ...SENTIMENT_COUNTS } },
          { $sort: { count: -1, _id: 1 } },
        ],
        entityRows: [
          { $unwind: '$entities' },
          {
            $group: {
              _id: '$entities.key',
              text: { $first: '$entities.text' },
              type: { $first: '$entities.type' },
              mentions: { $sum: '$entities.mentions' },
              documents: { $sum: 1 },
              polaritySum: { $sum: { $multiply: ['$entities.polarity', '$entities.mentions'] } },
            },
          },
          { $sort: { mentions: -1, documents: -1, _id: 1 } },
        ],
        conceptRows: [
          { $unwind: '$concepts' },
          {
            $group: {
              _id: '$concepts.key',
              text: { $first: '$concepts.text' },
              topic: { $first: '$concepts.topic' },
              count: { $sum: '$concepts.count' },
              documents: { $sum: 1 },
            },
          },
          { $sort: { documents: -1, count: -1, _id: 1 } },
        ],
        pages: [
          { $sort: { fetchedAt: -1 } },
          { $limit: MAX_TABLE_ROWS },
          { $project: { url: 1, domain: 1, title: 1, language: 1, sentimentLabel: 1, polarity: 1, mainTopic: 1, wordCount: 1, fetchedAt: 1 } },
        ],
      },
    },
  ]);

  const t = facets.totals[0];
  const entities = facets.entityRows.map((r) => {
    const polarity = round(r.mentions ? r.polaritySum / r.mentions : 0);
    return { key: r._id, text: r.text, type: r.type, mentions: r.mentions, documents: r.documents, polarity, sentimentLabel: polarityLabel(polarity) };
  });
  const types = {};
  for (const e of entities) {
    types[e.type] ||= { value: e.type, entities: 0, mentions: 0 };
    types[e.type].entities++;
    types[e.type].mentions += e.mentions;
  }

  // Past the top websites, the rest fold into "Other".
  const domains = facets.domains.map(({ _id, ...r }) => ({ value: _id, ...r }));
  const shown = domains.slice(0, MAX_DOMAINS);
  const rest = domains.slice(MAX_DOMAINS);
  if (rest.length) {
    shown.push(rest.reduce((a, r) => ({
      value: `Other (${rest.length})`,
      count: a.count + r.count,
      positive: a.positive + r.positive,
      neutral: a.neutral + r.neutral,
      negative: a.negative + r.negative,
    }), { count: 0, positive: 0, neutral: 0, negative: 0 }));
  }

  const result = {
    totals: {
      documents: t?.documents || 0,
      words: t?.words || 0,
      polarity: round(t?.polarity || 0),
      polarityLabel: polarityLabel(t?.polarity || 0),
      entities: entities.length,
      concepts: facets.conceptRows.length,
    },
    sentiment: facets.sentiment.filter((s) => s._id).map((s) => ({ value: s._id, count: s.count })),
    languages: facets.languages.map(({ _id, polarity, ...r }) => ({ value: _id, polarity: round(polarity), ...r })),
    topics: facets.topics.map(({ _id, polarity, ...r }) => ({ value: _id, polarity: round(polarity), ...r })),
    domains: shown,
    entityTypes: Object.values(types).sort((a, b) => b.entities - a.entities),
    topEntities: entities.slice(0, 15),
    entities: entities.slice(0, 500),
    topConcepts: facets.conceptRows.slice(0, 24).map(({ _id, ...r }) => ({ key: _id, ...r })),
    pages: facets.pages.map(({ _id, ...r }) => ({ id: _id, ...r })),
    pagesCapped: (t?.documents || 0) > MAX_TABLE_ROWS,
    trend: await sentimentTrend(f, since),
    generatedAt: new Date().toISOString(),
  };
  result.insights = buildInsights(result);
  return result;
}
