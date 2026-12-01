// Module 1 (+ optional Module 2) routes.
//   POST /api/ingest         -> full result JSON once crawling (and analysis) finishes
//   POST /api/ingest/stream  -> NDJSON live progress events, then {event:'result', data}
// With `analyze: true`, each accepted document is queued for the AI Analytics Engine
// while the crawl continues; `analysis` events stream back as each one completes.
import { Router } from 'express';

import { analyzeDocument } from '../analytics/engine.js';
import { crawlConfigSchema } from '../ingestion/config.js';
import { ingest } from '../ingestion/pipeline.js';
import { dbError, isConnected } from '../kb/db.js';
import { finishCrawl, saveDocument, startCrawl } from '../kb/store.js';

const router = Router();

function parseConfig(req, res) {
  const parsed = crawlConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ error: 'Invalid request', issues: parsed.error.issues });
    return null;
  }
  return parsed.data;
}

/** Abort the crawl if the client disconnects before we finish. */
function abortOnDisconnect(res) {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });
  return controller.signal;
}

/** The 384-d embedding is kept for the knowledge base, not sent to the browser. */
export const publicAnalysis = ({ embedding: _e, ...rest }) => rest;

/** Serial analysis queue: models run one document at a time to bound CPU / memory. */
function analysisQueue(config, signal, send, crawlId) {
  let chain = Promise.resolve();
  let done = 0;
  return {
    push(doc) {
      chain = chain.then(async () => {
        if (signal.aborted) return;
        let analysis;
        try {
          analysis = await analyzeDocument(doc, { maxSentences: config.maxSentencesPerDoc });
          doc.analysis = publicAnalysis(analysis);
          send({ event: 'analysis', docId: doc.id, completed: ++done, analysis: doc.analysis });
        } catch (err) {
          doc.analysisError = err.message;
          send({ event: 'analysis_error', docId: doc.id, completed: ++done, error: err.message });
          return;
        }
        if (!config.saveToKb) return;
        try {
          await saveDocument(doc, analysis, crawlId);
          doc.saved = true;
          send({ event: 'saved', docId: doc.id });
        } catch (err) {
          doc.saveError = err.message;
          send({ event: 'save_error', docId: doc.id, error: err.message });
        }
      });
    },
    drain: () => chain,
  };
}

async function run(config, res, send) {
  const signal = abortOnDisconnect(res);
  const crawl = config.saveToKb ? await startCrawl(config) : null;
  const queue = config.analyze || config.saveToKb ? analysisQueue(config, signal, send, crawl?._id) : null;
  const result = await ingest(config, {
    onProgress: send,
    signal,
    onDocument: queue ? (doc) => queue.push(doc) : undefined,
  });
  if (queue) {
    send({ event: 'analysis_wait', pending: result.documents.filter((d) => !d.analysis && !d.analysisError).length });
    await queue.drain();
  }
  if (crawl) await finishCrawl(crawl._id, result.stats);
  for (const s of result.seeds) s.saved = result.documents.filter((d) => d.seedUrl === s.url && d.saved).length;
  return result;
}

/** Saving was requested but the database is down: fail now, before any crawling. */
function rejectIfKbDown(config, res) {
  if (!config.saveToKb || isConnected()) return false;
  res.status(503).json({ error: `Cannot save: the Knowledge Base is not connected. ${dbError() || ''}`.trim() });
  return true;
}

router.post('/', async (req, res) => {
  const config = parseConfig(req, res);
  if (!config || rejectIfKbDown(config, res)) return;
  const result = await run(config, res, () => {});
  if (!res.headersSent && !res.destroyed) res.json(result);
});

router.post('/stream', async (req, res) => {
  const config = parseConfig(req, res);
  if (!config || rejectIfKbDown(config, res)) return;

  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Accel-Buffering': 'no',
  });
  const send = (obj) => {
    if (!res.destroyed) res.write(JSON.stringify(obj) + '\n');
  };

  const result = await run(config, res, send);
  send({ event: 'result', data: result });
  res.end();
});

export default router;
