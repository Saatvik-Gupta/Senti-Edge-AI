# Senti Edge-AI

**An Intelligent Framework for AI-Driven Web Text Mining** (MERN stack)
MIT Moradabad · CSE · BCS-753 · Group P-06

Multilingual (English + Indian languages) web text mining: Named Entity Recognition,
Concept Discovery and Sentiment Analysis using pretrained Hugging Face models,
a knowledge base, and an interactive analytics dashboard.

## Modules

| # | Module | Status |
|---|--------|--------|
| 1 | Data Ingestion: live crawling, cleaning, language detection, de-duplication, tokenisation | Done |
| 2 | AI Analytics Engine: NER, concepts, keyphrases, topics, sentiment, relations (Hugging Face, transformers.js) | Done |
| 3 | Knowledge Base: MongoDB Atlas entity-concept-sentiment graph, keyword + semantic search | Done |
| 4 | Interactive Analytics Dashboard: charts, sentiment trend, filters, report and data export | Done |

## Run

```bash
npm run install:all     # first time only
npm run models --prefix server   # first time only: downloads the AI models (~800 MB)
npm run dev             # server on :5000, client on http://localhost:5173
```

Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` (MongoDB Atlas; see Module 3).
Optional: set `SENTI_CRAWLER_CONTACT`
(a project URL or email). Some sites such as Wikipedia block crawlers without contact info.

## Module 1: Data Ingestion

Nothing is stored on the local disk. Pages are fetched live from the URLs the user enters, processed
in memory, and streamed back to the browser (and saved to MongoDB Atlas if the user chooses).

**Pipeline per page:** fetch (robots.txt, timeout, 5 MB cap, HTML only) → main-content
extraction (Mozilla Readability, with a full-page fallback for listing pages) → validation
(min words) → cleaning (NFC, URLs/emails/boilerplate/navigation menus removed, ZWJ/ZWNJ kept
for Indic scripts) → language detection (Unicode script + franc sentence voting) →
duplicate removal (SHA-256 exact + SimHash near-duplicate) → sentence and word tokenisation
(handles danda `।` and Indic combining marks).

**Crawl controls (set by the user):**

| Option | Meaning |
|--------|---------|
| `maxDepth` 0-5 | 0 = only the given URLs, 1 = + pages linked from them, … |
| `maxPages` | Total page budget across all levels |
| `maxLinksPerPage` | Links followed from each page (lets the crawl reach deeper levels) |
| `sameDomain` | Stay on the seed website(s) |
| `respectRobots` | Obey robots.txt |
| `languages` | Keep only these ISO codes, e.g. `["hi","mr","gu"]` |

**API**

- `POST /api/ingest/stream`: NDJSON live progress events, then `{ "event": "result", "data": … }`
- `POST /api/ingest`: full result once done
- `GET /api/health`

```bash
curl -N -X POST localhost:5000/api/ingest/stream -H "Content-Type: application/json" \
  -d '{"urls":["https://www.bbc.com/hindi"],"maxDepth":1,"maxPages":10,"languages":["hi"]}'
```

## Module 2: AI Analytics Engine

Pretrained Hugging Face models run locally in Node with **transformers.js** (ONNX, int8),
so there's no Python and no paid API. Model files are cached in `server/models/` (git-ignored).

| Task | Model |
|------|-------|
| NER, Indian languages (hi, mr, gu, bn, ta, te, kn, ml, pa, or, as) | `theanugrah/muril-indic-ner` (MuRIL fine-tuned on AI4Bharat Naamapadam) |
| NER, English / Latin script | `onnx-community/bert-base-multilingual-cased-ner-hrl-ONNX` |
| Sentiment (negative / neutral / positive) | `onnx-community/twitter-xlm-roberta-base-sentiment-ONNX` |
| Concepts, keyphrases, topics, document embedding | `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (Sentence-BERT) |

**Per document:**
- **NER:** each sentence is routed by script to the Indic or Latin model. Mentions are merged, including inflected forms (ગુજરાતમાં → ગુજરાત) and surnames (मोदी → नरेंद्र मोदी).
- **Sentiment:** scored per sentence, then aggregated into a document polarity from -1 to +1 and a distribution.
- **Entity-level sentiment:** the sentiment of the sentences each entity appears in.
- **Concept Discovery:** KeyBERT-style keyword and keyphrase extraction with MMR diversity. Zero-shot topics come from similarity to multilingual topic prototypes, and keyphrases are grouped into a topic-to-concept hierarchy.
- **Relationships:** entity–entity co-occurrence and entity–concept association, each with sentiment and an evidence sentence.
- **Insights:** a short natural-language summary.

**API**
- `POST /api/analyze` `{ "text": "..." }`: analyse pasted text
- `GET /api/analyze/models`: model status
- `POST /api/ingest/stream` with `"analyze": true`: analyse every crawled page; `analysis` events stream back as each one completes

## Module 3: Knowledge Base

Stores analysed documents in **MongoDB Atlas** (free M0 tier, 512 MB) and links entities,
concepts and sentiment into a searchable knowledge graph. Turn on "Save to Knowledge Base"
when crawling, then use the Knowledge Base tab.

| Collection | Holds |
|------------|-------|
| `documents` | Source of truth: text, metadata, sentiment, topics, 384-d embedding, and each page's own entities, concepts and relations |
| `entities` | Global totals per entity: mentions, documents, weighted sentiment |
| `concepts` | Global totals per keyphrase, grouped under topics |
| `relations` | Graph edges (entity-entity, entity-concept) with weight, sentiment and evidence |
| `crawls` | Crawl history |

**Design notes**
- **Re-crawling is safe:** global totals are recomputed from `documents` rather than incremented, so saving a page twice doesn't double its counts, and deleting a page removes its contribution.
- **Semantic search** uses Atlas Vector Search on the Module 2 Sentence-BERT embedding, so a query in one language can find documents in another.
- **Keyword search** uses Atlas Search with highlighted matches.
- **Graphs are scoped:** a graph is built only from the pages of one entered URL (or one page, or pasted text), and only in one language. Dots not in the page's own script are left out. Each page records which entered URLs it was crawled from (`seeds`). Traversal around an entity is done over those pages' own relations.
- MongoDB replaces the Neo4j/RDF option in the synopsis, keeping the stack to one database that also provides search and vector search.

**How a URL's graph is built:** it uses only the latest crawl of that URL. Long pages are sampled across their whole length (100 sentences by default). Same-sentence connections get 60% of the links shown, and page-mention links fill the rest, so the graph is not just a star around the page. The graph is expandable: it starts with the source and its pages, a click opens a node's connections and a second click closes them, a + badge shows how many are hidden, and Expand all / Collapse all / Fit are available. Each link carries a named relation (criticises, supports, leads, meets, visits, announces, agreement, in conflict with, in), found by rules from cue words in English, Hindi, Marathi and Gujarati in the sentence behind the link (server/src/analytics/relationLabels.js). When no cue word is found the link is only "mentioned with". Clicking an entity highlights its connections and shows their relations on the arrows, and "Show all relations" labels every named one. Labels never overlap; clicking a node or link explains it in words, with an example sentence, and a List view shows the same connections as a table. After a crawl, the app shows the result for each entered URL: a button to its graph, or the reason none could be made (for example, the site blocks crawlers).

**Viewing one source:** the Source selector scopes search, entities, concepts and the graph to one entered URL, and defaults to the latest crawl. A URL with pages in several languages shows one language at a time, defaulting to its main one. Every page also has its own graph, and pasted text gets one in the AI Analytics tab. Graph labels are translated for Hindi, Marathi and Gujarati.

**Terms:** the NER models only know people, organisations and locations, so a rule adds repeated technical words (HTML, JavaScript) as TERM entities. It needs capital letters, so it only works for Latin script.

**API** (`/api/kb`)
- `GET /status`, `GET /stats`, `GET /crawls`
- `GET /documents` (filters: language, sentiment, topic, domain, entity, from, to), `GET /documents/:id`, `DELETE /documents/:id`
- `GET /search?q=&mode=semantic|keyword` (same filters)
- `GET /entities`, `GET /entities/:key` (profile)
- `GET /concepts` (topic to concept hierarchy)
- `GET /graph?source=&language=&center=&depth=&limit=` (`source` is required unless `center` is a `PAGE:` key)

**Connection troubleshooting:** if `mongodb+srv://` fails with `querySrv ECONNREFUSED`, Node can't do SRV DNS lookups on that network. Use the standard `mongodb://host1,host2,host3/...` format with `tls=true&authSource=admin&replicaSet=...`; `nslookup -type=SRV _mongodb._tcp.<cluster-host>` and `nslookup -type=TXT <cluster-host>` give those values.

**Known limitations**
- The same entity in different languages or spellings stays separate (India / भारत / इंडिया).
- Relationships are co-occurrence based, not typed facts.
- A page has one embedding, so mixed listing pages match less precisely than single articles.

**Connection:** the server keeps a warm connection to Atlas (IPv4, 10 s heartbeat). If the network drops, Knowledge Base requests wait up to 12 s for the reconnect instead of failing, the browser retries a failed request twice, the top bar shows "Atlas reconnecting…", and a link down for over a minute is replaced with a fresh connection. If Atlas is unreachable at start-up, the server retries every 30 s.

## Module 4: Analytics Dashboard

One filter row (date range, URL, language, sentiment) scopes every number on the page, using `GET /api/kb/dashboard`. All totals come from the same slice of documents, so the charts agree with each other.

- **Stats and key findings:** pages, words, average polarity, unique entities and concepts, plus plain statements of what the numbers show.
- **Charts:** sentiment split, sentiment trend, topics, top entities, sentiment by language and by website, entity types, top concepts. Every chart has a table view.
- **Drill-down:** click an entity for its profile, or a page for its analysis.
- **Report and export:** Print / Save PDF, Pages CSV, Entities CSV and JSON, only when the user clicks. CSV cells that could run as Excel formulas are escaped.
- **Sentiment trend:** re-crawling overwrites a page, so each save also adds a row to `sentiment_history`. The trend uses crawl time, because most pages don't publish a usable date, and it only becomes meaningful after crawling at two or more different times. Pages can differ between time points, so filter to one URL for a fair comparison.
- **Colours:** chart colours are checked for colour-blind separation on both themes, and identity never depends on colour alone (legends, labels, tables).

## Showcase: Real-life Applications

A page under the modules in the sidebar, for examiners and visitors. It covers four use cases from the synopsis: governance and grievance monitoring, media monitoring, organising learning content, and multilingual information kiosks. Each has an illustration, the problem it solves, the steps showing which module does what, a live example that runs the real AI on a sample text (Hindi, English or Gujarati), and a button that opens the matching feature in the app.

## Real-life application: Public Sentiment Monitor

A tab on the Dashboard (`GET /api/kb/monitor`) showing how the framework serves governance, grievance and media monitoring. It uses the same filters as the dashboard.

- **Alerts:** people, organisations and places mentioned at least 3 times in mostly negative sentences, ranked by priority, each with the most negative sentence and its source page.
- **Issue tracker:** the share of negative pages per topic, marked Needs attention, Watch or Stable.
- **Places in the news:** the most mentioned places and the tone around them.
- **Watchlist:** any word or name, in any language, tracked across saved pages. The list is kept in the browser.

Alerts come from automatic sentiment, so they are leads to verify, not conclusions.

## Photo upload (OCR)

A photo or screenshot of a web page, newspaper, notice or poster can be used in two places:

- **Data Ingestion → "Or read URLs from a photo / screenshot":** web addresses in the photo are found (OCR slips such as `https: //` or `bbc. com` are repaired) and can be added to the crawl list one by one or all at once. "Analyse this text" sends the photo's text to AI Analytics.
- **AI Analytics → "Or take the text from a photo":** the photo's text fills the text box, ready to analyse.

Text is read on the server with Tesseract OCR (tesseract.js). You choose the language(s) in the photo: English, Hindi, Marathi, Gujarati, Bengali, Punjabi, Tamil, Telugu, Kannada, Malayalam or Urdu, up to 4 at a time. The first use of a language downloads its OCR data once into `server/models/tessdata` (English and Hindi together took about 3 minutes); after that a photo takes 1–2 seconds. Large photos are scaled down in the browser first. The image is held in memory only, never saved.

- `POST /api/ocr` `{ "image": "data:image/png;base64,...", "languages": ["en", "hi"] }` returns `{ text, confidence, words, urls, languages, ms }`. Images up to 8 MB (PNG, JPEG, WebP, BMP, GIF).

OCR works best on clear screenshots and printed text; blurry, tilted or handwritten photos give lower confidence.

## Structure

```
server/src/
  index.js                 Express app
  routes/ingest.js         Module 1 routes
  routes/ocr.js            photo upload (POST /api/ocr)
  ocr/ocr.js               Tesseract OCR + web address finder
  ingestion/
    config.js              request validation (zod)
    fetcher.js             HTTP + robots.txt
    extractor.js           main content + links
    cleaner.js             text cleaning
    language.js            language detection
    dedup.js               duplicate detection
    tokenizer.js           sentences + words
    pipeline.js            level-by-level crawler / orchestrator
  analytics/
    models.js              model registry + lazy loading
    ner.js                 named entity recognition
    sentiment.js           sentence + document sentiment
    concepts.js            keywords, keyphrases, topics, hierarchy
    relations.js           relationships + entity sentiment
    engine.js              Module 2 orchestrator + insights
  routes/analyze.js        Module 2 routes
  kb/
    db.js                  Atlas connection + search indexes
    models.js              collections
    store.js               saving + recomputing totals
    queries.js             search, profiles, concepts, graph
    dashboard.js           Module 4 numbers
  routes/kb.js             Module 3 routes
client/src/
  App.jsx, api.js
  components/              IngestForm, RunStats, DocumentList, DocumentModal, ActivityLog,
                           AnalysisView, AnalyzeText, CorpusInsights, ErrorBoundary
  components/dashboard/    Dashboard, charts, exports
  components/kb/           KnowledgeBase, SearchPanel, EntitiesPanel, EntityProfile,
                           ConceptsPanel, GraphPanel
```
