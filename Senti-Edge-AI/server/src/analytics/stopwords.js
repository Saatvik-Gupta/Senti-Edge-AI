// Stopword lists used to filter keyword / keyphrase candidates.

const EN = `a about above after again against all also am an and any are as at be because been before
being below between both but by can could did do does doing down during each few for from further had
has have having he her here hers herself him himself his how i if in into is it its itself just me more
most my myself no nor not now of off on once only or other our ours ourselves out over own same she
should so some such than that the their theirs them themselves then there these they this those through
to too under until up very was we were what when where which while who whom why will with would you
your yours yourself yourselves said says say new one two three also however may might must shall us
like get got made make many much even well back still way since first last year years time times day
days week month today yesterday according per via within without across among around told including
news read more video photo image getty images reuters afp copyright published updated minutes ago
don't doesn't didn't won't wouldn't can't couldn't shouldn't isn't aren't wasn't weren't hasn't haven't
it's that's there's he's she's they're we're i'm you're let's what's who's also although though whether
happen happened happens involves involved deal going go goes went come comes came take takes took`;

const HI = `के का की को में से पर है हैं था थे थी थीं हो होता होती होते होना होने हुआ हुई हुए और या एक यह
ये वह वे इस इन उस उन कि जो तो भी ही न नहीं ना लिए लिये साथ द्वारा तक बाद पहले अब जब तब कर करना करने
करते करती किया किए की गई गए गया जा जाता जाती जाते जाना जाने रहा रही रहे रहें सकता सकती सकते कुछ सभी
सब कोई किसी कई अपने अपनी अपना हम मैं आप तुम उनके उनकी उनका इसके इसकी इसका उसके उसकी उसका वाले वाली
वाला ऐसे ऐसा ऐसी जैसे जैसा कैसे क्या क्यों कहा कहते कहना बताया बात लेकिन मगर फिर अगर यदि इसलिए क्योंकि
दिया दी दिए ले लिया लेकर देकर बहुत ज़्यादा ज्यादा कम सबसे हुआ है रहा है रूप तरह बीच ओर अभी यहां वहां
यहाँ वहाँ एवं तथा व दौरान करें होगा होगी होंगे गयी गये चाहिए वर्ष साल दिन समय बीबीसी समाचार ख़बर खबर
फोटो फ़ोटो वीडियो स्रोत कैप्शन अवधि ने लोग लोगों जानिए जानें बार कहां कहाँ किन किस किसे जिन जिस जिसे
उन्होंने उन्हें इन्हें इसे उसे हुईं रहीं वाले वालों बताते बताया गया लगा लगी लगे दे देना देने देते रख रखा
मिला मिली मिले मिल आज कल पूरा पूरी पूरे खुद ख़ुद अन्य दूसरे दूसरी नया नई नए बड़ा बड़ी बड़े प्रति करीब
क़रीब लगभग शुरू हालांकि वहीं यही वही सकें सके किसका किसकी किसके किसने बने बना बनी बनाए बनाया बनाने
लगाया लगाए डालने बोले बोलीं बोला कहे हूं हूँ लिखा जाकर आकर करके होकर रखा रखी रखे`;

const MR = `आणि व या ही हा हे ते तो ती त्या त्याच्या त्याची त्याचे त्यांच्या त्यांची त्यांचे आहे आहेत होता होती
होते होत असे असा असं अशी असून असल्याचे केले केला केली केल्या करून करत करणार करण्यात कि की म्हणून
म्हणाले म्हणजे पण परंतु मात्र तर तसेच त्यामुळे यांनी यांच्या यांची यांचे एक दोन काही सर्व कोणत्याही
आता नंतर आधी पूर्वी येथे तेथे इथे तिथे मध्ये वर खाली साठी सोबत बरोबर पर्यंत पासून कडे कडून नाही नव्हते
जे जो जी ज्या ज्याच्या का कसे काय कोण आपण आम्ही तुम्ही मी तू त्यांना त्याला तिला अशा अशाच झाले झाला
झाली झाल्या गेले गेला गेली दिले दिला दिली वर्ष वर्षी दिवस बीबीसी फोटो स्रोत कॅप्शन व्हीडिओ`;

const GU = `અને કે છે હતો હતી હતા હતું થયો થઈ થયા થયું આ એ તે તેમ તેના તેની તેનો તેને તેમના તેમની તેમનો
તેઓ એક બે કોઈ કંઈ બધા બધું પણ જ તો નથી ના માટે સાથે પર માં થી નું ની નો ના ને એમ જેમ કેમ શું કેમકે
કારણ કે જ્યારે ત્યારે અહીં ત્યાં હવે પછી પહેલાં સુધી દ્વારા વિશે અમે તમે હું આપણે કર્યું કર્યો કરી કરે
કરવા કરવામાં કહ્યું જણાવ્યું રહ્યા રહી રહ્યો રહ્યું શકે શકો વર્ષ દિવસ બીબીસી ફોટો સ્રોત કૅપ્શન વીડિયો`;

// Dates and timestamps carry no meaning as concepts or terms.
const TIME = `january february march april may june july august september october november december
jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday
mon tue wed thu fri sat sun hour hours hr hrs min mins minute minutes second seconds posted ago
जनवरी फ़रवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर सोमवार मंगलवार बुधवार गुरुवार शुक्रवार शनिवार रविवार घंटे घंटा मिनट
जानेवारी फेब्रुवारी एप्रिल ऑगस्ट सप्टेंबर ऑक्टोबर नोव्हेंबर डिसेंबर तास मिनिट
જાન્યુઆરી ફેબ્રુઆરી માર્ચ એપ્રિલ મે જૂન જુલાઈ ઑગસ્ટ સપ્ટેમ્બર ઑક્ટોબર નવેમ્બર ડિસેમ્બર કલાક મિનિટ`;

const build = (s) => new Set(s.split(/\s+/).filter(Boolean));

const LISTS = { en: build(EN), hi: build(HI), mr: build(MR), gu: build(GU) };
// Hindi and Marathi share many function words; merge for Devanagari robustness.
const ALL = new Set([...LISTS.en, ...LISTS.hi, ...LISTS.mr, ...LISTS.gu, ...build(TIME)]);

export const isStopword = (word) => ALL.has(word.toLowerCase());

// Genitive / connective words allowed INSIDE a phrase ("आंखों का धोखा", "state of emergency").
const LINKERS = new Set(['का', 'की', 'के', 'चा', 'ची', 'चे', 'ची', 'નો', 'ની', 'નું', 'ના', 'of', 'and', 'for']);
export const isLinker = (word) => LINKERS.has(word.toLowerCase());
