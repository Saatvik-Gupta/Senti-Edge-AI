// Names the relation between two linked items, from the sentence that links them.
// Rule-based: it looks for cue words (English, Hindi, Marathi, Gujarati) near the two
// mentions. If no cue is found the label stays "mentioned with", so it never invents a
// relation the text doesn't state. Direction comes from the sentence (who is the subject),
// or from the entity types where that is clearer (a person leads an organisation; things
// happen in a place).

// [code, directed, cue words]. Checked in this order; the first relation found wins.
const CUES = [
  // First: a title right next to a name is the most specific signal ("MI5 chief Ken McCallum welcomed...").
  ['leads', true, /\bceo\b|chief|\bhead\b|president|chairman|chairperson|founder|minister|leader|अध्यक्ष|प्रमुख|मुख्यमंत्री|प्रधानमंत्री|मंत्री|नेता|संस्थापक|मुख्यमंत्र्यांनी|વડા|અધ્યક્ષ|મુખ્યમંત્રી|પ્રધાનમંત્રી|મંત્રી|નેતા/iu],
  ['criticises', true, /criticis|criticiz|attack|slam|blame|accus|condemn|आलोचना|आरोप|निशाना|हमला बोल|टीका|आक्षेप|ટીકા|આક્ષેપ|આરોપ/iu],
  ['against', false, /\bwar\b|against|conflict|clash|dispute|tension|युद्ध|ख़िलाफ़|खिलाफ|ख़िलाफ|विरोध(?!ी)|टकराव|संघर्ष|तनाव|विरुद्ध|યુદ્ધ|વિરોધ(?!ી)|સંઘર્ષ/iu],
  ['praises', true, /prais|welcom|applaud|congratulat|endors|support|तारीफ़|तारीफ|प्रशंसा|सराहना|समर्थन|स्वागत|बधाई|कौतुक|अभिनंदन|પ્રશંસા|સમર્થન|સ્વાગત|અભિનંદન/iu],
  ['agreement', false, /agreement|\bdeal\b|partnership|\bpact\b|cooperat|alliance|समझौता|साझेदारी|गठबंधन|करार|सहयोग|કરાર|ભાગીદારી|ગઠબંધન/iu],
  // Not "मिले" / "મળ્યા": they also mean "were found" ("शव मिले").
  ['meets', false, /\bmet\b|\bmeets?\b|meeting with|talks with|मुलाकात|मुलाक़ात|बैठक की|भेट घेतली|भेटले|મુલાકાત/iu],
  ['visits', true, /visit|travell?ed to|arrived in|toured|दौरा|दौरे|पहुंचे|पहुँचे|भेट दिली|दौऱ्यावर|પ્રવાસ|પહોંચ્યા|મુલાકાતે/iu],
  ['announces', true, /announc|launch|inaugurat|unveil|घोषणा|उद्घाटन|शुरू किया|शुरुआत|लॉन्च|सुरू केल|जाहीर|ઉદ્ઘાટન|જાહેરાત|શરૂ કરી/iu],
];
const SYMMETRIC = new Set(['against', 'agreement', 'meets']);

// "... in Mumbai" / "मुंबई में" / "मुंबईत" / "અમદાવાદમાં". Possessives (के, की, का) don't count:
// "उत्तर प्रदेश के मुख्यमंत्री" is not "in Uttar Pradesh".
const IN_EN = /\b(?:in|at)\s+$/i;
const IN_INDIC = /^\s*(?:में|मे|मध्ये|त|માં)(?=\s|$|[।,.])/u;

// Hindi / Marathi mark the one doing the action: "सहवाग ने ...", "फडणवीस यांनी ...".
const SUBJECT_MARK = /^\s*(?:ने|यांनी|नी)(?=\s|$|[।,.])/u;
const ACTORS = new Set(['PER', 'ORG']);
// Who can do what. Places rarely "criticise" or "meet" in a sentence, unless the sentence
// marks them as the subject; a person and an organisation rarely sign an "agreement".
const ALLOWED = {
  criticises: (s, o, subjectMarked) => ACTORS.has(s.type) || subjectMarked,
  praises: (s, o, subjectMarked) => ACTORS.has(s.type) || subjectMarked,
  announces: (s, o, subjectMarked) => ACTORS.has(s.type) || subjectMarked,
  meets: (s, o) => ACTORS.has(s.type) && ACTORS.has(o.type),
  // Countries or organisations make agreements; for people, 'गठबंधन' is usually an alliance's name.
  agreement: (s, o) => s.type === o.type && s.type !== 'PER',
};

const norm = (s) => s.normalize('NFC').toLowerCase();

/** Position of `text` in the sentence; falls back to its first word (Indic case endings). */
function find(sentence, text) {
  const s = norm(sentence);
  const t = norm(text);
  let at = s.indexOf(t);
  if (at >= 0) return { at, end: at + t.length };
  const first = t.split(' ')[0];
  if (first.length >= 2 && (at = s.indexOf(first)) >= 0) return { at, end: at + first.length };
  return null;
}

/** First cue word between `from` and `to` in the sentence, or null. */
function cueIn(sentence, re, from, to) {
  const all = new RegExp(re.source, `${re.flags}g`);
  for (const m of sentence.matchAll(all)) {
    if (m.index >= from && m.index < to) return m[0];
  }
  return null;
}

/**
 * @param {{evidence?: string, relation: string,
 *          a: {key: string, text: string, type: string}, b: {key: string, text: string, type: string}}} link
 * @returns {{code: string, cue: string|null, directed: boolean, from: string, to: string}}
 */
export function labelRelation({ evidence, relation, a, b }) {
  if (relation === 'associated_with') {
    const [entity, concept] = a.type === 'CONCEPT' ? [b, a] : [a, b];
    return { code: 'about', cue: null, directed: true, from: entity.key, to: concept.key };
  }
  const plain = { code: 'with', cue: null, directed: false, from: a.key, to: b.key };
  if (!evidence) return plain;

  const pa = find(evidence, a.text);
  const pb = find(evidence, b.text);
  const marked = (p) => Boolean(p && SUBJECT_MARK.test(evidence.slice(p.end, p.end + 8)));

  // The subject: the one marked "ने / यांनी", else the one mentioned first (English is SVO,
  // Hindi SOV; either way the subject usually comes first).
  let [subject, object, ps, po] = !pa || !pb || pa.at <= pb.at ? [a, b, pa, pb] : [b, a, pb, pa];
  if (marked(po) && !marked(ps)) [subject, object, ps, po] = [object, subject, po, ps];

  const begin = Math.min(pa?.at ?? 0, pb?.at ?? 0);
  // Hindi puts the verb last, so look a little past the later mention.
  const stop = Math.min(evidence.length, Math.max(pa?.end ?? 0, pb?.end ?? 0) + 60);

  const place = [a, b].find((x) => x.type === 'LOC');
  const other = [a, b].find((x) => x !== place);
  const pp = place === a ? pa : pb;
  const placedIn = Boolean(place && other && other.type !== 'LOC' && pp
    && (IN_EN.test(evidence.slice(Math.max(0, pp.at - 8), pp.at)) || IN_INDIC.test(evidence.slice(pp.end, pp.end + 8))));
  const inPlace = () => ({ code: 'in', cue: null, directed: true, from: other.key, to: place.key });

  for (const [code, directed, re] of CUES) {
    if (code === 'leads') {
      // Only a person leads something, the person is the source whatever the word order,
      // and the title must sit right next to that person ("CEO Salil Parekh",
      // "मुख्यमंत्री योगी"), not elsewhere ("कांग्रेस अध्यक्ष खड़गे ... ज्ञानेश कुमार").
      const person = [a, b].find((x) => x.type === 'PER');
      const led = [a, b].find((x) => x !== person && (x.type === 'ORG' || x.type === 'LOC'));
      const pper = person === a ? pa : pb;
      const cue = person && led && pper && cueIn(evidence, re, Math.max(0, pper.at - 22), pper.end + 22);
      if (!cue) continue;
      // "मुख्यमंत्री योगी ने लखनऊ में ...": the place is where it happened, not what he heads.
      if (led.type === 'LOC' && placedIn) return inPlace();
      return { code, cue, directed: true, from: person.key, to: led.key };
    }
    // An action word must come after its subject ("राहुल गांधी ने ... आलोचना की");
    // a word before it is about someone else.
    const cue = cueIn(evidence, re, SYMMETRIC.has(code) ? begin : (ps?.end ?? begin), stop);
    if (!cue) continue;
    // "inaugurated a metro in Lucknow": it happened in the place, not to the place.
    if (placedIn && (code === 'announces' || code === 'meets')) return inPlace();
    if (ALLOWED[code] && !ALLOWED[code](subject, object, marked(ps))) continue;
    if (code === 'visits' && place && other) return { code, cue, directed: true, from: other.key, to: place.key };
    return { code, cue, directed, from: subject.key, to: object.key };
  }
  return placedIn ? inPlace() : plain;
}
