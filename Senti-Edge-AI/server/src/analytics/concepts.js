// Concept Discovery with multilingual Sentence-BERT embeddings:
//   * keywords    - single terms most semantically central to the document
//   * keyphrases  - multi-word phrases, diversified with MMR (KeyBERT-style)
//   * topics      - zero-shot topic categories via similarity to a topic taxonomy
//   * hierarchy   - each keyphrase attached to its closest topic (topic -> concepts)
import { getModel } from './models.js';
import { isLinker, isStopword } from './stopwords.js';

const WORD = /[\p{L}\p{M}\p{N}]+(?:['\-][\p{L}\p{M}\p{N}]+)*/gu;
const MAX_CANDIDATES = 150;
const TOPIC_MIN_SIM = 0.3; // below this a keyphrase is filed under "General"
const round = (x) => Math.round(x * 1000) / 1000;

// Each topic is described by short prototype sentences (English + Hindi). The
// paraphrase model compares sentences best, and maps all its languages into one space,
// so Marathi / Gujarati / Bengali text matches too. Topic score = best prototype match.
const TAXONOMY = [
  ['Politics & Governance', [
    'News about elections, political parties, the prime minister, the opposition and parliament.',
    'Government policy, ministers and political leaders criticising each other.',
    'चुनाव, राजनीतिक दल, प्रधानमंत्री, विपक्ष के नेता और संसद से जुड़ी ख़बर।',
    'बीजेपी और कांग्रेस के नेताओं ने एक-दूसरे पर आरोप लगाए।']],
  ['Economy & Business', [
    'News about the economy, inflation, markets, companies, trade and jobs.',
    'अर्थव्यवस्था, महंगाई, शेयर बाज़ार, कंपनियों और व्यापार की ख़बर।']],
  ['Sports', [
    'Sports news about cricket, football, matches, players and tournaments.',
    'क्रिकेट मैच, खिलाड़ी, टीम और टूर्नामेंट की खेल ख़बर।']],
  ['Health & Medicine', [
    'Health news about diseases, hospitals, doctors, medicines and treatment.',
    'बीमारी, अस्पताल, डॉक्टर, दवा और इलाज से जुड़ी स्वास्थ्य ख़बर।']],
  ['Science & Technology', [
    'Technology news about artificial intelligence, the internet, smartphones, cyber security and space research.',
    'एआई, इंटरनेट, स्मार्टफ़ोन, साइबर सुरक्षा और अंतरिक्ष से जुड़ी तकनीक की ख़बर।']],
  ['Education', [
    'Education news about schools, universities, students, teachers and exams.',
    'स्कूल, विश्वविद्यालय, छात्रों, शिक्षकों और परीक्षा से जुड़ी शिक्षा की ख़बर।']],
  ['Environment & Climate', [
    'Environment news about climate change, pollution, forests and wildlife.',
    'जलवायु परिवर्तन, प्रदूषण, जंगल और वन्यजीवों से जुड़ी पर्यावरण की ख़बर।']],
  ['Weather & Disasters', [
    'Weather news about rain, monsoon, cyclones, floods and earthquakes.',
    'बारिश, मानसून, चक्रवात, बाढ़ और भूकंप से जुड़ी मौसम की ख़बर।']],
  ['Crime & Law', [
    'Crime news about police, arrests, murder, fraud, courts and judges.',
    'पुलिस, गिरफ़्तारी, हत्या, धोखाधड़ी, अदालत और जज से जुड़ी अपराध की ख़बर।']],
  ['International Affairs', [
    'International news about foreign countries, wars, diplomacy and global leaders.',
    'विदेश, युद्ध, कूटनीति और दूसरे देशों के नेताओं से जुड़ी अंतरराष्ट्रीय ख़बर।']],
  ['Entertainment & Culture', [
    'Entertainment news about films, actors, music, celebrities and festivals.',
    'फ़िल्म, अभिनेता, संगीत, सेलिब्रिटी और त्योहारों से जुड़ी मनोरंजन की ख़बर।']],
  ['Agriculture & Rural', [
    'News about farmers, crops, agriculture and villages.',
    'किसानों, फसल, खेती और गांवों से जुड़ी ख़बर।']],
  ['Society & Rights', [
    'News about women, caste, religion, human rights and social issues in communities.',
    'महिलाओं, जाति, धर्म, मानवाधिकार और समाज के मुद्दों से जुड़ी ख़बर।']],
  ['Infrastructure & Transport', [
    'News about roads, railways, airports, construction projects and transport accidents.',
    'सड़क, रेलवे, हवाई अड्डे, निर्माण परियोजनाओं और हादसों से जुड़ी ख़बर।']],
];

let taxonomyVectors = null; // [topicIndex][prototypeIndex] -> vector

async function loadTaxonomy() {
  const flat = TAXONOMY.flatMap(([, protos], t) => protos.map((p) => [t, p]));
  const vecs = await embed(flat.map(([, p]) => p));
  const grouped = TAXONOMY.map(() => []);
  flat.forEach(([t], i) => grouped[t].push(vecs[i]));
  return grouped;
}

/** Similarity of a vector to each topic (best-matching prototype). */
const topicSims = (vec) => taxonomyVectors.map((protos) => Math.max(...protos.map((p) => dot(p, vec))));

async function embed(texts) {
  const model = await getModel('embeddings');
  const vectors = [];
  for (let i = 0; i < texts.length; i += 32) {
    const out = await model(texts.slice(i, i + 32), { pooling: 'mean', normalize: true });
    vectors.push(...out.tolist());
  }
  return vectors;
}

/** Embed a search query into the same space as the document vectors. */
export const embedQuery = async (text) => (await embed([text]))[0];

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

function meanVector(vectors) {
  const v = new Array(vectors[0].length).fill(0);
  for (const x of vectors) for (let i = 0; i < v.length; i++) v[i] += x[i];
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}

/** Candidate n-grams (1-3 words) that don't start/end with a stopword. */
function candidates(sentences, entityTexts, terms) {
  const known = new Set(terms);
  // "Posted13": a timestamp stuck to a word. "voteForeign": two words stuck together by the
  // page's HTML (real names like JavaScript are kept). "Gandhi's": an unfinished phrase.
  const isJunk = (w) => /^[A-Za-z]*[a-z]\d+$/.test(w) || (/[a-z][A-Z][a-z]/.test(w) && !known.has(w));
  const bare = (w) => w.toLowerCase().replace(/'s$/, '');
  const counts = new Map(); // key -> {text, count, n}
  const add = (words) => {
    const text = words.join(' ');
    const key = text.toLowerCase();
    const c = counts.get(key) || { text, count: 0, n: words.length };
    c.count++;
    counts.set(key, c);
  };
  for (const s of sentences) {
    const words = s.match(WORD) || [];
    for (let i = 0; i < words.length; i++) {
      for (let n = 1; n <= 3 && i + n <= words.length; n++) {
        const gram = words.slice(i, i + n);
        if (isStopword(gram[0]) || isStopword(gram[n - 1])) continue;
        // Inside a phrase only a genitive/connective is allowed ("आंखों का धोखा"),
        // which rejects clause fragments like "बाइनेंस ने हैकिंग" / "पार किया आंध्र".
        if (n === 3 && isStopword(gram[1]) && !isLinker(gram[1])) continue;
        if (gram.some((w) => /^\p{N}+$/u.test(w) || [...w].length < 2 || isJunk(w))) continue;
        if (/'s$/i.test(gram[n - 1])) continue;
        add(gram);
      }
    }
  }
  // Entities are already covered by NER; keep them (and phrases built around them) out.
  const entityWords = new Set(entityTexts.flatMap((t) => t.toLowerCase().split(/\s+/)));
  return [...counts.values()]
    .filter((c) => !c.text.split(' ').some((w) => entityWords.has(bare(w))))
    .filter((c) => (c.n === 1 ? c.count >= 2 : true))
    .sort((a, b) => b.count * b.n - a.count * a.n)
    .slice(0, MAX_CANDIDATES);
}

/** Maximal Marginal Relevance: relevant but mutually diverse picks. */
function mmr(items, k, lambda = 0.65) {
  const picked = [];
  const pool = [...items];
  while (picked.length < k && pool.length) {
    let best = 0;
    let bestScore = -Infinity;
    pool.forEach((c, i) => {
      const redundancy = picked.length ? Math.max(...picked.map((p) => dot(p.vec, c.vec))) : 0;
      const s = lambda * c.relevance - (1 - lambda) * redundancy;
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    });
    picked.push(pool.splice(best, 1)[0]);
  }
  return picked;
}

/**
 * @param {string[]} sentences
 * @param {string[]} entityTexts  entity strings found by NER (excluded from keyphrases)
 */
export async function discoverConcepts(sentences, entityTexts = [], terms = []) {
  if (!taxonomyVectors) taxonomyVectors = await loadTaxonomy();

  const sentVecs = await embed(sentences);
  const docVec = meanVector(sentVecs);

  const cands = candidates(sentences, entityTexts, terms);
  const candVecs = cands.length ? await embed(cands.map((c) => c.text)) : [];
  const scored = cands.map((c, i) => {
    const rel = dot(candVecs[i], docVec);
    return { ...c, vec: candVecs[i], relevance: rel * (1 + 0.15 * Math.log(c.count)) };
  });

  const keywords = scored
    .filter((c) => c.n === 1)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 12)
    .map((c) => ({ text: c.text, score: round(c.relevance), count: c.count }));

  // ---- topics (softmax over taxonomy similarities) ----
  const sims = topicSims(docVec);
  const exps = sims.map((s) => Math.exp(s / 0.05));
  const z = exps.reduce((a, b) => a + b, 0);
  const topics = TAXONOMY.map(([label], i) => ({ label, score: round(exps[i] / z), similarity: round(sims[i]) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // ---- keyphrases + concept hierarchy ----
  const phrasePool = scored.filter((c) => c.n > 1).sort((a, b) => b.relevance - a.relevance).slice(0, 60);
  const keyphrases = mmr(phrasePool, 10).map((c) => {
    const tSims = topicSims(c.vec);
    const best = Math.max(...tSims);
    const topic = best >= TOPIC_MIN_SIM ? TAXONOMY[tSims.indexOf(best)][0] : 'General';
    return { text: c.text, score: round(c.relevance), count: c.count, topic, topicSimilarity: round(best) };
  });

  const hierarchy = {};
  for (const k of keyphrases) (hierarchy[k.topic] ||= []).push(k.text);

  return {
    keywords,
    keyphrases,
    topics,
    hierarchy: Object.entries(hierarchy).map(([topic, concepts]) => ({ topic, concepts })),
    embedding: docVec.map((x) => Math.round(x * 1e5) / 1e5), // 384-d doc vector for semantic search
  };
}
