import { useMemo, useState } from 'react';

import { langName } from '../languages.js';
import { SentimentBadge } from './AnalysisView.jsx';

export default function DocumentList({ documents, onOpen, canExport, onExport }) {
  const [query, setQuery] = useState('');
  const [lang, setLang] = useState('all');
  const [senti, setSenti] = useState('all');

  const langs = useMemo(() => [...new Set(documents.map((d) => d.language))], [documents]);
  const shown = documents.filter(
    (d) =>
      (lang === 'all' || d.language === lang) &&
      (senti === 'all' || d.analysis?.sentiment.label === senti) &&
      (!query || `${d.title} ${d.url} ${d.preview ?? d.cleanText}`.toLowerCase().includes(query.toLowerCase())),
  );

  return (
    <section className="card docs">
      <div className="docs-head">
        <h2>Documents <span className="count">{documents.length}</span></h2>
        <div className="docs-tools">
          <input type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Filter by language">
            <option value="all">All languages</option>
            {langs.map((l) => <option key={l} value={l}>{langName(l)}</option>)}
          </select>
          {documents.some((d) => d.analysis) && (
            <select value={senti} onChange={(e) => setSenti(e.target.value)} aria-label="Filter by sentiment">
              <option value="all">All sentiment</option>
              <option value="positive">Positive</option>
              <option value="neutral">Neutral</option>
              <option value="negative">Negative</option>
            </select>
          )}
          <button type="button" className="secondary" disabled={!canExport} onClick={onExport}>Export JSON</button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="empty">{documents.length ? 'No documents match the filter.' : 'Accepted pages will appear here.'}</p>
      ) : (
        <ul className="doc-list">
          {shown.map((d) => (
            <li key={d.id}>
              <button type="button" className="doc" onClick={() => onOpen(d)}>
                <div className="doc-title" lang={d.language}>{d.title || d.url}</div>
                <div className="doc-url">{d.url}</div>
                <div className="doc-preview" lang={d.language}>{(d.preview ?? d.cleanText).slice(0, 220)}…</div>
                <div className="badges">
                  <span className="badge lang">{langName(d.language)} · {Math.round(d.languageConfidence * 100)}%</span>
                  <span className="badge">Level {d.depth}</span>
                  <span className="badge">{d.wordCount} words</span>
                  <span className="badge">{d.sentenceCount} sentences</span>
                  {d.analysis && (
                    <>
                      <SentimentBadge label={d.analysis.sentiment.label} polarity={d.analysis.sentiment.polarity} />
                      {d.analysis.topics[0] && <span className="badge topic">{d.analysis.topics[0].label}</span>}
                    </>
                  )}
                  {d.saved && <span className="badge saved">Saved</span>}
                  {d.saveError && <span className="badge senti negative" title={d.saveError}>Not saved</span>}
                  {d.analysisPending && <span className="badge pending">AI analysing…</span>}
                  {d.analysisError && <span className="badge senti negative" title={d.analysisError}>AI failed</span>}
                </div>
                {d.analysis?.entities.length > 0 && (
                  <div className="doc-entities" lang={d.language}>
                    {d.analysis.entities.slice(0, 6).map((e) => (
                      <span key={e.text} className={`entity ${e.sentiment.label}`}><em className="etype">{e.type}</em>{e.text}</span>
                    ))}
                  </div>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
