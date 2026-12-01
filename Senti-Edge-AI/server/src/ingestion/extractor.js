// Main-content extraction (boilerplate removal) and link discovery from HTML.
import { JSDOM, VirtualConsole } from 'jsdom';
import { Readability } from '@mozilla/readability';

const SKIP_EXT = /\.(pdf|jpe?g|png|gif|svg|webp|ico|mp3|mp4|avi|mov|zip|rar|gz|exe|apk|css|js|json|xml|docx?|xlsx?|pptx?)$/i;
const TRACKING = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'ref', 'ref_src']);
const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,td,th,figcaption,dd,dt';
const NOISE = 'script,style,noscript,nav,footer,header,aside,form,iframe,svg,button,select';

const silentConsole = new VirtualConsole(); // swallow jsdom CSS / parse warnings

/** Canonical form used for de-duplicating visits. */
export function normalizeUrl(input) {
  const u = new URL(input);
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) {
    if (TRACKING.has(k.toLowerCase())) u.searchParams.delete(k);
  }
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
  return u.toString();
}

export function baseDomain(host) {
  host = host.toLowerCase().split(':')[0];
  return host.startsWith('www.') ? host.slice(4) : host;
}

const wordCount = (t) => (t ? t.split(/\s+/).filter(Boolean).length : 0);

/** One line per innermost block element, preserving paragraph structure. */
function blockLines(root) {
  const lines = [];
  for (const el of root.querySelectorAll(BLOCKS)) {
    if (el.querySelector(BLOCKS)) continue; // parent block -> its children are taken instead
    const t = el.textContent.replace(/\s+/g, ' ').trim();
    if (t) lines.push(t);
  }
  return lines.join('\n');
}

function meta(doc, ...names) {
  for (const n of names) {
    const el = doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
    const v = el?.getAttribute('content')?.trim();
    if (v) return v;
  }
  return null;
}

export function extract(html, pageUrl) {
  const dom = new JSDOM(html, { url: pageUrl, virtualConsole: silentConsole });
  const doc = dom.window.document;

  // ---- links (before Readability mutates the DOM) ----
  const links = [];
  const seen = new Set();
  for (const a of doc.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href').trim();
    if (/^(mailto:|tel:|javascript:|#|data:)/i.test(href)) continue;
    let abs;
    try {
      abs = new URL(href, pageUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(abs.protocol) || SKIP_EXT.test(abs.pathname)) continue;
    const n = normalizeUrl(abs.href);
    if (!seen.has(n)) {
      seen.add(n);
      links.push(n);
    }
  }

  let title = meta(doc, 'og:title', 'twitter:title') || doc.title?.trim() || null;
  let author = meta(doc, 'author', 'article:author');
  let date = meta(doc, 'article:published_time', 'datePublished', 'pubdate', 'date');
  const fallbackDoc = doc.cloneNode(true);

  // ---- main content via Readability (article pages) ----
  let text = null;
  try {
    const art = new Readability(doc, { charThreshold: 200 }).parse();
    if (art?.content) {
      text = blockLines(JSDOM.fragment(art.content)) || art.textContent;
      title = art.title || title;
      author = art.byline || author;
      date = art.publishedTime || date;
    }
  } catch {
    /* fall through */
  }

  // ---- fallback for listing / home pages ----
  // On article pages Readability captures the story. On home / section pages it grabs a
  // single block, so if the whole (noise-stripped) page has far more text, use that.
  if (fallbackDoc.body) {
    fallbackDoc.querySelectorAll(NOISE).forEach((el) => el.remove());
    const fb = blockLines(fallbackDoc.body);
    const rw = wordCount(text);
    if (rw < 50 ? wordCount(fb) > rw : wordCount(fb) > 3 * rw) text = fb;
  }

  dom.window.close();
  return { text, title, author, date, links };
}
