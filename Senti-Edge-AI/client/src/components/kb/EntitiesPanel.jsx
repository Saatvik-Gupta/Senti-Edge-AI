// Browse all entities across documents; click one to open its profile.
import { useEffect, useState } from 'react';

import { listEntities } from '../../kbApi.js';
import { SentimentBadge } from '../AnalysisView.jsx';

const LIMIT = 25;
export const TYPE_NAME = { PER: 'Person', ORG: 'Organisation', LOC: 'Location', TERM: 'Term', CONCEPT: 'Concept', PAGE: 'Page' };

export default function EntitiesPanel({ source, onOpenEntity }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [sort, setSort] = useState('mentions');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => { // brief pause so typing doesn't send a request per key
      try {
        const r = await listEntities({ q: q.trim(), source, type, sentiment, sort, page, limit: LIMIT });
        if (live) {
          setData(r);
          setError(null);
        }
      } catch (e) {
        if (live) setError(e.message);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, source, type, sentiment, sort, page]);

  useEffect(() => {
    setPage(1);
  }, [source]);

  const change = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <section className="card">
      <div className="filters">
        <input type="search" value={q} onChange={change(setQ)} placeholder="Find an entity…" aria-label="Find an entity" />
        <select value={type} onChange={change(setType)} aria-label="Filter by type">
          <option value="">All types</option>
          <option value="PER">People</option>
          <option value="ORG">Organisations</option>
          <option value="LOC">Locations</option>
          <option value="TERM">Terms</option>
        </select>
        <select value={sentiment} onChange={change(setSentiment)} aria-label="Filter by sentiment">
          <option value="">All sentiment</option>
          <option value="positive">Positive</option>
          <option value="neutral">Neutral</option>
          <option value="negative">Negative</option>
        </select>
        <select value={sort} onChange={change(setSort)} aria-label="Sort by">
          <option value="mentions">Most mentioned</option>
          <option value="documents">In most documents</option>
          <option value="recent">Most recent</option>
        </select>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {data && data.items.length === 0 && <p className="empty">No entities match.</p>}
      {data && data.items.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="kb-table">
              <thead>
                <tr><th>Entity</th><th>Type</th><th className="num">Mentions</th><th className="num">Documents</th><th>Sentiment</th></tr>
              </thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e.key}>
                    <td><button type="button" className="link-btn" onClick={() => onOpenEntity(e.key)}>{e.text}</button></td>
                    <td className="muted">{TYPE_NAME[e.type]}</td>
                    <td className="num">{e.mentions}</td>
                    <td className="num">{e.documents}</td>
                    <td><SentimentBadge label={e.sentimentLabel} polarity={e.polarity} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row-end">
            <span className="muted small">{data.total} entities · page {page} of {pages}</span>
            <span className="pager">
              <button type="button" className="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button type="button" className="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </span>
          </div>
        </>
      )}
    </section>
  );
}
