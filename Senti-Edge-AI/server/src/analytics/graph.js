// Builds a knowledge graph from the given pages or text and nothing else: no global
// totals and no other sources are consulted. Dots whose text isn't in the page's own
// script are left out, so a Hindi page gives a Hindi graph.
import { scriptDistribution } from '../ingestion/language.js';
import { labelRelation } from './relationLabels.js';
import { polarityLabel } from './sentiment.js';

const round = (x) => Math.round(x * 1000) / 1000;
const norm = (t) => t.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

export const PAGE_PREFIX = 'PAGE:';
const REAL_LINK_SHARE = 0.6;
export const entityKey = (type, text) => `${type}:${norm(text)}`;
export const conceptKey = (text) => `CONCEPT:${norm(text)}`;

export function toEntities(analysis) {
  return analysis.entities.map((e) => ({
    key: entityKey(e.type, e.text), text: e.text, type: e.type,
    mentions: e.mentions, polarity: e.sentiment.polarity, score: e.score,
  }));
}

export function toConcepts(analysis) {
  return analysis.keyphrases.map((k) => ({
    key: conceptKey(k.text), text: k.text, topic: k.topic, count: k.count, score: k.score,
  }));
}

export function toRelations(analysis) {
  return analysis.relations.map((r) => {
    let a = { text: r.source, type: r.sourceType, key: entityKey(r.sourceType, r.source) };
    let b = r.targetType === 'CONCEPT'
      ? { text: r.target, type: 'CONCEPT', key: conceptKey(r.target) }
      : { text: r.target, type: r.targetType, key: entityKey(r.targetType, r.target) };
    // Co-occurrence has no direction: use one order so A-B and B-A are the same edge.
    if (r.relation === 'co_occurs_with' && a.key > b.key) [a, b] = [b, a];
    return {
      key: `${a.key}|${r.relation}|${b.key}`, relation: r.relation,
      source: a.text, sourceKey: a.key, sourceType: a.type,
      target: b.text, targetKey: b.key, targetType: b.type,
      weight: r.weight, polarity: r.sentiment.polarity, evidence: r.evidence,
    };
  });
}

const dominantScript = (text) => Object.keys(scriptDistribution(text))[0];

/** Text with no letters (or an unknown page script) is not filtered out. */
function inScript(text, script) {
  if (!script) return true;
  const found = dominantScript(text);
  return !found || found === script;
}

/**
 * @param {object[]} docs  each with _id, title, url, script, entities, concepts, relations
 * @param {object} opts
 * @param {number} opts.limit    maximum links
 * @param {string} [opts.center] an entity or concept key: show only what's around it
 * @param {number} [opts.depth]  hops from the center
 */
export function buildGraph(docs, { limit, center, depth = 1 }) {
  const pages = docs.map((d) => ({
    d,
    pageKey: PAGE_PREFIX + d._id,
    entities: d.entities.filter((e) => inScript(e.text, d.script)).sort((a, b) => b.mentions - a.mentions),
    concepts: d.concepts.filter((c) => inScript(c.text, d.script)).sort((a, b) => b.score - a.score),
  }));

  // Links between entities/concepts, only where both ends survived the script filter.
  const allowed = new Map();
  for (const p of pages) {
    for (const e of p.entities) allowed.set(e.key, { key: e.key, text: e.text, type: e.type });
    for (const c of p.concepts) allowed.set(c.key, { key: c.key, text: c.text, type: 'CONCEPT' });
  }
  const merged = new Map();
  for (const { d } of pages) {
    for (const r of d.relations) {
      if (!allowed.has(r.sourceKey) || !allowed.has(r.targetKey)) continue;
      const cur = merged.get(r.key) || { key: r.key, source: r.sourceKey, target: r.targetKey, relation: r.relation, weight: 0, polaritySum: 0, evidence: r.evidence };
      cur.weight += r.weight;
      cur.polaritySum += r.polarity * r.weight;
      merged.set(r.key, cur);
    }
  }
  const links = [...merged.values()]
    .sort((a, b) => b.weight - a.weight)
    .map(({ polaritySum, ...l }) => {
      const polarity = round(polaritySum / l.weight);
      // What the link means, read from the sentence behind it.
      const rel = labelRelation({ evidence: l.evidence, relation: l.relation, a: allowed.get(l.source), b: allowed.get(l.target) });
      return { ...l, polarity, sentimentLabel: polarityLabel(polarity), rel };
    });

  const nodes = new Map();
  const edges = [];
  const add = (node) => {
    if (!nodes.has(node.key)) nodes.set(node.key, node);
  };
  const pageNode = ({ d, pageKey }) => add({ key: pageKey, text: d.title || d.url, type: 'PAGE' });
  const mention = (pageKey, key, weight, polarity) => edges.push({
    key: `${pageKey}|${key}`, source: pageKey, target: key, relation: 'mentions',
    weight, polarity, sentimentLabel: polarityLabel(polarity),
  });

  if (center) {
    if (!allowed.has(center)) return { center, nodes: [], edges: [] };
    add(allowed.get(center));
    let frontier = new Set([center]);
    const taken = new Set();
    for (let hop = 0; hop < depth && edges.length < limit; hop++) {
      const next = new Set();
      for (const l of links) {
        if (edges.length >= limit) break;
        if (taken.has(l.key) || !(frontier.has(l.source) || frontier.has(l.target))) continue;
        taken.add(l.key);
        add(allowed.get(l.source));
        add(allowed.get(l.target));
        edges.push(l);
        next.add(l.source);
        next.add(l.target);
      }
      frontier = next;
    }
    for (const p of pages) {
      const hit = p.entities.find((e) => e.key === center) || p.concepts.find((c) => c.key === center);
      if (hit && edges.length < limit) {
        pageNode(p);
        mention(p.pageKey, center, hit.mentions ?? hit.count, hit.polarity ?? 0);
      }
    }
    return { center, nodes: [...nodes.values()], edges };
  }

  // Real connections say the most, so they get first claim on the space.
  const picked = links.slice(0, Math.ceil(limit * REAL_LINK_SHARE));
  for (const l of picked) {
    add(allowed.get(l.source));
    add(allowed.get(l.target));
  }
  edges.push(...picked);

  // Every page links to its main items, in turn, so one long page can't crowd out the others.
  // Items already on the graph are preferred, since those links tie the picture together.
  const queues = pages.map((p) => {
    const items = [...p.entities, ...p.concepts];
    pageNode(p);
    return {
      pageKey: p.pageKey,
      items: [...items.filter((n) => nodes.has(n.key)), ...items.filter((n) => !nodes.has(n.key))],
    };
  });
  const seen = new Set();
  while (edges.length < limit && queues.some((q) => q.items.length)) {
    for (const q of queues) {
      if (edges.length >= limit) break;
      const n = q.items.shift();
      if (!n || seen.has(`${q.pageKey}|${n.key}`)) continue;
      seen.add(`${q.pageKey}|${n.key}`);
      add(allowed.get(n.key));
      mention(q.pageKey, n.key, n.mentions ?? n.count, n.polarity ?? 0);
    }
  }
  return { center: null, nodes: [...nodes.values()], edges };
}
