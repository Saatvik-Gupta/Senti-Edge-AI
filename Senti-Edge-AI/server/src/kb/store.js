// Writes to the Knowledge Base. A document is replaced as a whole, then the global
// totals of every entity, concept and relation it touches (before or after the
// change) are recomputed from `documents`. That keeps saving idempotent.
import { toConcepts, toEntities, toRelations } from '../analytics/graph.js';
import { polarityLabel } from '../analytics/sentiment.js';
import { Concept, Crawl, Entity, KbDocument, Relation, SentimentHistory } from './models.js';

const round = (x) => Math.round(x * 1000) / 1000;
const parseDate = (s) => {
  const d = s ? new Date(s) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** Rebuilds global rows for `keys` from the documents' embedded arrays. */
async function recompute(Model, field, keys, group, toRow) {
  if (!keys.length) return;
  const rows = await KbDocument.aggregate([
    { $match: { [`${field}.key`]: { $in: keys } } },
    { $unwind: `$${field}` },
    { $match: { [`${field}.key`]: { $in: keys } } },
    { $sort: { fetchedAt: -1 } },
    { $group: { _id: `$${field}.key`, documents: { $sum: 1 }, languages: { $addToSet: '$language' }, lastSeenAt: { $max: '$fetchedAt' }, ...group(`$${field}`) } },
  ]);
  const found = new Set(rows.map((r) => r._id));
  const ops = rows.map((r) => ({
    updateOne: { filter: { key: r._id }, update: { $set: { key: r._id, ...toRow(r) } }, upsert: true },
  }));
  const gone = keys.filter((k) => !found.has(k));
  if (gone.length) ops.push({ deleteMany: { filter: { key: { $in: gone } } } });
  if (ops.length) await Model.bulkWrite(ops, { ordered: false });
}

const weighted = (r, sum, total) => round(total ? r[sum] / total : 0);

const recomputeEntities = (keys) => recompute(
  Entity, 'entities', keys,
  (f) => ({
    text: { $first: `${f}.text` }, type: { $first: `${f}.type` }, mentions: { $sum: `${f}.mentions` },
    polaritySum: { $sum: { $multiply: [`${f}.polarity`, `${f}.mentions`] } }, score: { $avg: `${f}.score` },
  }),
  (r) => {
    const polarity = weighted(r, 'polaritySum', r.mentions);
    return {
      text: r.text, type: r.type, mentions: r.mentions, documents: r.documents, polarity,
      sentimentLabel: polarityLabel(polarity), score: round(r.score), languages: r.languages, lastSeenAt: r.lastSeenAt,
    };
  },
);

const recomputeConcepts = (keys) => recompute(
  Concept, 'concepts', keys,
  (f) => ({ text: { $first: `${f}.text` }, topic: { $first: `${f}.topic` }, count: { $sum: `${f}.count` }, score: { $avg: `${f}.score` } }),
  (r) => ({
    text: r.text, topic: r.topic, count: r.count, documents: r.documents,
    score: round(r.score), languages: r.languages, lastSeenAt: r.lastSeenAt,
  }),
);

const recomputeRelations = (keys) => recompute(
  Relation, 'relations', keys,
  (f) => ({
    relation: { $first: `${f}.relation` }, source: { $first: `${f}.source` }, sourceKey: { $first: `${f}.sourceKey` },
    sourceType: { $first: `${f}.sourceType` }, target: { $first: `${f}.target` }, targetKey: { $first: `${f}.targetKey` },
    targetType: { $first: `${f}.targetType` }, weight: { $sum: `${f}.weight` }, evidence: { $first: `${f}.evidence` },
    polaritySum: { $sum: { $multiply: [`${f}.polarity`, `${f}.weight`] } },
  }),
  (r) => {
    const polarity = weighted(r, 'polaritySum', r.weight);
    return {
      relation: r.relation, source: r.source, sourceKey: r.sourceKey, sourceType: r.sourceType,
      target: r.target, targetKey: r.targetKey, targetType: r.targetType, nodes: [r.sourceKey, r.targetKey],
      weight: r.weight, documents: r.documents, polarity, sentimentLabel: polarityLabel(polarity), evidence: r.evidence,
    };
  },
);

const keysOf = (...lists) => [...new Set(lists.flat().map((x) => x.key))];

async function recomputeAll(before, after) {
  await recomputeEntities(keysOf(before?.entities || [], after?.entities || []));
  await recomputeConcepts(keysOf(before?.concepts || [], after?.concepts || []));
  await recomputeRelations(keysOf(before?.relations || [], after?.relations || []));
}

/** Save one analysed document (`analysis` must still include its embedding). */
export async function saveDocument(doc, analysis, crawlId) {
  const { embedding, ...publicAnalysis } = analysis;
  const entities = toEntities(analysis);
  const concepts = toConcepts(analysis);
  const relations = toRelations(analysis);
  const before = await KbDocument.findById(doc.id, { entities: 1, concepts: 1, relations: 1, firstSeenAt: 1, seeds: 1 }).lean();
  const fetchedAt = new Date(doc.fetchedAt);

  const record = {
    // A page can be reached from several entered URLs and belongs to each of them.
    seeds: [...new Set([...(before?.seeds || []), doc.seedUrl].filter(Boolean))],
    url: doc.url, parentUrl: doc.parentUrl, depth: doc.depth, domain: doc.domain, title: doc.title, author: doc.author,
    publishedDate: doc.publishedDate, publishedAt: parseDate(doc.publishedDate), fetchedAt,
    firstSeenAt: before?.firstSeenAt || fetchedAt, crawlId,
    language: doc.language, languageConfidence: doc.languageConfidence, script: doc.script, scriptDistribution: doc.scriptDistribution,
    cleanText: doc.cleanText, preview: doc.cleanText.slice(0, 280), wordCount: doc.wordCount,
    sentenceCount: doc.sentenceCount, linksFound: doc.linksFound,
    sentimentLabel: analysis.sentiment.label, polarity: analysis.sentiment.polarity, mainTopic: analysis.topics[0]?.label || null,
    entityNames: entities.map((e) => e.text), conceptNames: concepts.map((c) => c.text),
    entities, concepts, relations, analysis: publicAnalysis, embedding,
  };
  await KbDocument.replaceOne({ _id: doc.id }, record, { upsert: true });
  await SentimentHistory.create({
    docId: doc.id, seeds: record.seeds, language: doc.language,
    sentimentLabel: record.sentimentLabel, polarity: record.polarity, at: fetchedAt,
  });
  await recomputeAll(before, { entities, concepts, relations });
  if (crawlId) await Crawl.updateOne({ _id: crawlId }, { $inc: { saved: 1 } });
}

/** Delete one document and take its contribution out of the totals. */
export async function deleteDocument(id) {
  const before = await KbDocument.findByIdAndDelete(id, { projection: { entities: 1, concepts: 1, relations: 1 } }).lean();
  if (!before) return false;
  await SentimentHistory.deleteMany({ docId: id });
  await recomputeAll(before, null);
  return true;
}

export const startCrawl = (config) => Crawl.create({
  urls: config.urls,
  config: { maxDepth: config.maxDepth, maxPages: config.maxPages, maxLinksPerPage: config.maxLinksPerPage, sameDomain: config.sameDomain, languages: config.languages },
});

export const finishCrawl = (id, stats) => Crawl.updateOne(
  { _id: id },
  { $set: { status: stats.aborted ? 'stopped' : 'completed', finishedAt: new Date(), stats } },
);
