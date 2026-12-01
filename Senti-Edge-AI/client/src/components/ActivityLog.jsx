import { useEffect, useRef } from 'react';

import { reasonLabel } from './RunStats.jsx';

export default function ActivityLog({ events }) {
  const listRef = useRef(null);

  // Follow new entries by scrolling inside the log only, so the page itself doesn't jump.
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [events.length]);

  return (
    <section className="card log">
      <h2>Live activity</h2>
      <ol ref={listRef}>
        {events.map((e, i) =>
          e.event === 'level_start' ? (
            <li key={i} className="level">Level {e.depth} · {e.urls} URL{e.urls === 1 ? '' : 's'}</li>
          ) : (
            <li key={i} className={`page ${e.status}`}>
              <i className="status-dot" aria-hidden />
              <span className="url" title={e.url}>{e.url}</span>
              <span className="note">{e.status === 'accepted' ? `${e.document?.wordCount ?? ''} words` : reasonLabel(e.reason)}</span>
            </li>
          ),
        )}
      </ol>
    </section>
  );
}
