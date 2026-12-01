// Semantic + keyword search over stored documents. With no query, it browses them.
import { useCallback, useEffect, useState } from 'react';

import { deleteDocument, listDocuments, searchDocuments } from '../../kbApi.js';
import { langName } from '../../languages.js';
import { SentimentBadge } from '../AnalysisView.jsx';

const PAGE = 20;

/** Wraps the matched words of a keyword search in <mark>. */
function Highlighted({ text, terms }) {
  if (!terms?.length) return text;
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`(${escaped.join('|')})`, 'giu'));
  return parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p));
}

export default function SearchPanel({ stats, source, onOpenDoc, onOpenEntity, onShowInGraph, onChanged }) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('semantic');
  const [filters, setFilters] = useState({ language: '', sentiment: '', topic: '' });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (nextPage = 1) => {
    setBusy(true);
    setError(null);
    try {
      if (query) {
        const r = await searchDocuments({ q: query, mode, source, ...filters, limit: PAGE });
        setItems(r.items);
        setTotal(null);
      } else {
        const r = await listDocuments({ source, ...filters, page: nextPage, limit: PAGE });
        setItems((cur) => (nextPage === 1 ? r.items : [...cur, ...r.items]));
        setTotal(r.total);
      }
      setPage(nextPage);
    } catch (e) {
      setError(e.message);
      setItems([]);
    } finally {
      setBusy(false);
    }
  }, [query, mode, filters, source]);

  useEffect(() => {
    run(1);
  }, [run]);

  const setFilter = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  const remove = async (d) => {
    if (!window.confirm(`Delete this document from the Knowledge Base?\n\n${d.title || d.url}`)) return;
    try {
      await deleteDocument(d.id);
      setItems((cur) => cur.filter((x) => x.id !== d.id));
      setTotal((t) => (t === null ? t : t - 1));
      onChanged();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <section className="card">
      <form className="search-bar" onSubmit={(e) => { e.preventDefault(); setQuery(input.trim()); }}>
        <input type="search" value={input} onChange={(e) => setInput(e.target.value)}
          placeholder={mode === 'semantic' ? 'Search by meaning, in any language…' : 'Search for exact words…'} aria-label="Search query" />
        <div className="segmented two" role="radiogroup" aria-label="Search mode">
          {[['semantic', 'Semantic'], ['keyword', 'Keyword']].map(([id, label]) => (
            <button type="button" key={id} role="radio" aria-checked={mode === id} className={mode === id ? 'active' : ''} onClick={() => setMode(id)}>{label}</button>
          ))}
        </div>
        <button type="submit" className="primary" disabled={busy}>Search</button>
      </form>

      <div className="filters">
        <select value={filters.language} onChange={setFilter('language')} aria-label="Filter by language">
          <option value="">All languages</option>
          {stats?.languages.map((l) => <option key={l.value} value={l.value}>{langName(l.value)} ({l.count})</option>)}
        </select>
        <select value={filters.sentiment} onChange={setFilter('sentiment')} aria-label="Filter by sentiment">
          <option value="">All sentiment</option>
          {stats?.sentiments.map((s) => <option key={s.value} value={s.value}>{s.value} ({s.count})</option>)}
        </select>
        <select value={filters.topic} onChange={setFilter('topic')} aria-label="Filter by topic">
          <option value="">All topics</option>
          {stats?.topics.map((t) => <option key={t.value} value={t.value}>{t.value} ({t.count})</option>)}
        </select>
        {query && (
          <button type="button" className="link-btn" onClick={() => { setInput(''); setQuery(''); }}>Clear search</button>
        )}
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      <p className="muted small result-count" aria-live="polite">
        {busy ? 'Searching…' : query ? `${items.length} result${items.length === 1 ? '' : 's'} for "${query}"` : `${total ?? 0} documents`}
      </p>

      {!busy && !error && items.length === 0 && (
        <p className="empty">
          {query && mode === 'semantic'
            ? 'No document is close enough in meaning. Try different words.'
            : query
              ? 'No document contains these words. Try Semantic mode.'
              : 'No documents match these filters.'}
        </p>
      )}

      <ul className="doc-list">
        {items.map((d) => (
          <li key={d.id} className="kb-doc">
            <button type="button" className="doc" onClick={() => onOpenDoc(d.id)}>
              <div className="doc-title" lang={d.language}>{d.title || d.url}</div>
              <div className="doc-url">{d.url}</div>
              <div className="doc-preview" lang={d.language}><Highlighted text={d.snippet || d.preview || ''} terms={d.matchTerms} /></div>
              <div className="badges">
                {d.similarity !== undefined && <span className="badge match">{Math.round(d.similarity * 100)}% match</span>}
                <span className="badge lang">{langName(d.language)}</span>
                {d.sentimentLabel && <SentimentBadge label={d.sentimentLabel} polarity={d.polarity} />}
                {d.mainTopic && <span className="badge topic">{d.mainTopic}</span>}
                <span className="badge">{d.wordCount} words</span>
              </div>
            </button>
            {d.entities?.length > 0 && (
              <div className="doc-entities padded" lang={d.language}>
                {d.entities.map((e) => (
                  <button type="button" key={e.key} className="entity neutral as-button" onClick={() => onOpenEntity(e.key)}>
                    <em className="etype">{e.type}</em>{e.text}
                  </button>
                ))}
              </div>
            )}
            <div className="kb-doc-foot">
              <button type="button" className="link-btn" onClick={() => onShowInGraph(`PAGE:${d.id}`)}>View graph</button>
              <button type="button" className="link-btn danger" onClick={() => remove(d)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>

      {!query && total !== null && items.length < total && (
        <button type="button" className="secondary load-more" disabled={busy} onClick={() => run(page + 1)}>Load more</button>
      )}
    </section>
  );
}
