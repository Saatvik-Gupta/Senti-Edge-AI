import { useEffect, useState } from 'react';

import { langName } from '../languages.js';
import AnalysisView from './AnalysisView.jsx';

const BASE_TABS = ['Clean text', 'Sentences', 'Tokens', 'Metadata'];

export default function DocumentModal({ doc, onClose }) {
  const TABS = doc.analysis ? ['AI analysis', ...BASE_TABS] : BASE_TABS;
  const [tab, setTab] = useState(TABS[0]);
  // Analysed sentences (>= 15 chars, capped per page) -> sentiment label, for colouring.
  const sentLabel = new Map((doc.analysis?.sentenceSentiments || []).map((s) => [s.text, s.label]));

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const full = Boolean(doc.cleanText);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={doc.title || doc.url} onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <h3 lang={doc.language}>{doc.title || doc.url}</h3>
            <a href={doc.url} target="_blank" rel="noreferrer">{doc.url}</a>
          </div>
          <button type="button" className="close" onClick={onClose} aria-label="Close">×</button>
        </header>

        <nav className="tabs">
          {TABS.map((t) => (
            <button type="button" key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>

        <div className="modal-body">
          {tab === 'AI analysis' && doc.analysis ? (
            <AnalysisView analysis={doc.analysis} lang={doc.language} />
          ) : !full && tab !== 'Metadata' ? (
            <p className="empty">Full text will be available when the crawl finishes.</p>
          ) : tab === 'Clean text' ? (
            <pre className="clean-text" lang={doc.language}>{doc.cleanText}</pre>
          ) : tab === 'Sentences' ? (
            <ol className="sentences" lang={doc.language}>
              {doc.sentences.map((s, i) => {
                const lbl = sentLabel.get(s);
                return <li key={i} className={lbl ? `s-${lbl}` : ''} title={lbl || undefined}>{s}</li>;
              })}
            </ol>
          ) : tab === 'Tokens' ? (
            <div className="tokens" lang={doc.language}>
              {(doc.tokens || []).slice(0, 1500).map((t, i) => <span key={i}>{t}</span>)}
              {doc.tokens?.length > 1500 && <em>… {doc.tokens.length - 1500} more</em>}
            </div>
          ) : (
            <dl className="meta">
              <Row k="Language" v={`${langName(doc.language)} (${doc.language}) · ${Math.round(doc.languageConfidence * 100)}% confidence`} />
              <Row k="Script" v={Object.entries(doc.scriptDistribution).map(([s, p]) => `${s} ${Math.round(p * 100)}%`).join(', ')} />
              <Row k="Crawl level" v={doc.depth} />
              <Row k="Found on" v={doc.parentUrl || '— (seed URL)'} />
              <Row k="Domain" v={doc.domain} />
              <Row k="Author" v={doc.author || '—'} />
              <Row k="Published" v={doc.publishedDate || '—'} />
              <Row k="Fetched" v={new Date(doc.fetchedAt).toLocaleString()} />
              <Row k="Words / Sentences" v={`${doc.wordCount} / ${doc.sentenceCount}`} />
              <Row k="Links on page" v={doc.linksFound} />
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}

const Row = ({ k, v }) => (
  <>
    <dt>{k}</dt>
    <dd>{v}</dd>
  </>
);
