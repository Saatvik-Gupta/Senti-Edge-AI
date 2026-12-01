// HTTP fetching with robots.txt support, timeouts, size caps and content-type checks.
import robotsParser from 'robots-parser';

// Honest bot identification. Some sites (e.g. Wikipedia) reject bots without contact
// info; set SENTI_CRAWLER_CONTACT to a project URL or email to comply.
const CONTACT = (process.env.SENTI_CRAWLER_CONTACT || '').trim();
export const USER_AGENT = `SentiEdgeAI-Crawler/1.0 (academic research project${CONTACT ? '; ' + CONTACT : ''})`;

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per page
const HTML_TYPES = ['text/html', 'application/xhtml+xml'];

export class Fetcher {
  constructor({ timeoutMs, respectRobots, signal }) {
    this.timeoutMs = timeoutMs;
    this.respectRobots = respectRobots;
    this.signal = signal;
    this.robots = new Map(); // origin -> Promise<parser|null>
  }

  #get(url) {
    const signals = [AbortSignal.timeout(this.timeoutMs)];
    if (this.signal) signals.push(this.signal);
    return fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.any(signals),
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        'Accept-Language': 'en,hi;q=0.9,mr;q=0.8,gu;q=0.8,*;q=0.5',
      },
    });
  }

  // ---------------- robots.txt ----------------
  async allowed(url) {
    if (!this.respectRobots) return true;
    const { origin } = new URL(url);
    if (!this.robots.has(origin)) this.robots.set(origin, this.#loadRobots(origin));
    const rp = await this.robots.get(origin);
    return rp ? rp.isAllowed(url, USER_AGENT) !== false : true;
  }

  async #loadRobots(origin) {
    const robotsUrl = `${origin}/robots.txt`;
    try {
      const r = await this.#get(robotsUrl);
      if (!r.ok) return null; // no robots.txt -> allow all
      return robotsParser(robotsUrl, await r.text());
    } catch {
      return null; // unreachable robots.txt -> allow all
    }
  }

  // ---------------- page fetch ----------------
  async fetch(url) {
    try {
      const r = await this.#get(url);
      const ctype = (r.headers.get('content-type') || '').toLowerCase();
      if (!r.ok) {
        await r.body?.cancel();
        return { url, finalUrl: r.url, status: r.status, html: null, error: `http_${r.status}` };
      }
      if (!HTML_TYPES.some((t) => ctype.includes(t))) {
        await r.body?.cancel();
        return { url, finalUrl: r.url, status: r.status, html: null, error: 'not_html' };
      }

      const reader = r.body.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BYTES) {
          await reader.cancel();
          return { url, finalUrl: r.url, status: r.status, html: null, error: 'too_large' };
        }
        chunks.push(value);
      }
      const html = decode(Buffer.concat(chunks), ctype);
      return { url, finalUrl: r.url, status: r.status, html, error: null };
    } catch (e) {
      const error =
        e.name === 'TimeoutError' ? 'timeout'
        : e.name === 'AbortError' ? 'aborted'
        : `network_error:${e.cause?.code || e.name}`;
      return { url, finalUrl: url, status: null, html: null, error };
    }
  }
}

function decode(buf, ctype) {
  let charset = ctype.match(/charset=([^;\s]+)/)?.[1];
  if (!charset) {
    // Sniff <meta charset> in the first few KB.
    const head = buf.subarray(0, 4096).toString('latin1');
    charset = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  }
  try {
    return new TextDecoder(charset || 'utf-8').decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}
