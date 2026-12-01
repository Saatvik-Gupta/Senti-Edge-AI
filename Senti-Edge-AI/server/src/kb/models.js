// Knowledge Base collections.
// `documents` is the source of truth: each one embeds its own entities, concepts and
// relations. `entities`, `concepts` and `relations` are global totals recomputed from
// those, so re-crawling a page updates the counts instead of doubling them.
import mongoose from 'mongoose';

const { Schema } = mongoose;
const opts = { versionKey: false, autoIndex: false, autoCreate: false };

const documentSchema = new Schema(
  {
    _id: String, // sha1 of the URL
    url: { type: String, required: true },
    parentUrl: String,
    seeds: { type: [String], index: true }, // the entered URLs this page was crawled from
    depth: Number,
    domain: { type: String, index: true },
    title: String,
    author: String,
    publishedDate: String,
    publishedAt: { type: Date, index: true },
    fetchedAt: { type: Date, index: true },
    firstSeenAt: Date,
    crawlId: Schema.Types.ObjectId,

    language: { type: String, index: true },
    languageConfidence: Number,
    script: String,
    scriptDistribution: Schema.Types.Mixed,

    cleanText: String,
    preview: String,
    wordCount: Number,
    sentenceCount: Number,
    linksFound: Number,

    // Flat copies for filtering and search
    sentimentLabel: { type: String, index: true },
    polarity: Number,
    mainTopic: { type: String, index: true },
    entityNames: [String],
    conceptNames: [String],

    entities: [{ _id: false, key: String, text: String, type: { type: String }, mentions: Number, polarity: Number, score: Number }],
    concepts: [{ _id: false, key: String, text: String, topic: String, count: Number, score: Number }],
    relations: [{
      _id: false, key: String, relation: String, source: String, sourceKey: String, sourceType: String,
      target: String, targetKey: String, targetType: String, weight: Number, polarity: Number, evidence: String,
    }],

    analysis: Schema.Types.Mixed, // full Module 2 output, reused by the document view
    embedding: [Number], // 384-d Sentence-BERT vector for semantic search
  },
  { ...opts, collection: 'documents' },
);
documentSchema.index({ 'entities.key': 1 });
documentSchema.index({ 'concepts.key': 1 });
documentSchema.index({ 'relations.key': 1 });

const entitySchema = new Schema(
  {
    key: { type: String, unique: true },
    text: String,
    type: { type: String, index: true },
    mentions: { type: Number, index: true },
    documents: Number,
    polarity: Number,
    sentimentLabel: { type: String, index: true },
    score: Number,
    languages: [String],
    lastSeenAt: Date,
  },
  { ...opts, collection: 'entities' },
);

const conceptSchema = new Schema(
  {
    key: { type: String, unique: true },
    text: String,
    topic: { type: String, index: true },
    count: { type: Number, index: true },
    documents: Number,
    score: Number,
    languages: [String],
    lastSeenAt: Date,
  },
  { ...opts, collection: 'concepts' },
);

const relationSchema = new Schema(
  {
    key: { type: String, unique: true },
    relation: String,
    source: String,
    sourceKey: String,
    sourceType: String,
    target: String,
    targetKey: String,
    targetType: String,
    nodes: { type: [String], index: true }, // both ends, for undirected $graphLookup
    weight: { type: Number, index: true },
    documents: Number,
    polarity: Number,
    sentimentLabel: String,
    evidence: String,
  },
  { ...opts, collection: 'relations' },
);

const crawlSchema = new Schema(
  {
    urls: [String],
    config: Schema.Types.Mixed,
    status: { type: String, default: 'running' }, // running | completed | stopped | interrupted
    startedAt: { type: Date, default: Date.now, index: true },
    finishedAt: Date,
    stats: Schema.Types.Mixed,
    saved: { type: Number, default: 0 },
  },
  { ...opts, collection: 'crawls' },
);

// One row each time a page is saved. Pages get overwritten on re-crawl, so without this
// there would be no past values to draw a sentiment trend from.
const sentimentHistorySchema = new Schema(
  {
    docId: { type: String, index: true },
    seeds: { type: [String], index: true },
    language: { type: String, index: true },
    sentimentLabel: String,
    polarity: Number,
    at: { type: Date, index: true },
  },
  { ...opts, collection: 'sentiment_history' },
);

export const KbDocument = mongoose.model('KbDocument', documentSchema);
export const Entity = mongoose.model('Entity', entitySchema);
export const Concept = mongoose.model('Concept', conceptSchema);
export const Relation = mongoose.model('Relation', relationSchema);
export const Crawl = mongoose.model('Crawl', crawlSchema);
export const SentimentHistory = mongoose.model('SentimentHistory', sentimentHistorySchema);
export const ALL_MODELS = [KbDocument, Entity, Concept, Relation, Crawl, SentimentHistory];
