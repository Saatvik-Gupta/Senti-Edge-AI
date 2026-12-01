// Module 3 routes (Knowledge Base).
//   GET    /api/kb/status             connection and search-index state
//   GET    /api/kb/stats              counts and filter options
//   GET    /api/kb/monitor            Public Sentiment Monitor: alerts, issues, places, watchlist (&terms=a|b)
//   GET    /api/kb/dashboard          everything Module 4 shows: ?source=&language=&sentiment=&days=
//   GET    /api/kb/documents          filtered list
//   GET    /api/kb/documents/:id      one full document
//   DELETE /api/kb/documents/:id      remove a document and its contribution to the totals
//   GET    /api/kb/search             ?q=&mode=keyword|semantic + filters
//   GET    /api/kb/entities           ?q=&type=&sentiment=&sort=
//   GET    /api/kb/entities/:key      entity profile
//   GET    /api/kb/concepts           topic -> concept hierarchy
//   GET    /api/kb/graph              ?source=&language=&center=&depth=&limit=
//   GET    /api/kb/crawls             crawl history
import { Router } from 'express';
import { z } from 'zod';

import { splitSentences, tokenizeWords } from '../ingestion/tokenizer.js';
import { dbError, isConnected, isReconnecting, searchIndexStatus, waitForConnection } from '../kb/db.js';
import { dashboard } from '../kb/dashboard.js';
import { monitor } from '../kb/monitor.js';
import * as q from '../kb/queries.js';
import { deleteDocument } from '../kb/store.js';

const router = Router();

const text = z.string().trim().min(1).max(500);
const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const docFilters = {
  language: text.optional(),
  sentiment: z.enum(['positive', 'neutral', 'negative']).optional(),
  topic: text.optional(),
  domain: text.optional(),
  source: text.optional(),
  entity: text.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
};

const schemas = {
  documents: z.object({ ...docFilters, ...paging }),
  search: z.object({ ...docFilters, q: text, mode: z.enum(['keyword', 'semantic']).default('semantic'), limit: paging.limit }),
  entities: z.object({
    q: text.optional(), source: text.optional(), type: z.enum(['PER', 'ORG', 'LOC', 'TERM']).optional(),
    sentiment: docFilters.sentiment, sort: z.enum(['mentions', 'documents', 'recent']).default('mentions'), ...paging,
  }),
  dashboard: z.object({
    source: text.optional(), language: text.optional(), sentiment: docFilters.sentiment,
    days: z.coerce.number().int().min(1).max(3650).optional(),
  }),
  monitor: z.object({
    source: text.optional(), language: text.optional(), sentiment: docFilters.sentiment,
    days: z.coerce.number().int().min(1).max(3650).optional(),
    // Watched words, joined with "|"
    terms: z.string().max(800).optional().transform((v) => (v ? [...new Set(v.split('|').map((t) => t.trim()).filter((t) => t && t.length <= 60))].slice(0, 12) : [])),
  }),
  profile: z.object({ source: text.optional() }),
  concepts: z.object({ q: text.optional(), source: text.optional(), topic: text.optional(), perTopic: z.coerce.number().int().min(1).max(100).default(20) }),
  graph: z.object({
    center: text.optional(), source: text.optional(), language: text.optional(), depth: z.coerce.number().int().min(1).max(3).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(60),
  }),
};

function parse(schema, req) {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    throw Object.assign(new Error(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')), { status: 422 });
  }
  return parsed.data;
}

const notFound = (what) => Object.assign(new Error(`${what} not found`), { status: 404 });

router.get('/status', async (_req, res) => {
  if (!isConnected()) return res.json({ connected: false, reconnecting: isReconnecting(), error: dbError() });
  res.json({ connected: true, indexes: await searchIndexStatus().catch(() => ({})) });
});

// Every route below needs the database.
router.use(async (_req, _res, next) => {
  // A short network drop is waited out, so the graph and search don't fail on a blip.
  if (isConnected() || (await waitForConnection())) return next();
  next(Object.assign(new Error(`Knowledge Base is not connected. ${dbError() || ''}`.trim()), { status: 503 }));
});

router.get('/monitor', async (req, res) => res.json(await monitor(parse(schemas.monitor, req))));
router.get('/dashboard', async (req, res) => res.json(await dashboard(parse(schemas.dashboard, req))));
router.get('/stats', async (_req, res) => res.json(await q.stats()));
router.get('/documents', async (req, res) => res.json(await q.listDocuments(parse(schemas.documents, req))));

router.get('/documents/:id', async (req, res) => {
  const doc = await q.getDocument(req.params.id);
  if (!doc) throw notFound('Document');
  // Not stored separately; rebuilt from the text for the document view.
  res.json({ ...doc, sentences: splitSentences(doc.cleanText), tokens: tokenizeWords(doc.cleanText) });
});

router.delete('/documents/:id', async (req, res) => {
  if (!(await deleteDocument(req.params.id))) throw notFound('Document');
  res.json({ deleted: true });
});

router.get('/search', async (req, res) => res.json(await q.search(parse(schemas.search, req))));
router.get('/entities', async (req, res) => res.json(await q.listEntities(parse(schemas.entities, req))));

router.get('/entities/:key', async (req, res) => {
  const { source } = parse(schemas.profile, req);
  const profile = await q.entityProfile(req.params.key, source);
  if (!profile) throw notFound('Entity');
  res.json(profile);
});

router.get('/concepts', async (req, res) => res.json(await q.conceptHierarchy(parse(schemas.concepts, req))));

router.get('/graph', async (req, res) => {
  const result = await q.graph(parse(schemas.graph, req));
  if (!result) throw notFound('Graph node');
  res.json(result);
});

router.get('/crawls', async (_req, res) => res.json(await q.listCrawls(30)));

export default router;
