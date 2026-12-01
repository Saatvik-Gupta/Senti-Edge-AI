// Topic -> concept hierarchy across every stored document.
import { useEffect, useState } from 'react';

import { conceptHierarchy } from '../../kbApi.js';

export default function ConceptsPanel({ source, onShowInGraph }) {
  const [q, setQ] = useState('');
  const [topics, setTopics] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const r = await conceptHierarchy({ q: q.trim(), source, perTopic: 25 });
        if (live) {
          setTopics(r.topics);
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
  }, [q, source]);

  return (
    <section className="card">
      <div className="filters">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a concept…" aria-label="Find a concept" />
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {topics?.length === 0 && <p className="empty">No concepts match.</p>}
      <div className="concept-tree">
        {topics?.map((t) => (
          <div key={t.topic} className="concept-topic">
            <h5>{t.topic} <span className="count">{t.total}</span></h5>
            <div className="phrase-chips">
              {t.concepts.map((c) => (
                <button type="button" key={c.key} className="as-button" title={`${c.count}× in ${c.documents} document(s). Click to view in the graph.`}
                  onClick={() => onShowInGraph(c.key)}>
                  {c.text}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
