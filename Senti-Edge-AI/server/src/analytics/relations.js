// Semantic relationship identification + entity-level sentiment.
// Links entities that co-occur in the same sentence (entity-entity) and entities with
// the keyphrases they appear alongside (entity-concept), carrying the sentiment of the
// shared sentences. This is the entity-concept-sentiment layer of the knowledge graph.
import { polarityLabel } from './sentiment.js';

const round = (x) => Math.round(x * 1000) / 1000;
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function entitySentiment(entities, sentenceSentiments) {
  return entities.map((e) => {
    const p = round(mean(e.sentences.map((i) => sentenceSentiments[i]?.polarity ?? 0)));
    return { ...e, sentiment: { label: polarityLabel(p), polarity: p } };
  });
}

export function buildRelations(entities, keyphrases, sentences, sentenceSentiments, { entityLinks = 60, conceptLinks = 30 } = {}) {
  const relations = [];

  // entity <-> entity
  for (let a = 0; a < entities.length; a++) {
    for (let b = a + 1; b < entities.length; b++) {
      const shared = entities[a].sentences.filter((i) => entities[b].sentences.includes(i));
      if (!shared.length) continue;
      const p = round(mean(shared.map((i) => sentenceSentiments[i]?.polarity ?? 0)));
      relations.push({
        source: entities[a].text, sourceType: entities[a].type,
        target: entities[b].text, targetType: entities[b].type,
        relation: 'co_occurs_with', weight: shared.length,
        sentiment: { label: polarityLabel(p), polarity: p },
        evidence: sentences[shared[0]],
      });
    }
  }

  // entity <-> concept (keyphrase)
  const lower = sentences.map((s) => s.toLowerCase());
  for (const e of entities) {
    for (const k of keyphrases) {
      const shared = e.sentences.filter((i) => lower[i].includes(k.text.toLowerCase()));
      if (!shared.length) continue;
      const p = round(mean(shared.map((i) => sentenceSentiments[i]?.polarity ?? 0)));
      relations.push({
        source: e.text, sourceType: e.type,
        target: k.text, targetType: 'CONCEPT',
        relation: 'associated_with', weight: shared.length,
        sentiment: { label: polarityLabel(p), polarity: p },
        evidence: sentences[shared[0]],
      });
    }
  }

  // Sorting is stable, so equal weights stay ordered by the entity's mention count.
  const strongest = (kind, n) => relations.filter((r) => r.relation === kind).sort((x, y) => y.weight - x.weight).slice(0, n);
  return [...strongest('co_occurs_with', entityLinks), ...strongest('associated_with', conceptLinks)];
}
