// Knowledge graph tab: always built from one crawled URL (or one page of it), in one language.
import { useEffect, useState } from 'react';

import { fetchGraph } from '../../kbApi.js';
import { langName } from '../../languages.js';
import GraphView from './GraphView.jsx';

export default function GraphPanel({ source, center, setCenter, onOpenEntity, onOpenDoc }) {
  const [limit, setLimit] = useState(100);
  const [language, setLanguage] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0); // bumped by "Try again"

  // A different URL has its own languages; go back to its main one.
  useEffect(() => {
    setLanguage('');
  }, [source]);

  useEffect(() => {
    if (!source && !center?.startsWith('PAGE:')) {
      setData(null);
      return undefined;
    }
    let live = true;
    fetchGraph({ center, source, language, depth: center ? 3 : undefined, limit })
      .then((r) => {
        if (live) {
          setData(r);
          setError(null);
        }
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [center, source, language, limit, attempt]);

  if (!source && !center?.startsWith('PAGE:')) {
    return <section className="card"><p className="empty">Choose a URL under Source to see its knowledge graph.</p></section>;
  }

  const centerNode = data?.nodes.find((n) => n.key === center);

  return (
    <section className="card">
      <div className="filters">
        <span className="graph-title">
          {center ? <>Around <b lang={data?.language}>{centerNode?.text || '…'}</b></> : <>From <b>{source}</b> <span className="muted small">(latest crawl)</span></>}
        </span>
        {data?.languages?.length > 1 && (
          <label className="inline-field">Language
            <select value={data.language} onChange={(e) => setLanguage(e.target.value)}>
              {data.languages.map((l) => <option key={l.value} value={l.value}>{langName(l.value)} ({l.count})</option>)}
            </select>
          </label>
        )}
        {center && source && (
          <button type="button" className="link-btn" onClick={() => setCenter(null)}>Show the whole URL</button>
        )}
        <label className="inline-field" title="How many links are loaded. Nodes open step by step either way.">Links loaded
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            {[60, 100, 200].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
      </div>

      {error && (
        <p className="inline-error" role="alert">
          {error}{' '}
          <button type="button" className="link-btn" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Try again</button>
        </p>
      )}
      {data && (
        <GraphView
          data={data}
          language={data.language}
          rootLabel={source}
          actions={(n) => (
            <>
              {n.key !== center && n.type !== 'PAGE' && <button type="button" className="secondary" onClick={() => setCenter(n.key)}>Centre here</button>}
              {n.type === 'PAGE' && <button type="button" className="secondary" onClick={() => onOpenDoc(n.key.slice(5))}>Open page</button>}
              {n.type === 'PAGE' && n.key !== center && <button type="button" className="secondary" onClick={() => setCenter(n.key)}>Only this page</button>}
              {n.type !== 'CONCEPT' && n.type !== 'PAGE' && <button type="button" className="secondary" onClick={() => onOpenEntity(n.key)}>View profile</button>}
            </>
          )}
        />
      )}
    </section>
  );
}
