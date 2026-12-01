import { useEffect, useRef, useState } from 'react';

import { modelStatus, streamIngest } from './api.js';
import Applications from './components/apps/Applications.jsx';
import Dashboard from './components/dashboard/Dashboard.jsx';
import KnowledgeBase from './components/kb/KnowledgeBase.jsx';
import { kbStatus } from './kbApi.js';
import ActivityLog from './components/ActivityLog.jsx';
import AnalyzeText from './components/AnalyzeText.jsx';
import CorpusInsights from './components/CorpusInsights.jsx';
import CrawlOutcome from './components/CrawlOutcome.jsx';
import DocumentList from './components/DocumentList.jsx';
import DocumentModal from './components/DocumentModal.jsx';
import Icon from './components/Icon.jsx';
import IngestForm from './components/IngestForm.jsx';
import RunStats from './components/RunStats.jsx';

const MODULES = [
  { id: 'ingest', label: 'Data Ingestion', icon: 'ingest', note: 'Crawl websites', intro: 'Collect multilingual text from websites, clean it and analyse it.' },
  { id: 'analytics', label: 'AI Analytics', icon: 'analytics', note: 'Analyse any text', intro: 'Find entities, sentiment, concepts and relationships in any text you paste.' },
  { id: 'knowledge', label: 'Knowledge Base', icon: 'knowledge', note: 'Search & graph', intro: 'Search saved pages and explore how their entities and concepts connect.' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', note: 'Trends & reports', intro: 'Statistics, sentiment trends and exportable reports across saved pages.' },
];

// Shown below the modules: real-life applications of the project.
const SHOWCASE = { id: 'apps', label: 'Real-life Applications', icon: 'apps', intro: 'Four real situations where Senti Edge-AI helps, each with a live example you can run.' };

const THEMES = [
  { id: 'system', label: 'System', icon: 'system' },
  { id: 'light', label: 'Light', icon: 'sun' },
  { id: 'dark', label: 'Dark', icon: 'moon' },
];

const PIPELINE = [
  { icon: 'globe', title: 'Collect', text: 'Enter URLs and choose how many levels of links to follow.' },
  { icon: 'clean', title: 'Clean', text: 'Pages are cleaned, language-tagged and de-duplicated.' },
  { icon: 'brain', title: 'Analyse', text: 'Entities, sentiment, concepts and topics are found with AI.' },
  { icon: 'graph', title: 'Explore', text: 'Results go to the knowledge graph, search and dashboard.' },
];

/** The saved theme choice. Browser storage can be unavailable, so this never throws. */
function storedTheme() {
  try {
    return localStorage.getItem('senti-theme') || 'system';
  } catch {
    return 'system';
  }
}

const emptyStats = () => ({ pagesFetched: 0, documentsAccepted: 0, skipped: {}, languages: {}, durationSeconds: 0 });

export default function App() {
  const [view, setView] = useState('ingest');
  const [running, setRunning] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [events, setEvents] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [stats, setStats] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [openDoc, setOpenDoc] = useState(null);
  const [depthInfo, setDepthInfo] = useState({ current: 0, max: 0 });
  const [kbConnected, setKbConnected] = useState(false);
  const [kbReconnecting, setKbReconnecting] = useState(false);
  const [kbTarget, setKbTarget] = useState({ nonce: 0 });
  const [dashTarget, setDashTarget] = useState({ nonce: 0, pane: 'overview' });
  const [analyzeTarget, setAnalyzeTarget] = useState({ nonce: 0, text: null });
  const [theme, setTheme] = useState(storedTheme);
  const [models, setModels] = useState(null); // { ready, total, loading }
  const abortRef = useRef(null);

  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('senti-theme', theme);
    } catch {
      /* the choice just won't be remembered */
    }
  }, [theme]);

  // Whether crawls can be saved. Checked all the time (every 15 s when connected, every
  // 4 s otherwise), so a dropped connection shows up and its recovery too.
  useEffect(() => {
    let live = true;
    let timer;
    const check = async () => {
      const s = await kbStatus().catch(() => ({ connected: false, reconnecting: false }));
      if (!live) return;
      setKbConnected(Boolean(s.connected));
      setKbReconnecting(Boolean(s.reconnecting));
      timer = setTimeout(check, s.connected ? 15000 : 4000);
    };
    check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);

  // AI model readiness for the top bar. Models load in the background after the server
  // starts, so poll until all are ready.
  useEffect(() => {
    let live = true;
    let timer;
    const check = async () => {
      const list = await modelStatus().then((m) => Object.values(m)).catch(() => null);
      if (!live) return;
      const ready = list ? list.filter((m) => m.status === 'ready').length : 0;
      setModels(list ? { ready, total: list.length } : { ready: 0, total: 0, offline: true });
      if (!list || ready < list.length) timer = setTimeout(check, 5000);
    };
    check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);

  // Analyses can arrive before the final result; keep them to merge into full documents.
  const analysesRef = useRef(new Map());

  const start = async (config) => {
    const controller = new AbortController();
    abortRef.current = controller;
    analysesRef.current = new Map();
    setRunning(true);
    setAnalyzing(config.analyze || config.saveToKb);
    setError(null);
    setEvents([]);
    setDocuments([]);
    setResult(null);
    setStats(emptyStats());
    setDepthInfo({ current: 0, max: config.maxDepth });

    const patchDoc = (id, patch) => setDocuments((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));

    const onEvent = (e) => {
      if (e.event === 'level_start' || e.event === 'page') setEvents((ev) => [...ev, e]);
      if (e.event === 'saved') patchDoc(e.docId, { saved: true });
      if (e.event === 'save_error') patchDoc(e.docId, { saveError: e.error });
      if (e.event === 'level_start') setDepthInfo((d) => ({ ...d, current: e.depth }));
      if (e.event === 'page') {
        setStats((s) => {
          const next = { ...s, pagesFetched: s.pagesFetched + (e.reason === 'blocked_by_robots' ? 0 : 1) };
          if (e.status === 'accepted') {
            next.documentsAccepted = s.documentsAccepted + 1;
            const l = e.document.language;
            next.languages = { ...s.languages, [l]: (s.languages[l] || 0) + 1 };
          } else {
            const k = e.reason.split(':')[0];
            next.skipped = { ...s.skipped, [k]: (s.skipped[k] || 0) + 1 };
          }
          return next;
        });
        if (e.status === 'accepted') {
          setDocuments((ds) => [...ds, { ...e.document, analysisPending: config.analyze || config.saveToKb }]);
        }
      }
      if (e.event === 'analysis') {
        analysesRef.current.set(e.docId, { analysis: e.analysis });
        patchDoc(e.docId, { analysis: e.analysis, analysisPending: false });
      }
      if (e.event === 'analysis_error') {
        analysesRef.current.set(e.docId, { analysisError: e.error });
        patchDoc(e.docId, { analysisError: e.error, analysisPending: false });
      }
      if (e.event === 'done') {
        setStats(e.stats);
        setRunning(false); // crawl finished; analysis may still be running
      }
    };

    try {
      const res = await streamIngest(config, { onEvent, signal: controller.signal });
      if (res) {
        setResult(res);
        setDocuments(res.documents.map((d) => ({ ...d, ...analysesRef.current.get(d.id), analysisPending: false })));
        setStats(res.stats);
      }
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
      setDocuments((ds) => ds.map((d) => ({ ...d, analysisPending: false })));
    } finally {
      setRunning(false);
      setAnalyzing(false);
      abortRef.current = null;
    }
  };

  const stop = () => abortRef.current?.abort();

  const showGraph = (source, center = null) => {
    setKbTarget((t) => ({ nonce: t.nonce + 1, source, center, tab: 'graph' }));
    setView('knowledge');
  };
  const busy = running || analyzing;

  /** From the applications page straight to the feature it describes. */
  const openFeature = (target, text) => {
    if (target === 'monitor') {
      setDashTarget((t) => ({ nonce: t.nonce + 1, pane: 'monitor' }));
      setView('dashboard');
    } else if (target === 'graph') {
      showGraph(null);
    } else {
      setAnalyzeTarget((t) => ({ nonce: t.nonce + 1, text }));
      setView('analytics');
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `senti-results-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const hasAnalysis = documents.some((d) => d.analysis || d.analysisPending);
  const current = MODULES.find((m) => m.id === view) || SHOWCASE;
  const step = MODULES.indexOf(current) + 1;

  return (
    <div className="app">
      <aside className="sidebar no-print">
        <div className="brand">
          <span className="logo" aria-hidden>
            <svg viewBox="0 0 32 32" width="34" height="34">
              <rect width="32" height="32" rx="8" fill="url(#lg)" />
              <path d="M9 21c3-1 4-4 7-4s4 3 7 4M10 12a2 2 0 1 0 0 .01M22 12a2 2 0 1 0 0 .01M16 9a2 2 0 1 0 0 .01" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
              <defs><linearGradient id="lg" x1="0" y1="0" x2="32" y2="32"><stop stopColor="#3b82f6" /><stop offset="1" stopColor="#1e3a8a" /></linearGradient></defs>
            </svg>
          </span>
          <div>
            <div className="brand-name">Senti Edge-AI</div>
            <div className="brand-sub">Web Text Mining Framework</div>
          </div>
        </div>

        <nav className="nav" aria-label="Modules">
          <div className="nav-label">Modules</div>
          {MODULES.map((m, i) => (
            <button type="button" key={m.id} className={`module ${view === m.id ? 'active' : ''}`}
              aria-current={view === m.id ? 'page' : undefined} onClick={() => setView(m.id)}>
              <span className="nav-icon"><Icon name={m.icon} /></span>
              <span className="nav-text">
                <span className="nav-title">{m.label}</span>
                <span className="nav-note">{`0${i + 1} · ${m.note}`}</span>
              </span>
              {m.id === 'ingest' && busy && <span className="nav-live" title="Crawl in progress" />}
            </button>
          ))}
        </nav>

        <div className="nav nav-showcase">
          <div className="nav-label">Showcase</div>
          <button type="button" className={`module showcase ${view === SHOWCASE.id ? 'active' : ''}`}
            aria-current={view === SHOWCASE.id ? 'page' : undefined} onClick={() => setView(SHOWCASE.id)}>
            <span className="nav-icon"><Icon name={SHOWCASE.icon} /></span>
            <span className="nav-text">
              <span className="nav-title">{SHOWCASE.label}</span>
            </span>
          </button>
        </div>

        <div className="side-foot">
          <div className="theme-switch" role="radiogroup" aria-label="Theme">
            {THEMES.map((t) => (
              <button type="button" key={t.id} role="radio" aria-checked={theme === t.id} title={t.label}
                className={theme === t.id ? 'active' : ''} onClick={() => setTheme(t.id)}>
                <Icon name={t.icon} size={15} /><span>{t.label}</span>
              </button>
            ))}
          </div>
          <div className="credit">MIT Moradabad · CSE · Group P-06</div>
        </div>
      </aside>

      <div className="main">
        <div className="topbar no-print">
          <nav className="crumbs" aria-label="Breadcrumb">
            <span>Senti Edge-AI</span>
            <span className="sep" aria-hidden>/</span>
            <span>{step ? 'Modules' : 'Showcase'}</span>
            <span className="sep" aria-hidden>/</span>
            <b aria-current="page">{current.label}</b>
          </nav>
          <div className="sys" aria-label="System status">
            <span className={`pill ${!models ? 'wait' : models.offline ? 'off' : models.ready === models.total ? 'on' : 'wait'}`}
              title="The four pretrained Hugging Face models (NER ×2, sentiment, embeddings), run with transformers.js">
              <i aria-hidden />AI models {!models ? '…' : models.offline ? 'offline' : models.ready === models.total ? 'ready' : `loading ${models.ready}/${models.total}`}
            </span>
            <span className={`pill ${kbConnected ? 'on' : kbReconnecting ? 'wait' : 'off'}`} title="MongoDB Atlas (Knowledge Base)">
              <i aria-hidden />Atlas {kbConnected ? 'connected' : kbReconnecting ? 'reconnecting…' : 'offline'}
            </span>
          </div>
        </div>

        <header className="page-head no-print">
          <span className={`head-icon ${step ? '' : 'gold'}`} aria-hidden><Icon name={current.icon} size={24} /></span>
          <div className="head-text">
            <div className="eyebrow">{step ? `Module ${step} of ${MODULES.length}` : 'Showcase'}</div>
            <h1>{current.label}</h1>
            <p>{current.intro}</p>
          </div>
          {step > 0 && (
            <ol className="stepper" aria-label="Modules">
              {MODULES.map((m, i) => (
                <li key={m.id} className={i + 1 === step ? 'current' : ''}>
                  <button type="button" onClick={() => setView(m.id)} aria-current={i + 1 === step ? 'step' : undefined} title={m.label}>
                    <span className="step-num">{i + 1}</span>
                    <span className="step-name">{m.label}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </header>

        {/* Ingestion view stays mounted so a running crawl isn't lost when switching tabs. */}
        <section className="layout" hidden={view !== 'ingest'}>
          <aside className="ingest-side">
            <IngestForm running={busy} onStart={start} onStop={stop} kbConnected={kbConnected} onAnalyseText={(text) => openFeature('analyze', text)} />
            <p className="privacy">Nothing is stored on this computer. Pages are fetched live; with saving on, results go to your MongoDB Atlas database, otherwise they stay in this browser tab.</p>
          </aside>

          <div className="results">
            {error && <div className="card error" role="alert">{error}</div>}
            {stats ? (
              <>
                {result && <CrawlOutcome seeds={result.seeds} onShowGraph={showGraph} />}
                <RunStats stats={stats} running={running} currentDepth={depthInfo.current} maxDepth={depthInfo.max} />
                {hasAnalysis && <CorpusInsights documents={documents} running={analyzing} total={documents.length} />}
                <DocumentList documents={documents} onOpen={setOpenDoc} canExport={Boolean(result)} onExport={exportJson} />
                <ActivityLog events={events} />
              </>
            ) : (
              <section className="card welcome">
                <h2>How it works</h2>
                <p className="muted">Enter one or more URLs on the left (news sites, government portals, blogs) and start. Each page goes through four steps.</p>
                <ol className="pipeline">
                  {PIPELINE.map((s, i) => (
                    <li key={s.title}>
                      <span className="pipe-icon"><Icon name={s.icon} size={20} /></span>
                      <span className="pipe-step">Step {i + 1}</span>
                      <b>{s.title}</b>
                      <span className="muted small">{s.text}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </section>

        {view === 'analytics' && (
          <section className="single">
            <AnalyzeText key={analyzeTarget.nonce} initialText={analyzeTarget.text} />
          </section>
        )}

        {view === 'knowledge' && (
          <section className="single">
            <KnowledgeBase key={kbTarget.nonce} initialSource={kbTarget.source} initialTab={kbTarget.tab} initialCenter={kbTarget.center} />
          </section>
        )}

        {view === 'dashboard' && (
          <section className="single dash-main">
            <Dashboard key={dashTarget.nonce} initialPane={dashTarget.pane} onShowInGraph={showGraph} />
          </section>
        )}

        {view === 'apps' && (
          <section className="single">
            <Applications onOpen={openFeature} />
          </section>
        )}

        <footer className="app-foot no-print">
          <span><b>Senti Edge-AI</b> · An Intelligent Framework for AI-Driven Web Text Mining</span>
          <span>MIT Moradabad · Department of CSE · BCS-753 · Group P-06 · Session 2026-27</span>
        </footer>
      </div>

      {openDoc && (
        <DocumentModal
          key={openDoc.id}
          doc={documents.find((d) => d.id === openDoc.id) || openDoc}
          onClose={() => setOpenDoc(null)}
        />
      )}
    </div>
  );
}
