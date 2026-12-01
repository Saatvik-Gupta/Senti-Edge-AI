// Module 1 orchestrator: crawl URLs level-by-level -> extract -> validate -> clean
// -> detect language -> de-duplicate -> tokenise -> structured documents.
// Nothing is written to disk; every result lives in memory and is returned to the caller.
import { createHash } from 'node:crypto';

import { cleanText } from './cleaner.js';
import { Deduplicator } from './dedup.js';
import { baseDomain, extract, normalizeUrl } from './extractor.js';
import { Fetcher } from './fetcher.js';
import { detectLanguage } from './language.js';
import { splitSentences, tokenizeWords } from './tokenizer.js';

const MIN_WORDS_SEED = 5; // the user asked for this page by name, so keep it unless it's truly empty
const hostOf = (url) => baseDomain(new URL(url).host);

export class IngestionPipeline {
  /**
   * @param {object} config      validated crawl config (see config.js)
   * @param {object} [opts]
   * @param {(event: object) => void} [opts.onProgress]  live progress events
   * @param {AbortSignal} [opts.signal]                   cancels the crawl
   * @param {(doc: object) => void} [opts.onDocument]     receives each accepted full document
   */
  constructor(config, { onProgress, signal, onDocument } = {}) {
    this.cfg = config;
    this.onProgress = onProgress || (() => {});
    this.onDocument = onDocument || (() => {});
    this.signal = signal;
    this.documents = [];
    this.skippedPages = [];
    this.stats = { pagesFetched: 0, documentsAccepted: 0, skipped: {}, languages: {}, pagesPerDepth: {}, durationSeconds: 0, aborted: false };
    this.dedup = new Deduplicator();
    this.visited = new Set();
    this.seedDomains = new Set(config.urls.map(hostOf));
    // First path segment of each seed, e.g. https://www.bbc.com/marathi -> /marathi
    this.seedSections = config.urls
      .map((u) => ({ host: hostOf(u), prefix: '/' + (new URL(u).pathname.split('/')[1] || '') }))
      .filter((s) => s.prefix !== '/');
  }

  async run() {
    const start = performance.now();
    let frontier = [];
    for (const u of this.cfg.urls) {
      const n = normalizeUrl(u);
      if (!this.visited.has(n)) {
        this.visited.add(n);
        frontier.push({ url: n, parent: null, seed: n });
      }
    }

    const fetcher = new Fetcher({ timeoutMs: this.cfg.timeoutMs, respectRobots: this.cfg.respectRobots, signal: this.signal });

    for (let depth = 0; depth <= this.cfg.maxDepth; depth++) {
      const budget = this.cfg.maxPages - this.stats.pagesFetched;
      if (!frontier.length || budget <= 0 || this.signal?.aborted) break;
      frontier = frontier.slice(0, budget);
      this.onProgress({ event: 'level_start', depth, urls: frontier.length });

      // Keep per-page link lists in frontier order so the next level is deterministic.
      const childLinks = new Array(frontier.length);
      await runWithConcurrency(frontier, this.cfg.concurrency, async ({ url, parent, seed }, idx) => {
        if (this.signal?.aborted) return;
        childLinks[idx] = { parent: url, seed, links: await this.#process(fetcher, url, parent, depth, seed) };
      });

      frontier = [];
      if (depth < this.cfg.maxDepth) {
        for (const entry of childLinks) {
          if (!entry) continue;
          let taken = 0;
          for (const link of this.#prioritise(entry.links)) {
            if (taken >= this.cfg.maxLinksPerPage) break;
            if (!this.visited.has(link) && this.#inScope(link)) {
              this.visited.add(link);
              frontier.push({ url: link, parent: entry.parent, seed: entry.seed });
              taken++;
            }
          }
        }
      }
    }

    this.stats.aborted = Boolean(this.signal?.aborted);
    this.stats.durationSeconds = Math.round((performance.now() - start) / 10) / 100;
    this.onProgress({ event: 'done', stats: this.stats });
    // What happened to each URL the user entered, so a failure can be explained.
    const seeds = [...new Set(this.cfg.urls.map(normalizeUrl))].map((url) => ({
      url,
      documents: this.documents.filter((d) => d.seedUrl === url).length,
      reason: this.skippedPages.find((p) => p.url === url && p.depth === 0)?.reason || null,
    }));
    return { documents: this.documents, skippedPages: this.skippedPages, stats: this.stats, seeds };
  }

  // ------------------------------------------------------------------ helpers
  /** Links inside a seed URL's own section (e.g. /marathi/...) first, then the rest.
   *  Header menus usually come first in the HTML and point to unrelated sections. */
  #prioritise(links) {
    const inSection = (l) => {
      const u = new URL(l);
      return this.seedSections.some((s) => hostOf(l) === s.host && u.pathname.startsWith(s.prefix));
    };
    const first = [];
    const rest = [];
    for (const l of links) (inSection(l) ? first : rest).push(l);
    return first.concat(rest);
  }

  #inScope(url) {
    if (!this.cfg.sameDomain) return true;
    const host = hostOf(url);
    for (const d of this.seedDomains) if (host === d || host.endsWith('.' + d)) return true;
    return false;
  }

  #skip(url, depth, reason) {
    const key = reason.split(':')[0];
    this.stats.skipped[key] = (this.stats.skipped[key] || 0) + 1;
    this.skippedPages.push({ url, depth, reason });
    this.onProgress({ event: 'page', url, depth, status: 'skipped', reason });
  }

  /** Fetch + process one page. Returns outgoing links. */
  async #process(fetcher, url, parent, depth, seed) {
    if (!(await fetcher.allowed(url))) {
      this.#skip(url, depth, 'blocked_by_robots');
      return [];
    }
    const res = await fetcher.fetch(url);
    if (res.error === 'aborted') return [];

    this.stats.pagesFetched++;
    this.stats.pagesPerDepth[depth] = (this.stats.pagesPerDepth[depth] || 0) + 1;
    if (res.error || !res.html) {
      this.#skip(url, depth, res.error || 'empty_response');
      return [];
    }

    let ext;
    try {
      ext = extract(res.html, res.finalUrl);
    } catch (e) {
      this.#skip(url, depth, `parse_error:${e.message}`);
      return [];
    }

    const doc = this.#buildDocument(ext, url, parent, depth, seed);
    if (doc) {
      this.onProgress({ event: 'page', url, depth, status: 'accepted', linksFound: ext.links.length, document: summary(doc) });
      this.onDocument(doc);
    }
    return ext.links;
  }

  /** Validation -> cleaning -> language -> dedup -> tokenise. Returns the document or null. */
  #buildDocument(ext, url, parent, depth, seed) {
    if (!ext.text) return this.#skip(url, depth, 'no_main_content'), null;

    const text = cleanText(ext.text);
    const words = tokenizeWords(text);
    const minWords = depth === 0 ? Math.min(this.cfg.minWords, MIN_WORDS_SEED) : this.cfg.minWords;
    if (words.length < minWords) return this.#skip(url, depth, `too_short:${words.length}_words`), null;

    const lang = detectLanguage(text);
    if (this.cfg.languages && !this.cfg.languages.includes(lang.language)) {
      return this.#skip(url, depth, `language_filtered:${lang.language}`), null;
    }

    const dup = this.dedup.checkAndAdd(text);
    if (dup) return this.#skip(url, depth, dup), null;

    const sentences = splitSentences(text);
    const doc = {
      id: createHash('sha1').update(url).digest('hex').slice(0, 16),
      url,
      parentUrl: parent,
      seedUrl: seed,
      depth,
      domain: hostOf(url),
      title: ext.title,
      author: ext.author,
      publishedDate: ext.date,
      fetchedAt: new Date().toISOString(),
      language: lang.language,
      languageConfidence: lang.confidence,
      script: lang.script,
      scriptDistribution: lang.scriptDistribution,
      cleanText: text,
      sentences,
      tokens: this.cfg.includeTokens ? words : undefined,
      wordCount: words.length,
      sentenceCount: sentences.length,
      linksFound: ext.links.length,
    };
    this.documents.push(doc);
    this.stats.documentsAccepted++;
    this.stats.languages[lang.language] = (this.stats.languages[lang.language] || 0) + 1;
    return doc;
  }
}

/** Lightweight version of a document for progress events. */
function summary(d) {
  const { cleanText: _t, sentences: _s, tokens: _k, ...rest } = d;
  return { ...rest, preview: d.cleanText.slice(0, 280) };
}

async function runWithConcurrency(items, limit, worker) {
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

export const ingest = (config, opts) => new IngestionPipeline(config, opts).run();
