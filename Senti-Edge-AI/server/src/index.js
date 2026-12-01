import 'dotenv/config';
import cors from 'cors';
import express from 'express';

import { preloadAll } from './analytics/models.js';
import analyzeRouter from './routes/analyze.js';
import { connectDb } from './kb/db.js';
import ingestRouter from './routes/ingest.js';
import kbRouter from './routes/kb.js';
import ocrRouter from './routes/ocr.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
// Photos are larger than other requests; only the OCR route accepts them.
app.use('/api/ocr', express.json({ limit: '12mb' }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/ingest', ingestRouter);
app.use('/api/analyze', analyzeRouter);
app.use('/api/kb', kbRouter);
app.use('/api/ocr', ocrRouter);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, (err) => {
  // Express 5 passes listen errors here (e.g. port already taken) instead of throwing.
  if (err) {
    console.error(
      err.code === 'EADDRINUSE'
        ? `Port ${PORT} is already in use: another Senti Edge-AI server is probably still running. Stop it or set PORT in server/.env.`
        : `Server failed to start: ${err.message}`,
    );
    process.exit(1);
  }
  console.log(`Senti Edge-AI server running on http://localhost:${PORT}`);
  connectDb();
  if (process.env.PRELOAD_MODELS !== 'false') {
    const t0 = Date.now();
    console.log('Loading AI models in the background (first run downloads ~800 MB)...');
    preloadAll()
      .then(() => console.log(`AI models ready in ${((Date.now() - t0) / 1000).toFixed(1)}s`))
      .catch((err) => console.error('Model preload failed:', err.message));
  }
});
