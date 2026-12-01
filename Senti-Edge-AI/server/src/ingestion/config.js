// User-facing configuration for an ingestion (crawl) job, validated with zod.
import { z } from 'zod';

export const MAX_DEPTH_LIMIT = 5;
export const MAX_PAGES_LIMIT = 500;

const httpUrl = z
  .string()
  .trim()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), 'Only http/https URLs are allowed');

export const crawlConfigSchema = z.object({
  urls: z.array(httpUrl).min(1).max(20),
  // 0 = only the given URLs, 1 = also pages linked from them, etc.
  maxDepth: z.number().int().min(0).max(MAX_DEPTH_LIMIT).default(1),
  // Upper bound on pages fetched across all levels.
  maxPages: z.number().int().min(1).max(MAX_PAGES_LIMIT).default(30),
  // How many new links to follow from each page. Keeps one link-heavy page (e.g. a
  // home page) from using the whole budget, so deeper levels are actually reached.
  maxLinksPerPage: z.number().int().min(1).max(200).default(10),
  // Follow links only within the seed URLs' domains.
  sameDomain: z.boolean().default(true),
  respectRobots: z.boolean().default(true),
  concurrency: z.number().int().min(1).max(20).default(5),
  timeoutMs: z.number().int().min(2000).max(60000).default(15000),
  // Pages with fewer clean words than this are discarded.
  minWords: z.number().int().min(1).default(30),
  // Optional ISO-639-1 filter, e.g. ['en','hi','mr','gu']. Empty/null = keep all.
  languages: z
    .array(z.string().trim().toLowerCase())
    .nullish()
    .transform((v) => (v && v.length ? v : null)),
  includeTokens: z.boolean().default(true),
  // Module 2: run the AI Analytics Engine on every accepted document.
  analyze: z.boolean().default(false),
  maxSentencesPerDoc: z.number().int().min(5).max(200).default(100),
  // Module 3: store analysed documents in the Knowledge Base (implies analyze).
  saveToKb: z.boolean().default(false),
});
