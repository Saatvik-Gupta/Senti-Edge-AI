// Module 2 routes.
//   POST /api/analyze         { text, language?, maxSentences? } -> analysis of pasted text
//   GET  /api/analyze/models  -> which models are configured / loaded
import { Router } from 'express';
import { z } from 'zod';

import { analyzeDocument } from '../analytics/engine.js';
import { modelStatus } from '../analytics/models.js';
import { cleanText } from '../ingestion/cleaner.js';
import { detectLanguage } from '../ingestion/language.js';
import { publicAnalysis } from './ingest.js';

const router = Router();

const schema = z.object({
  text: z.string().trim().min(20, 'Text is too short to analyse').max(50000),
  maxSentences: z.number().int().min(1).max(200).default(80),
});

router.get('/models', (_req, res) => res.json(modelStatus()));

router.post('/', async (req, res, next) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ error: 'Invalid request', issues: parsed.error.issues });

  try {
    const text = cleanText(parsed.data.text);
    const lang = detectLanguage(text);
    const analysis = await analyzeDocument({ text, language: lang.language }, { maxSentences: parsed.data.maxSentences });
    res.json({ ...publicAnalysis(analysis), language: lang.language, languageInfo: lang });
  } catch (err) {
    next(err);
  }
});

export default router;
