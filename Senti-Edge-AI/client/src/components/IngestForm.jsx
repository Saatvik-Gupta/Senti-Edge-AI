import { useState } from 'react';

import { LANGUAGES, langChipProps } from '../languages.js';
import PhotoReader from './PhotoReader.jsx';

const DEPTH_HELP = [
  'Only the URLs you enter',
  'URLs + pages they link to',
  '2 levels of links deep',
  '3 levels of links deep',
  '4 levels of links deep',
  '5 levels of links deep (slow)',
];

export default function IngestForm({ running, onStart, onStop, kbConnected, onAnalyseText }) {
  const [urlText, setUrlText] = useState('https://www.bbc.com/hindi');
  const [maxDepth, setMaxDepth] = useState(1);
  const [maxPages, setMaxPages] = useState(20);
  const [maxLinksPerPage, setMaxLinksPerPage] = useState(5);
  const [sameDomain, setSameDomain] = useState(true);
  const [respectRobots, setRespectRobots] = useState(true);
  const [languages, setLanguages] = useState([]);
  const [minWords, setMinWords] = useState(30);
  const [concurrency, setConcurrency] = useState(5);
  const [analyze, setAnalyze] = useState(true);
  const [saveToKb, setSaveToKb] = useState(true);
  const willSave = saveToKb && kbConnected;
  const [maxSentencesPerDoc, setMaxSentencesPerDoc] = useState(100);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);

  const urls = urlText.split(/\s+/).map((u) => u.trim()).filter(Boolean);

  /** Addresses read from a photo join the list (no duplicates). */
  const addUrls = (found) => setUrlText((cur) => {
    const have = cur.split(/\s+/).filter(Boolean);
    const fresh = found.filter((u) => !have.some((h) => h.replace(/\/$/, '') === u.replace(/\/$/, '')));
    return [...have, ...fresh].join('\n');
  });

  const toggleLang = (code) =>
    setLanguages((ls) => (ls.includes(code) ? ls.filter((l) => l !== code) : [...ls, code]));

  const submit = (e) => {
    e.preventDefault();
    if (running) return onStop();
    onStart({ urls, maxDepth, maxPages, maxLinksPerPage, sameDomain, respectRobots, languages, minWords, concurrency,
      analyze: analyze || willSave, saveToKb: willSave, maxSentencesPerDoc, includeTokens: true });
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Data source</h2>

      <label className="field">
        <span>URLs <em>(one per line)</em></span>
        <textarea
          rows={4}
          value={urlText}
          onChange={(e) => setUrlText(e.target.value)}
          placeholder={'https://www.bbc.com/hindi\nhttps://www.bbc.com/marathi'}
          disabled={running}
          spellCheck={false}
        />
      </label>

      <button type="button" className="link-btn photo-toggle" aria-expanded={showPhoto} onClick={() => setShowPhoto((v) => !v)} disabled={running}>
        {showPhoto ? '− Hide photo upload' : '+ Or read URLs from a photo / screenshot'}
      </button>
      {showPhoto && <PhotoReader mode="urls" onUseUrls={addUrls} onAnalyse={onAnalyseText} disabled={running} />}

      <div className="field">
        <span>Crawl depth</span>
        <div className="segmented" role="radiogroup" aria-label="Crawl depth">
          {DEPTH_HELP.map((_, d) => (
            <button
              type="button"
              key={d}
              role="radio"
              aria-checked={maxDepth === d}
              className={maxDepth === d ? 'active' : ''}
              onClick={() => setMaxDepth(d)}
              disabled={running}
            >
              {d}
            </button>
          ))}
        </div>
        <small className="hint">{DEPTH_HELP[maxDepth]}</small>
      </div>

      <label className="field">
        <span>Max pages <strong>{maxPages}</strong></span>
        <input type="range" min={1} max={200} value={maxPages}
          onChange={(e) => setMaxPages(Number(e.target.value))} disabled={running} />
      </label>

      {maxDepth > 0 && (
        <label className="field">
          <span>Links followed per page <strong>{maxLinksPerPage}</strong></span>
          <input type="range" min={1} max={50} value={maxLinksPerPage}
            onChange={(e) => setMaxLinksPerPage(Number(e.target.value))} disabled={running} />
        </label>
      )}

      <div className="field">
        <span>Languages <em>{languages.length ? '' : '(all)'}</em></span>
        <div className="chips">
          {LANGUAGES.map((l) => (
            <button type="button" key={l.code} disabled={running} {...langChipProps(l)}
              className={`chip ${languages.includes(l.code) ? 'active' : ''}`}
              onClick={() => toggleLang(l.code)}>
              {l.name}
            </button>
          ))}
        </div>
      </div>

      <label className="toggle ai-toggle">
        <input type="checkbox" checked={analyze || willSave} onChange={(e) => setAnalyze(e.target.checked)} disabled={running || willSave} />
        <span><b>Run AI analysis</b> <em className="muted">(NER, sentiment, concepts)</em></span>
      </label>
      <label className="toggle ai-toggle">
        <input type="checkbox" checked={willSave} onChange={(e) => setSaveToKb(e.target.checked)} disabled={running || !kbConnected} />
        <span>
          <b>Save to Knowledge Base</b>{' '}
          <em className="muted">{kbConnected ? '(MongoDB Atlas, requires AI analysis)' : '(database not connected)'}</em>
        </span>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={sameDomain} onChange={(e) => setSameDomain(e.target.checked)} disabled={running} />
        <span>Stay on the same website</span>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={respectRobots} onChange={(e) => setRespectRobots(e.target.checked)} disabled={running} />
        <span>Respect robots.txt</span>
      </label>

      <button type="button" className="link-btn" onClick={() => setShowAdvanced((s) => !s)}>
        {showAdvanced ? '− Hide' : '+ Show'} advanced
      </button>
      {showAdvanced && (
        <div className="advanced">
          <label className="field">
            <span>Min words per page</span>
            <input type="number" min={1} value={minWords}
              onChange={(e) => setMinWords(Number(e.target.value) || 1)} disabled={running} />
          </label>
          <label className="field">
            <span>Parallel requests</span>
            <input type="number" min={1} max={20} value={concurrency}
              onChange={(e) => setConcurrency(Math.min(20, Number(e.target.value) || 1))} disabled={running} />
          </label>
          <label className="field">
            <span>AI sentences / page</span>
            <input type="number" min={5} max={200} value={maxSentencesPerDoc}
              onChange={(e) => setMaxSentencesPerDoc(Math.max(5, Math.min(200, Number(e.target.value) || 5)))}
              disabled={running || !analyze} />
          </label>
        </div>
      )}

      <button type="submit" className={`primary ${running ? 'stop' : ''}`} disabled={!running && !urls.length}>
        {running ? 'Stop crawl' : 'Start ingestion'}
      </button>
    </form>
  );
}
