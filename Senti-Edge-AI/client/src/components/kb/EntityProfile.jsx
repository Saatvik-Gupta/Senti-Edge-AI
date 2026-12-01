// Everything the Knowledge Base knows about one entity.
import { useEffect, useState } from 'react';

import { entityProfile } from '../../kbApi.js';
import { langName } from '../../languages.js';
import { SentimentBadge } from '../AnalysisView.jsx';
import { TYPE_NAME } from './EntitiesPanel.jsx';

export default function EntityProfile({ entityKey, source, blockEscape, onClose, onOpenEntity, onOpenDoc, onShowInGraph }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    entityProfile(entityKey, source)
      .then((r) => live && setData(r))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [entityKey, source]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !blockEscape && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, blockEscape]);

  const e = data?.entity;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={e?.text || 'Entity profile'} onClick={(ev) => ev.stopPropagation()}>
        <header>
          <div>
            <h3>{e?.text || 'Loading…'}</h3>
            {e && <span className="muted small">{TYPE_NAME[e.type]} · {e.languages.map(langName).join(', ')}</span>}
          </div>
          <button type="button" className="close" onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className="modal-body">
          {error && <p className="inline-error" role="alert">{error}</p>}
          {e && (
            <div className="analysis">
              <div className="tiles">
                <div className="tile"><div className="tile-value">{e.mentions}</div><div className="tile-label">Mentions</div></div>
                <div className="tile"><div className="tile-value">{e.documents}</div><div className="tile-label">Documents</div></div>
                <div className="tile"><div className="tile-value">{e.polarity > 0 ? '+' : ''}{e.polarity}</div><div className="tile-label">Polarity</div></div>
                <div className="tile tile-center"><SentimentBadge label={e.sentimentLabel} polarity={e.polarity} /><div className="tile-label">Sentiment around it</div></div>
              </div>

              <section className="a-block">
                <div className="block-head">
                  <h4>Connected to</h4>
                  <button type="button" className="link-btn" onClick={() => onShowInGraph(entityKey)}>View in graph</button>
                </div>
                {data.related.length === 0 ? <p className="muted">No connections yet.</p> : (
                  <ul className="relations">
                    {data.related.map((r) => (
                      <li key={`${r.key}-${r.relation}`} title={r.evidence}>
                        {r.type === 'CONCEPT'
                          ? <span className="node CONCEPT">{r.text}</span>
                          : <button type="button" className={`node as-button ${r.type}`} onClick={() => onOpenEntity(r.key)}>{r.text}</button>}
                        <span className="muted small">{r.weight}×</span>
                        <SentimentBadge label={r.sentimentLabel} polarity={r.polarity} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="a-block">
                <h4>Appears in</h4>
                <ul className="profile-docs">
                  {data.documents.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="link-btn" lang={d.language} onClick={() => onOpenDoc(d.id)}>{d.title || d.url}</button>
                      <span className="muted small">{d.mentions}× · {langName(d.language)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
