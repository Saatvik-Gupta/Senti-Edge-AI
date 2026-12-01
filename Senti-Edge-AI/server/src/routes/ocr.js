// POST /api/ocr  { image: "data:image/png;base64,...", languages: ["en","hi"] }
//   -> { text, confidence, words, urls, languages, ms }
import { Router } from 'express';
import { z } from 'zod';

import { OCR_LANGUAGES, readImage } from '../ocr/ocr.js';

const router = Router();
const MAX_BYTES = 8 * 1024 * 1024;
const DATA_URL = /^data:image\/(png|jpe?g|webp|bmp|gif);base64,([A-Za-z0-9+/=]+)$/;

const schema = z.object({
  image: z.string().regex(DATA_URL, 'Upload a PNG, JPEG, WebP, BMP or GIF image'),
  languages: z.array(z.enum(Object.keys(OCR_LANGUAGES))).min(1).max(4).default(['en', 'hi']),
});

router.post('/', async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ error: parsed.error.issues.map((i) => i.message).join('; ') });

  const bytes = Buffer.from(parsed.data.image.match(DATA_URL)[2], 'base64');
  if (bytes.length > MAX_BYTES) return res.status(413).json({ error: 'The image is larger than 8 MB.' });

  try {
    res.json(await readImage(bytes, parsed.data.languages));
  } catch (err) {
    res.status(422).json({ error: `Could not read this image: ${err.message}` });
  }
});

export default router;
