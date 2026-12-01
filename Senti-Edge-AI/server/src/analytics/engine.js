// Module 2: AI Analytics Engine.
// NER + Concept Discovery + Sentiment + Relations over one document, combined into a
// single structured analysis (the integrated entity-concept-sentiment representation).
import { splitSentences } from '../ingestion/tokenizer.js';
import { discoverConcepts } from './concepts.js';
import { scriptDistribution } from '../ingestion/language.js';
import { buildGraph, toConcepts, toEntities, toRelations } from './graph.js';
import { extractEntities } from './ner.js';
import { buildRelations, entitySentiment } from './relations.js';
import { analyzeSentiment } from './sentiment.js';

const MIN_SENT_CHARS = 15;
export const DEFAULT_MAX_SENTENCES = 100;

/**
 * Long pages: half the budget from the start (where the main subject is introduced) and
 * the rest spread evenly over the remainder, so the result covers the whole page.
 */
function pickSentences(usable, max) {
  if (usable.length <= max) return usable;
  const head = Math.ceil(max / 2);
  const rest = max - head;
  const step = (usable.length - head) / rest;
  const picked = usable.slice(0, head);
  for (let i = 0; i < rest; i++) picked.push(usable[head + Math.floor(i * step)]);
  return picked;
}

const TYPE_NAMES = { PER: 'person', ORG: 'organisation', LOC: 'location', TERM: 'term' };

/** Code samples on tutorial pages aren't language: "h1 { color: white; }". */
const isCodeLike = (s) => (s.match(/[{}<>;=()]/g)?.length || 0) >= 2 || /[{};]\s*$/.test(s);

function insights({ sentiment, entities, topics, keyphrases, relations }) {
  const out = [];
  const pct = (x) => `${Math.round(x * 100)}%`;
  const d = sentiment;
  out.push(`Overall tone is ${d.label} (polarity ${d.polarity}); ${pct(d.distribution.negative)} of sentences are negative and ${pct(d.distribution.positive)} positive.`);
  if (topics[0]) out.push(`Main topic: ${topics[0].label}${topics[1] && topics[1].score > 0.2 ? `, with ${topics[1].label}` : ''}.`);
  const top = entities.slice(0, 3);
  if (top.length) {
    out.push(`Most mentioned: ${top.map((e) => `${e.text} (${TYPE_NAMES[e.type]}, ${e.mentions}x, ${e.sentiment.label})`).join('; ')}.`);
  }
  const neg = entities.filter((e) => e.mentions >= 2 && e.sentiment.polarity < -0.3)[0];
  if (neg) out.push(`${neg.text} appears in a mostly negative context.`);
  const pos = entities.filter((e) => e.mentions >= 2 && e.sentiment.polarity > 0.3)[0];
  if (pos) out.push(`${pos.text} appears in a mostly positive context.`);
  const rel = relations.find((r) => r.relation === 'co_occurs_with');
  if (rel) out.push(`Strongest link: ${rel.source} and ${rel.target} (${rel.weight} shared sentence${rel.weight > 1 ? 's' : ''}).`);
  if (keyphrases.length) out.push(`Key concepts: ${keyphrases.slice(0, 5).map((k) => k.text).join(', ')}.`);
  return out;
}

/**
 * Analyse one document.
 * @param {{text?: string, sentences?: string[], language?: string}} doc
 * @param {{maxSentences?: number}} [opts]
 */
export async function analyzeDocument(doc, { maxSentences = DEFAULT_MAX_SENTENCES } = {}) {
  const timings = {};
  const t = (k, t0) => (timings[k] = Math.round(performance.now() - t0));

  const all = doc.sentences?.length ? doc.sentences : splitSentences(doc.text || '');
  const sentences = pickSentences(all.filter((s) => s.length >= MIN_SENT_CHARS && !isCodeLike(s)), maxSentences);
  if (!sentences.length) throw Object.assign(new Error('No analysable sentences in the text'), { status: 422 });

  let t0 = performance.now();
  const ner = await extractEntities(sentences);
  t('ner', t0);

  t0 = performance.now();
  const sentiment = await analyzeSentiment(sentences);
  t('sentiment', t0);

  t0 = performance.now();
  const concepts = await discoverConcepts(
    sentences,
    ner.entities.filter((e) => e.type !== 'TERM').map((e) => e.text),
    ner.entities.filter((e) => e.type === 'TERM').map((e) => e.text),
  );
  t('concepts', t0);

  const entities = entitySentiment(ner.entities, sentiment.sentences);
  const relations = buildRelations(entities, concepts.keyphrases, sentences, sentiment.sentences);

  // Most strongly positive / negative sentences as evidence.
  const ranked = sentiment.sentences.map((s, i) => ({ index: i, text: sentences[i], ...s }));
  const highlights = {
    positive: ranked.filter((s) => s.label === 'positive').sort((a, b) => b.polarity - a.polarity).slice(0, 3),
    negative: ranked.filter((s) => s.label === 'negative').sort((a, b) => a.polarity - b.polarity).slice(0, 3),
  };

  const result = {
    language: doc.language || null,
    sentencesAnalysed: sentences.length,
    sentencesTotal: all.length,
    sentiment: sentiment.document,
    entities,
    keywords: concepts.keywords,
    keyphrases: concepts.keyphrases,
    topics: concepts.topics,
    conceptHierarchy: concepts.hierarchy,
    relations,
    highlights,
    sentenceSentiments: sentiment.sentences.map((s, i) => ({ index: i, text: sentences[i], label: s.label, polarity: s.polarity })),
    embedding: concepts.embedding,
    modelsUsed: [...ner.modelsUsed, 'sentiment', 'embeddings'],
    timingsMs: timings,
  };
  result.insights = insights(result);
  result.graph = buildGraph([{
    _id: doc.id || 'text',
    title: doc.title || `${sentences[0].slice(0, 40)}…`,
    url: doc.url,
    script: doc.script || Object.keys(scriptDistribution(sentences.join(' ')))[0],
    entities: toEntities(result),
    concepts: toConcepts(result),
    relations: toRelations(result),
  }], { limit: 60 });
  return result;
}
