// MongoDB Atlas connection, collections, and Atlas Search / Vector Search indexes.
import mongoose from 'mongoose';

import { normalizeUrl } from '../ingestion/extractor.js';
import { ALL_MODELS, Crawl, KbDocument, SentimentHistory } from './models.js';

export const TEXT_INDEX = 'documents_text';
export const VECTOR_INDEX = 'documents_vector';
const EMBEDDING_DIMS = 384;

const SEARCH_INDEXES = [
  {
    name: TEXT_INDEX,
    type: 'search',
    definition: {
      mappings: {
        dynamic: false,
        fields: {
          title: { type: 'string' },
          cleanText: { type: 'string' },
          entityNames: { type: 'string' },
          conceptNames: { type: 'string' },
        },
      },
    },
  },
  {
    name: VECTOR_INDEX,
    type: 'vectorSearch',
    definition: {
      fields: [
        { type: 'vector', path: 'embedding', numDimensions: EMBEDDING_DIMS, similarity: 'cosine' },
        { type: 'filter', path: 'language' },
        { type: 'filter', path: 'sentimentLabel' },
        { type: 'filter', path: 'mainTopic' },
        { type: 'filter', path: 'domain' },
      ],
    },
  },
];

// Fail fast when the client is closed. During a network drop the client stays open and the
// driver itself waits for the server (serverSelectionTimeoutMS); routes wait for the
// reconnect first (see waitForConnection), so a short blip doesn't show an error.
mongoose.set('bufferCommands', false);

// Keep one connection warm, notice a dead link within ~10 s, and use IPv4 (some Wi-Fi /
// VPN setups on Windows stall on IPv6).
const CONNECT_OPTIONS = {
  serverSelectionTimeoutMS: 20000,
  connectTimeoutMS: 20000,
  socketTimeoutMS: 60000,
  heartbeatFrequencyMS: 10000,
  maxPoolSize: 10,
  minPoolSize: 1,
  maxIdleTimeMS: 300000,
  family: 4,
  retryReads: true,
  retryWrites: true,
};

let lastError = null;
const scrub = (s) => String(s).replace(/\/\/[^@\s]+@/g, '//***@');

export const isConnected = () => mongoose.connection.readyState === 1;
export const dbError = () => lastError;

let everConnected = false;
let downSince = null;
/** True while a connection that worked earlier is being re-established. */
export const isReconnecting = () => everConnected && !isConnected();

mongoose.connection.on('disconnected', () => {
  if (!everConnected) return;
  downSince ??= Date.now();
  console.warn('Knowledge Base connection lost; reconnecting automatically...');
});
mongoose.connection.on('connected', () => {
  if (everConnected && downSince) console.log(`Knowledge Base reconnected after ${Math.round((Date.now() - downSince) / 1000)} s`);
  downSince = null;
  lastError = null;
});
mongoose.connection.on('error', (err) => {
  lastError = scrub(err.message);
});

/**
 * Wait (up to `ms`) for a dropped connection to come back, so a request made during a short
 * network blip still succeeds. Returns false straight away if we never connected.
 */
export function waitForConnection(ms = 12000) {
  if (isConnected()) return Promise.resolve(true);
  if (!everConnected) return Promise.resolve(false);
  return new Promise((resolve) => {
    const onConnected = () => finish(true);
    const timer = setTimeout(() => finish(isConnected()), ms);
    function finish(ok) {
      clearTimeout(timer);
      mongoose.connection.off('connected', onConnected);
      resolve(ok);
    }
    mongoose.connection.on('connected', onConnected);
  });
}

// Watchdog: the driver normally reconnects by itself; if the link stays down for over a
// minute (e.g. laptop woke from sleep on a new network), start a fresh connection.
setInterval(() => {
  if (everConnected && downSince && Date.now() - downSince > 60_000 && !retryTimer) {
    console.warn('Knowledge Base still unreachable; starting a fresh connection...');
    downSince = Date.now();
    scheduleRetry(0);
  }
}, 15_000).unref();

/** Pages saved before `seeds` existed: work out their entered URL from their crawl. */
async function backfillSeeds() {
  const docs = await KbDocument.find({ seeds: { $exists: false } }, { url: 1, crawlId: 1 }).lean();
  if (!docs.length) return;
  const crawls = await Crawl.find({ _id: { $in: docs.map((d) => d.crawlId).filter(Boolean) } }, { urls: 1 }).lean();
  const urlsOf = new Map(crawls.map((c) => [String(c._id), c.urls.map(normalizeUrl)]));
  const ops = docs.map((d) => {
    const page = new URL(d.url);
    const candidates = (urlsOf.get(String(d.crawlId)) || []).map((u) => new URL(u));
    const best = candidates
      .filter((u) => u.host === page.host && page.pathname.startsWith(u.pathname))
      .sort((a, b) => b.pathname.length - a.pathname.length)[0] || candidates[0];
    return { updateOne: { filter: { _id: d._id }, update: { $set: { seeds: [best ? best.href : d.url] } } } };
  });
  await KbDocument.bulkWrite(ops, { ordered: false });
}

/** Pages saved before history existed start with their current values as the first point. */
async function backfillHistory() {
  if (await SentimentHistory.exists({})) return;
  const docs = await KbDocument.find({}, { seeds: 1, language: 1, sentimentLabel: 1, polarity: 1, fetchedAt: 1 }).lean();
  if (!docs.length) return;
  await SentimentHistory.insertMany(docs.map((d) => ({
    docId: d._id, seeds: d.seeds, language: d.language, sentimentLabel: d.sentimentLabel, polarity: d.polarity, at: d.fetchedAt,
  })));
}

async function ensureSearchIndexes() {
  const coll = KbDocument.collection;
  const existing = await coll.listSearchIndexes().toArray();
  for (const idx of SEARCH_INDEXES) {
    if (!existing.some((e) => e.name === idx.name)) await coll.createSearchIndex(idx);
  }
}

/** Connect and prepare collections. Never throws: the app still works without a database. */
export async function connectDb() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    lastError = 'MONGODB_URI is not set in server/.env';
    console.warn(`Knowledge Base disabled: ${lastError}`);
    return false;
  }
  try {
    await mongoose.connect(uri, CONNECT_OPTIONS);
    for (const model of ALL_MODELS) {
      await model.createCollection();
      await model.createIndexes();
    }
    await backfillSeeds();
    await backfillHistory();
    await ensureSearchIndexes();
    // Anything still "running" at startup was cut off by a restart.
    await Crawl.updateMany({ status: 'running' }, { $set: { status: 'interrupted', finishedAt: new Date() } });
    lastError = null;
    everConnected = true;
    downSince = null;
    console.log(`Knowledge Base connected (database: ${mongoose.connection.db.databaseName})`);
    return true;
  } catch (err) {
    lastError = scrub(err.message);
    console.error(`Knowledge Base connection failed: ${lastError}`);
    // Often the network just wasn't ready (Wi-Fi switching, VPN starting), so keep trying
    // instead of staying disconnected until the server is restarted.
    scheduleRetry();
    return false;
  }
}

const RETRY_MS = 30_000;
let retryTimer = null;

function scheduleRetry(delay = RETRY_MS) {
  if (retryTimer) return;
  if (delay) console.log(`Retrying the Knowledge Base connection in ${delay / 1000} s...`);
  retryTimer = setTimeout(async () => {
    retryTimer = null;
    await mongoose.disconnect().catch(() => {});
    await connectDb();
  }, delay);
  retryTimer.unref();
}

/** { documents_text: {status, queryable}, documents_vector: {...} } */
export async function searchIndexStatus() {
  const list = await KbDocument.collection.listSearchIndexes().toArray();
  return Object.fromEntries(list.map((i) => [i.name, { status: i.status, queryable: Boolean(i.queryable) }]));
}
