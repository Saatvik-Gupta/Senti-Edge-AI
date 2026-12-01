// `name` is shown in the language's own script; `english` appears as a tooltip on hover.
export const LANGUAGES = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'mr', name: 'मराठी', english: 'Marathi' },
  { code: 'gu', name: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'bn', name: 'বাংলা', english: 'Bengali' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'te', name: 'తెలుగు', english: 'Telugu' },
  { code: 'kn', name: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ml', name: 'മലയാളം', english: 'Malayalam' },
  { code: 'ur', name: 'اردو', english: 'Urdu' },
];

/** Props for a language chip: an English tooltip on non-English names, read out by screen readers too. */
export const langChipProps = (l) => (l.english === l.name ? {} : { 'data-tip': l.english, 'aria-label': `${l.name} (${l.english})` });

const NAMES = {
  en: 'English', hi: 'Hindi', mr: 'Marathi', gu: 'Gujarati', bn: 'Bengali', pa: 'Punjabi',
  ta: 'Tamil', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', ur: 'Urdu', ne: 'Nepali',
  sa: 'Sanskrit', or: 'Odia', as: 'Assamese', unknown: 'Unknown',
};

const GRAPH_EN = {
  PAGE: 'Pages', PER: 'People', ORG: 'Organisations', LOC: 'Places', TERM: 'Terms', CONCEPT: 'Concepts',
  title: 'Knowledge graph', empty: 'No connections to show.',
  viewGraph: 'Graph', viewList: 'List', reset: 'Reset', back: 'Back',
  positive: 'Positive tone', neutral: 'Neutral tone', negative: 'Negative tone',
  mentionLine: 'Page mentions this',
  howTitle: 'How to read this graph',
  how1: 'Each dot is something found in the text. Bigger dots have more connections.',
  how2: 'A solid line means the two appeared in the same sentence. A thicker line means more often.',
  how3: 'Click a dot or a line to see why it is there. Click a group above to hide it.',
  strongest: 'Strongest connections', noLinks: 'No two items share a sentence here, so only page links are shown.',
  connection: 'Connection', times: 'Times', tone: 'Tone', example: 'Example sentence',
  caveat: 'This means they appeared together. It is not a verified fact about them.',
  pageMentions: (page, item) => `"${page}" mentions ${item}`,
  together: (a, b, n) => `${a} and ${b} appear together in ${n} sentence${n === 1 ? '' : 's'}.`,
  linked: (n) => `${n} connection${n === 1 ? '' : 's'}`,
};
const GRAPH_TEXT = {
  en: GRAPH_EN,
  hi: {
    PAGE: 'पेज', PER: 'लोग', ORG: 'संगठन', LOC: 'स्थान', TERM: 'शब्द', CONCEPT: 'अवधारणाएँ',
    title: 'नॉलेज ग्राफ़', empty: 'दिखाने के लिए कोई कनेक्शन नहीं है।',
    viewGraph: 'ग्राफ़', viewList: 'सूची', reset: 'रीसेट', back: 'वापस',
    positive: 'सकारात्मक भाव', neutral: 'तटस्थ भाव', negative: 'नकारात्मक भाव',
    mentionLine: 'पेज में इसका ज़िक्र है',
    howTitle: 'इस ग्राफ़ को कैसे पढ़ें',
    how1: 'हर बिंदु टेक्स्ट में मिली कोई चीज़ है। बड़े बिंदु के ज़्यादा कनेक्शन हैं।',
    how2: 'ठोस रेखा का मतलब है कि दोनों एक ही वाक्य में आए। मोटी रेखा का मतलब है ज़्यादा बार।',
    how3: 'कारण देखने के लिए बिंदु या रेखा पर क्लिक करें। किसी समूह को छिपाने के लिए ऊपर उस पर क्लिक करें।',
    strongest: 'सबसे मज़बूत कनेक्शन', noLinks: 'यहाँ कोई दो चीज़ें एक वाक्य में नहीं आईं, इसलिए सिर्फ़ पेज के लिंक दिख रहे हैं।',
    connection: 'कनेक्शन', times: 'बार', tone: 'भाव', example: 'उदाहरण वाक्य',
    caveat: 'इसका मतलब है कि दोनों साथ में आए। यह उनके बारे में कोई पुष्ट तथ्य नहीं है।',
    pageMentions: (page, item) => `"${page}" में ${item} का ज़िक्र है`,
    together: (a, b, n) => `${a} और ${b} ${n} वाक्यों में साथ आए हैं।`,
    linked: (n) => `${n} कनेक्शन`,
  },
  mr: {
    PAGE: 'पाने', PER: 'व्यक्ती', ORG: 'संस्था', LOC: 'ठिकाणे', TERM: 'संज्ञा', CONCEPT: 'संकल्पना',
    title: 'नॉलेज ग्राफ', empty: 'दाखवण्यासाठी कोणत्याही जोडण्या नाहीत.',
    viewGraph: 'ग्राफ', viewList: 'यादी', reset: 'रीसेट', back: 'मागे',
    positive: 'सकारात्मक सूर', neutral: 'तटस्थ सूर', negative: 'नकारात्मक सूर',
    mentionLine: 'पानावर याचा उल्लेख आहे',
    howTitle: 'हा ग्राफ कसा वाचावा',
    how1: 'प्रत्येक बिंदू मजकुरात सापडलेली एक गोष्ट आहे. मोठ्या बिंदूला जास्त जोडण्या आहेत.',
    how2: 'भरीव रेषा म्हणजे दोन्ही एकाच वाक्यात आले. जाड रेषा म्हणजे जास्त वेळा.',
    how3: 'कारण पाहण्यासाठी बिंदूवर किंवा रेषेवर क्लिक करा. गट लपवण्यासाठी वर त्यावर क्लिक करा.',
    strongest: 'सर्वात मजबूत जोडण्या', noLinks: 'येथे कोणत्याही दोन गोष्टी एका वाक्यात आल्या नाहीत, म्हणून फक्त पानाच्या जोडण्या दिसत आहेत.',
    connection: 'जोडणी', times: 'वेळा', tone: 'सूर', example: 'उदाहरण वाक्य',
    caveat: 'याचा अर्थ दोन्ही एकत्र आले. हे त्यांच्याबद्दलचे सिद्ध तथ्य नाही.',
    pageMentions: (page, item) => `"${page}" मध्ये ${item} चा उल्लेख आहे`,
    together: (a, b, n) => `${a} आणि ${b} ${n} वाक्यांमध्ये एकत्र आले आहेत.`,
    linked: (n) => `${n} जोडण्या`,
  },
  gu: {
    PAGE: 'પેજ', PER: 'લોકો', ORG: 'સંસ્થાઓ', LOC: 'સ્થળો', TERM: 'શબ્દો', CONCEPT: 'વિભાવનાઓ',
    title: 'નોલેજ ગ્રાફ', empty: 'બતાવવા માટે કોઈ જોડાણ નથી.',
    viewGraph: 'ગ્રાફ', viewList: 'યાદી', reset: 'રીસેટ', back: 'પાછા',
    positive: 'સકારાત્મક ભાવ', neutral: 'તટસ્થ ભાવ', negative: 'નકારાત્મક ભાવ',
    mentionLine: 'પેજમાં આનો ઉલ્લેખ છે',
    howTitle: 'આ ગ્રાફ કેવી રીતે વાંચવો',
    how1: 'દરેક બિંદુ લખાણમાં મળેલી એક વસ્તુ છે. મોટા બિંદુનાં વધુ જોડાણ છે.',
    how2: 'નક્કર રેખા એટલે બંને એક જ વાક્યમાં આવ્યા. જાડી રેખા એટલે વધુ વખત.',
    how3: 'કારણ જોવા બિંદુ અથવા રેખા પર ક્લિક કરો. જૂથ છુપાવવા ઉપર તેના પર ક્લિક કરો.',
    strongest: 'સૌથી મજબૂત જોડાણો', noLinks: 'અહીં કોઈ બે વસ્તુ એક વાક્યમાં આવી નથી, તેથી ફક્ત પેજનાં જોડાણ દેખાય છે.',
    connection: 'જોડાણ', times: 'વખત', tone: 'ભાવ', example: 'ઉદાહરણ વાક્ય',
    caveat: 'આનો અર્થ એ કે બંને સાથે આવ્યા. આ તેમના વિશેનું સાબિત તથ્ય નથી.',
    pageMentions: (page, item) => `"${page}" માં ${item} નો ઉલ્લેખ છે`,
    together: (a, b, n) => `${a} અને ${b} ${n} વાક્યોમાં સાથે આવ્યા છે.`,
    linked: (n) => `${n} જોડાણ`,
  },
};
// Labels for the expandable graph, layered over the ones above.
const GRAPH_EXPAND = {
  en: {
    SOURCE: 'Source', expand: 'Expand', collapse: 'Collapse', expandAll: 'Expand all', collapseAll: 'Collapse all', fit: 'Fit',
    more: (n) => `Show ${n} more`, hiddenCount: (n) => `${n} more hidden`, hiddenTag: 'hidden',
    showing: (a, b) => `Showing ${a} of ${b} nodes`, contains: (a, b) => `${a} contains the page "${b}"`,
    keyBadge: '+ number: hidden connections, click to open',
    how1: 'The graph starts small. Click a dot to open its connections, and click it again to close them.',
    how2: 'A solid line means the two appeared in the same sentence. A thicker line means more often.',
    how3: 'Drag dots to move them. Click a line to see the sentence behind it.',
  },
  hi: {
    SOURCE: 'स्रोत', expand: 'खोलें', collapse: 'बंद करें', expandAll: 'सब खोलें', collapseAll: 'सब बंद करें', fit: 'फ़िट',
    more: (n) => `${n} और दिखाएँ`, hiddenCount: (n) => `${n} छिपे हुए`, hiddenTag: 'छिपा हुआ',
    showing: (a, b) => `${b} में से ${a} बिंदु दिख रहे हैं`, contains: (a, b) => `${a} में पेज "${b}" है`,
    keyBadge: '+ संख्या: छिपे हुए कनेक्शन, खोलने के लिए क्लिक करें',
    how1: 'ग्राफ़ छोटा शुरू होता है। किसी बिंदु के कनेक्शन खोलने के लिए उस पर क्लिक करें, बंद करने के लिए फिर से क्लिक करें।',
    how2: 'ठोस रेखा का मतलब है कि दोनों एक ही वाक्य में आए। मोटी रेखा का मतलब है ज़्यादा बार।',
    how3: 'बिंदुओं को खींचकर हिला सकते हैं। रेखा के पीछे का वाक्य देखने के लिए उस पर क्लिक करें।',
  },
  mr: {
    SOURCE: 'स्रोत', expand: 'उघडा', collapse: 'बंद करा', expandAll: 'सर्व उघडा', collapseAll: 'सर्व बंद करा', fit: 'फिट',
    more: (n) => `आणखी ${n} दाखवा`, hiddenCount: (n) => `${n} लपलेले`, hiddenTag: 'लपलेले',
    showing: (a, b) => `${b} पैकी ${a} बिंदू दिसत आहेत`, contains: (a, b) => `${a} मध्ये "${b}" हे पान आहे`,
    keyBadge: '+ संख्या: लपलेल्या जोडण्या, उघडण्यासाठी क्लिक करा',
    how1: 'ग्राफ लहान सुरू होतो. बिंदूच्या जोडण्या उघडण्यासाठी त्यावर क्लिक करा, बंद करण्यासाठी पुन्हा क्लिक करा.',
    how2: 'भरीव रेषा म्हणजे दोन्ही एकाच वाक्यात आले. जाड रेषा म्हणजे जास्त वेळा.',
    how3: 'बिंदू ओढून हलवता येतात. रेषेमागचे वाक्य पाहण्यासाठी तिच्यावर क्लिक करा.',
  },
  gu: {
    SOURCE: 'સ્રોત', expand: 'ખોલો', collapse: 'બંધ કરો', expandAll: 'બધું ખોલો', collapseAll: 'બધું બંધ કરો', fit: 'ફિટ',
    more: (n) => `વધુ ${n} બતાવો`, hiddenCount: (n) => `${n} છુપાયેલા`, hiddenTag: 'છુપાયેલું',
    showing: (a, b) => `${b} માંથી ${a} બિંદુ દેખાય છે`, contains: (a, b) => `${a} માં "${b}" પેજ છે`,
    keyBadge: '+ સંખ્યા: છુપાયેલાં જોડાણ, ખોલવા ક્લિક કરો',
    how1: 'ગ્રાફ નાનો શરૂ થાય છે. બિંદુનાં જોડાણ ખોલવા તેના પર ક્લિક કરો, બંધ કરવા ફરી ક્લિક કરો.',
    how2: 'નક્કર રેખા એટલે બંને એક જ વાક્યમાં આવ્યા. જાડી રેખા એટલે વધુ વખત.',
    how3: 'બિંદુઓને ખેંચીને ખસેડી શકાય છે. રેખા પાછળનું વાક્ય જોવા તેના પર ક્લિક કરો.',
  },
};

// Names for the relations on links (see server/src/analytics/relationLabels.js).
const RELATIONS = {
  en: {
    rel: { criticises: 'criticises', against: 'in conflict with', praises: 'supports / praises', agreement: 'agreement with', meets: 'meets', visits: 'visits', leads: 'leads / heads', announces: 'announces', in: 'in', with: 'mentioned with', about: 'about', mentions: 'mentions', contains: 'has page' },
    relation: 'Relation', allLabels: 'Show all relations', hideLabels: 'Hide relations',
    cueWord: (w) => `Found from the word "${w}" in this sentence.`,
    cueIn: 'Found because the place appears with "in / में" in this sentence.',
    cueAbout: 'This concept appears in the same sentence as the entity.',
    noCue: 'No relation word was found, so they are shown only as mentioned together.',
    relSentence: (a, r, b, directed) => (directed ? `${a} → ${r} → ${b}` : `${a} — ${r} — ${b}`),
  },
  hi: {
    rel: { criticises: 'आलोचना', against: 'टकराव / विरोध', praises: 'समर्थन / प्रशंसा', agreement: 'समझौता', meets: 'मुलाकात', visits: 'दौरा', leads: 'प्रमुख', announces: 'घोषणा', in: 'में', with: 'साथ ज़िक्र', about: 'विषय', mentions: 'ज़िक्र', contains: 'पेज' },
    relation: 'संबंध', allLabels: 'सभी संबंध दिखाएँ', hideLabels: 'संबंध छिपाएँ',
    cueWord: (w) => `इस वाक्य में "${w}" शब्द से पहचाना गया।`,
    cueIn: 'इस वाक्य में जगह के साथ "में / in" आया है, इसलिए।',
    cueAbout: 'यह अवधारणा उसी वाक्य में आई है।',
    noCue: 'कोई संबंध-शब्द नहीं मिला, इसलिए सिर्फ़ साथ में ज़िक्र दिखाया गया है।',
    relSentence: (a, r, b, directed) => (directed ? `${a} → ${r} → ${b}` : `${a} — ${r} — ${b}`),
  },
  mr: {
    rel: { criticises: 'टीका', against: 'संघर्ष / विरोध', praises: 'समर्थन / कौतुक', agreement: 'करार', meets: 'भेट', visits: 'दौरा', leads: 'प्रमुख', announces: 'घोषणा', in: 'मध्ये', with: 'एकत्र उल्लेख', about: 'विषय', mentions: 'उल्लेख', contains: 'पान' },
    relation: 'संबंध', allLabels: 'सर्व संबंध दाखवा', hideLabels: 'संबंध लपवा',
    cueWord: (w) => `या वाक्यातील "${w}" या शब्दावरून ओळखले.`,
    cueIn: 'या वाक्यात ठिकाणासोबत "मध्ये / त" आले आहे म्हणून.',
    cueAbout: 'ही संकल्पना त्याच वाक्यात आली आहे.',
    noCue: 'संबंध दाखवणारा शब्द सापडला नाही, म्हणून फक्त एकत्र उल्लेख दाखवला आहे.',
    relSentence: (a, r, b, directed) => (directed ? `${a} → ${r} → ${b}` : `${a} — ${r} — ${b}`),
  },
  gu: {
    rel: { criticises: 'ટીકા', against: 'સંઘર્ષ / વિરોધ', praises: 'સમર્થન / પ્રશંસા', agreement: 'કરાર', meets: 'મુલાકાત', visits: 'પ્રવાસ', leads: 'વડા', announces: 'જાહેરાત', in: 'માં', with: 'સાથે ઉલ્લેખ', about: 'વિષય', mentions: 'ઉલ્લેખ', contains: 'પેજ' },
    relation: 'સંબંધ', allLabels: 'બધા સંબંધ બતાવો', hideLabels: 'સંબંધ છુપાવો',
    cueWord: (w) => `આ વાક્યમાં "${w}" શબ્દ પરથી ઓળખાયું.`,
    cueIn: 'આ વાક્યમાં સ્થળ સાથે "માં / in" આવ્યું છે તેથી.',
    cueAbout: 'આ વિભાવના એ જ વાક્યમાં આવી છે.',
    noCue: 'કોઈ સંબંધ-શબ્દ મળ્યો નહીં, તેથી ફક્ત સાથે ઉલ્લેખ બતાવ્યો છે.',
    relSentence: (a, r, b, directed) => (directed ? `${a} → ${r} → ${b}` : `${a} — ${r} — ${b}`),
  },
};

/** Graph labels in the content's language; English where no translation exists yet. */
export const graphText = (code) => ({
  ...GRAPH_EN, ...GRAPH_EXPAND.en, ...RELATIONS.en,
  ...(GRAPH_TEXT[code] || {}), ...(GRAPH_EXPAND[code] || {}), ...(RELATIONS[code] || {}),
});

export const langName = (code) => NAMES[code] || code.toUpperCase();
