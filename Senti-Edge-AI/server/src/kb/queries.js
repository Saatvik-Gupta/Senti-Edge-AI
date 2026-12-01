// Read side of the Knowledge Base: filters, keyword + semantic search, entity
// profiles, concept hierarchy, and knowledge-graph traversal.
import { embedQuery } from '../analytics/concepts.js';
import { buildGraph, PAGE_PREFIX } from '../analytics/graph.js';
import { polarityLabel } from '../analytics/sentiment.js';
import { normalizeUrl } from '../ingestion/extractor.js';
import { searchIndexStatus, TEXT_INDEX, VECTOR_INDEX } from './db.js';
import { Concept, Crawl, Entity, KbDocument, Relation } from './models.js';

// Everything a result list needs; leaves out the heavy text, analysis and embedding.
const SUMMARY = {
  url: 1, domain: 1, title: 1, language: 1, languageConfidence: 1, script: 1, depth: 1, fetchedAt: 1, publishedAt: 1,
  publishedDate: 1, preview: 1, wordCount: 1, sentenceCount: 1, sentimentLabel: 1, polarity: 1, mainTopic: 1,
  entities: { $slice: ['$entities', 6] },
};

const MIN_SEMANTIC_SIMILARITY = 0.2; // cosine; weaker matches are noise
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const statusError = (status, message) => Object.assign(new Error(message), { status });

const toSummary = ({ _id, ...rest }) => ({ id: _id, ...rest });

function documentFilter(f) {
  const q = {};
  if (f.source) q.seeds = f.source;
  if (f.language) q.language = f.language;
  if (f.sentiment) q.sentimentLabel = f.sentiment;
  if (f.topic) q.mainTopic = f.topic;
  if (f.domain) q.domain = f.domain;
  if (f.entity) q['entities.key'] = f.entity;
  if (f.from || f.to) {
    q.fetchedAt = {};
    if (f.from) q.fetchedAt.$gte = f.from;
    if (f.to) q.fetchedAt.$lte = f.to;
  }
  return q;
}

export async function listDocuments(f) {
  const filter = documentFilter(f);
  const [items, total] = await Promise.all([
    KbDocument.aggregate([
      { $match: filter },
      { $sort: { fetchedAt: -1 } },
      { $skip: (f.page - 1) * f.limit },
      { $limit: f.limit },
      { $project: SUMMARY },
    ]),
    KbDocument.countDocuments(filter),
  ]);
  return { items: items.map(toSummary), total, page: f.page, limit: f.limit };
}

export async function getDocument(id) {
  const doc = await KbDocument.findById(id, { embedding: 0, entities: 0, concepts: 0, relations: 0, entityNames: 0, conceptNames: 0 }).lean();
  return doc ? toSummary(doc) : null;
}

// Atlas index builds take a minute or so, and $search on an unbuilt index just returns
// nothing. Check first so the user sees "still building", not "no results".
const ready = new Set();
async function requireIndex(name) {
  if (ready.has(name)) return;
  const status = await searchIndexStatus();
  if (status[name]?.queryable) {
    ready.add(name);
    return;
  }
  throw statusError(503, 'The search index is still being built on Atlas. Try again in a minute.');
}

async function keywordSearch(f) {
  await requireIndex(TEXT_INDEX);
  const rows = await KbDocument.aggregate([
    {
      $search: {
        index: TEXT_INDEX,
        compound: {
          should: [
            { text: { query: f.q, path: 'title', score: { boost: { value: 3 } } } },
            { text: { query: f.q, path: ['entityNames', 'conceptNames'], score: { boost: { value: 2 } } } },
            { text: { query: f.q, path: 'cleanText' } },
          ],
          minimumShouldMatch: 1,
        },
        highlight: { path: 'cleanText', maxNumPassages: 2 },
      },
    },
    { $match: documentFilter(f) },
    { $limit: f.limit },
    { $project: { ...SUMMARY, score: { $meta: 'searchScore' }, highlights: { $meta: 'searchHighlights' } } },
  ]);
  return rows.map(({ highlights, score, ...r }) => ({
    ...toSummary(r),
    score: Math.round(score * 100) / 100,
    snippet: highlights?.[0]?.texts.map((t) => t.value).join('').trim() || r.preview,
    matchTerms: [...new Set((highlights || []).flatMap((h) => h.texts.filter((t) => t.type === 'hit').map((t) => t.value)))],
  }));
}

async function semanticSearch(f) {
  await requireIndex(VECTOR_INDEX);
  const queryVector = await embedQuery(f.q);

  // These fields are indexed, so Atlas filters while searching. Entity and date are
  // not, so those are applied afterwards from a larger candidate set.
  const pre = {};
  if (f.language) pre.language = f.language;
  if (f.sentiment) pre.sentimentLabel = f.sentiment;
  if (f.topic) pre.mainTopic = f.topic;
  if (f.domain) pre.domain = f.domain;
  const post = {};
  if (f.entity) post['entities.key'] = f.entity;
  if (f.source) post.seeds = f.source;
  if (f.from || f.to) post.fetchedAt = documentFilter(f).fetchedAt;
  const hasPost = Object.keys(post).length > 0;
  const fetchLimit = hasPost ? f.limit * 5 : f.limit;

  const rows = await KbDocument.aggregate([
    {
      $vectorSearch: {
        index: VECTOR_INDEX,
        path: 'embedding',
        queryVector,
        numCandidates: Math.max(150, fetchLimit * 15),
        limit: fetchLimit,
        ...(Object.keys(pre).length ? { filter: pre } : {}),
      },
    },
    { $addFields: { vectorScore: { $meta: 'vectorSearchScore' } } },
    ...(hasPost ? [{ $match: post }] : []),
    { $limit: f.limit },
    { $project: { ...SUMMARY, vectorScore: 1 } },
  ]);
  return rows
    // Atlas reports cosine as (1 + cos) / 2; convert back so the threshold means something.
    .map(({ vectorScore, ...r }) => ({ ...toSummary(r), similarity: Math.round((2 * vectorScore - 1) * 1000) / 1000, snippet: r.preview }))
    .filter((r) => r.similarity >= MIN_SEMANTIC_SIMILARITY);
}

export async function search(f) {
  const items = f.mode === 'semantic' ? await semanticSearch(f) : await keywordSearch(f);
  return { mode: f.mode, query: f.q, items };
}

const round = (x) => Math.round(x * 1000) / 1000;

/** Totals for one entered URL, computed from its documents (the global rows cover everything). */
async function sourceRows(source, field) {
  return KbDocument.aggregate([
    { $match: { seeds: source } },
    { $project: { [field]: 1, fetchedAt: 1 } },
    { $unwind: `$${field}` },
    { $sort: { fetchedAt: -1 } },
    {
      $group: {
        _id: `$${field}.key`,
        text: { $first: `$${field}.text` },
        type: { $first: `$${field}.type` },
        topic: { $first: `$${field}.topic` },
        mentions: { $sum: { $ifNull: [`$${field}.mentions`, `$${field}.count`] } },
        documents: { $sum: 1 },
        polaritySum: { $sum: { $multiply: [{ $ifNull: [`$${field}.polarity`, 0] }, { $ifNull: [`$${field}.mentions`, 1] }] } },
        lastSeenAt: { $max: '$fetchedAt' },
      },
    },
  ]);
}

async function listSourceEntities(f) {
  const needle = f.q?.toLowerCase();
  const rows = (await sourceRows(f.source, 'entities'))
    .map((r) => {
      const polarity = round(r.mentions ? r.polaritySum / r.mentions : 0);
      return { key: r._id, text: r.text, type: r.type, mentions: r.mentions, documents: r.documents, polarity, sentimentLabel: polarityLabel(polarity), lastSeenAt: r.lastSeenAt };
    })
    .filter((e) => (!f.type || e.type === f.type) && (!f.sentiment || e.sentimentLabel === f.sentiment) && (!needle || e.text.toLowerCase().includes(needle)));
  const sorter = f.sort === 'documents'
    ? (a, b) => b.documents - a.documents || b.mentions - a.mentions
    : f.sort === 'recent' ? (a, b) => b.lastSeenAt - a.lastSeenAt : (a, b) => b.mentions - a.mentions;
  rows.sort(sorter);
  return { items: rows.slice((f.page - 1) * f.limit, f.page * f.limit), total: rows.length, page: f.page, limit: f.limit };
}

export async function listEntities(f) {
  if (f.source) return listSourceEntities(f);
  const filter = {};
  if (f.type) filter.type = f.type;
  if (f.sentiment) filter.sentimentLabel = f.sentiment;
  if (f.q) filter.text = { $regex: escapeRegex(f.q), $options: 'i' };
  const sort = f.sort === 'documents' ? { documents: -1, mentions: -1 } : f.sort === 'recent' ? { lastSeenAt: -1 } : { mentions: -1 };
  const [items, total] = await Promise.all([
    Entity.find(filter).sort(sort).skip((f.page - 1) * f.limit).limit(f.limit).lean(),
    Entity.countDocuments(filter),
  ]);
  return { items, total, page: f.page, limit: f.limit };
}

/** Everything known about one entity: totals, connections, documents and sentiment by document. */
export async function entityProfile(key, source) {
  const scope = source ? { seeds: source } : {};
  const documents = await KbDocument.aggregate([
    { $match: { ...scope, 'entities.key': key } },
    { $sort: { fetchedAt: -1 } },
    { $limit: 30 },
    {
      $project: {
        ...SUMMARY,
        entity: { $first: { $filter: { input: '$entities', cond: { $eq: ['$$this.key', key] } } } },
        relations: { $filter: { input: '$relations', cond: { $or: [{ $eq: ['$$this.sourceKey', key] }, { $eq: ['$$this.targetKey', key] }] } } },
      },
    },
  ]);
  if (!documents.length) return null;

  // Totals and connections come from these documents only, not from everything saved.
  const mentions = documents.reduce((n, d) => n + (d.entity?.mentions || 0), 0);
  const polarity = round(documents.reduce((n, d) => n + (d.entity?.polarity || 0) * (d.entity?.mentions || 0), 0) / (mentions || 1));
  const related = new Map();
  for (const d of documents) {
    for (const r of d.relations) {
      const isSource = r.sourceKey === key;
      const other = isSource ? r.targetKey : r.sourceKey;
      const cur = related.get(other) || {
        key: other, text: isSource ? r.target : r.source, type: isSource ? r.targetType : r.sourceType,
        relation: r.relation, weight: 0, polaritySum: 0, evidence: r.evidence,
      };
      cur.weight += r.weight;
      cur.polaritySum += r.polarity * r.weight;
      related.set(other, cur);
    }
  }
  return {
    entity: {
      key,
      text: documents[0].entity.text,
      type: documents[0].entity.type,
      mentions,
      documents: documents.length,
      polarity,
      sentimentLabel: polarityLabel(polarity),
      languages: [...new Set(documents.map((d) => d.language))],
    },
    related: [...related.values()].sort((a, b) => b.weight - a.weight).slice(0, 30).map(({ polaritySum, ...r }) => {
      const p = round(polaritySum / r.weight);
      return { ...r, polarity: p, sentimentLabel: polarityLabel(p) };
    }),
    documents: documents.map(({ entity: e, relations: _r, ...d }) => ({ ...toSummary(d), mentions: e?.mentions, entityPolarity: e?.polarity })),
  };
}

/** Topic -> concepts tree (the concept hierarchy across all documents). */
async function sourceConceptHierarchy(f) {
  const needle = f.q?.toLowerCase();
  const groups = new Map();
  const rows = (await sourceRows(f.source, 'concepts')).sort((a, b) => b.mentions - a.mentions || b.documents - a.documents);
  for (const r of rows) {
    if ((f.topic && r.topic !== f.topic) || (needle && !r.text.toLowerCase().includes(needle))) continue;
    if (!groups.has(r.topic)) groups.set(r.topic, []);
    groups.get(r.topic).push({ key: r._id, text: r.text, count: r.mentions, documents: r.documents });
  }
  return {
    topics: [...groups.entries()]
      .map(([topic, concepts]) => ({ topic, total: concepts.length, concepts: concepts.slice(0, f.perTopic) }))
      .sort((a, b) => b.total - a.total),
  };
}

export async function conceptHierarchy(f) {
  if (f.source) return sourceConceptHierarchy(f);
  const match = {};
  if (f.topic) match.topic = f.topic;
  if (f.q) match.text = { $regex: escapeRegex(f.q), $options: 'i' };
  const rows = await Concept.aggregate([
    { $match: match },
    { $sort: { count: -1, documents: -1, score: -1 } },
    { $group: { _id: '$topic', total: { $sum: 1 }, concepts: { $push: { key: '$key', text: '$text', count: '$count', documents: '$documents' } } } },
    { $project: { _id: 0, topic: '$_id', total: 1, concepts: { $slice: ['$concepts', f.perTopic] } } },
    { $sort: { total: -1 } },
  ]);
  return { topics: rows };
}

const GRAPH_FIELDS = { title: 1, url: 1, language: 1, script: 1, entities: 1, concepts: 1, relations: 1 };

/**
 * One graph from one entered URL (or a single page), in one language. Other pages,
 * URLs and languages are never read, so nothing else can appear in it.
 */
export async function graph(f) {
  if (f.center?.startsWith(PAGE_PREFIX)) {
    const doc = await KbDocument.findById(f.center.slice(PAGE_PREFIX.length), GRAPH_FIELDS).lean();
    if (!doc) return null;
    return {
      ...buildGraph([doc], { limit: f.limit }),
      center: f.center,
      language: doc.language,
      languages: [{ value: doc.language, count: 1 }],
    };
  }
  if (!f.source) return { center: null, nodes: [], edges: [], language: null, languages: [] };

  // Only the latest crawl of this URL. Older crawls' pages stay saved, but they're old
  // versions of the site and would crowd out what the user just asked for.
  const recent = await Crawl.find({ saved: { $gt: 0 } }, { urls: 1 }).sort({ startedAt: -1 }).limit(100).lean();
  const latest = recent.find((c) => c.urls.map(normalizeUrl).includes(f.source));
  let scope = { seeds: f.source, ...(latest ? { crawlId: latest._id } : {}) };
  if (latest && !(await KbDocument.exists(scope))) scope = { seeds: f.source };

  const counts = await KbDocument.aggregate([
    { $match: scope },
    { $group: { _id: '$language', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  const languages = counts.map((c) => ({ value: c._id, count: c.count }));
  // Default to the entered page's own language: a Hindi page can link to English ones.
  const seedDoc = await KbDocument.findOne({ ...scope, url: f.source }, { language: 1 }).lean();
  const language = languages.some((l) => l.value === f.language) ? f.language : seedDoc?.language || languages[0]?.value;
  const docs = language
    ? await KbDocument.find({ ...scope, language }, GRAPH_FIELDS).sort({ fetchedAt: -1 }).limit(40).lean()
    : [];
  return { ...buildGraph(docs, { limit: f.limit, center: f.center, depth: f.depth }), language, languages };
}

export async function stats() {
  const [documents, entities, concepts, relations, crawls, facets] = await Promise.all([
    KbDocument.estimatedDocumentCount(),
    Entity.estimatedDocumentCount(),
    Concept.estimatedDocumentCount(),
    Relation.estimatedDocumentCount(),
    Crawl.estimatedDocumentCount(),
    KbDocument.aggregate([
      {
        $facet: {
          languages: [{ $group: { _id: '$language', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
          sentiments: [{ $group: { _id: '$sentimentLabel', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
          topics: [{ $match: { mainTopic: { $ne: null } } }, { $group: { _id: '$mainTopic', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
          seeds: [{ $unwind: '$seeds' }, { $group: { _id: '$seeds', count: { $sum: 1 } } }],
          domains: [{ $group: { _id: '$domain', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
        },
      },
    ]),
  ]);
  const pick = (list) => list.map((x) => ({ value: x._id, count: x.count }));
  const f = facets[0];

  // URLs the user has entered, most recent first, with their saved page counts.
  const recent = await Crawl.find({}, { urls: 1 }).sort({ startedAt: -1 }).limit(200).lean();
  const pagesBySeed = new Map(f.seeds.map((s) => [s._id, s.count]));
  const sources = [...new Set(recent.flatMap((c) => c.urls.map(normalizeUrl)))]
    .filter((url) => pagesBySeed.has(url))
    .map((url) => ({ url, documents: pagesBySeed.get(url) }));

  return {
    sources,
    counts: { documents, entities, concepts, relations, crawls },
    languages: pick(f.languages),
    sentiments: pick(f.sentiments),
    topics: pick(f.topics),
    domains: pick(f.domains),
  };
}

export const listCrawls = (limit) => Crawl.find().sort({ startedAt: -1 }).limit(limit).lean();
