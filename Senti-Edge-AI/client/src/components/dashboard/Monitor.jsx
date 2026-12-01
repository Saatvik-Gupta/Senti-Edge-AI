// Real-life application: Public Sentiment Monitor (governance / grievance / media monitoring).
import { useEffect, useState } from 'react';

import { fetchMonitor } from '../../kbApi.js';
import { langName } from '../../languages.js';
import { SentimentBadge } from '../AnalysisView.jsx';
import { TYPE_NAME } from '../kb/EntitiesPanel.jsx';
import { signed } from './charts.jsx';
import SkeletonPage from '../Skeleton.jsx';

const STORE_KEY = 'senti-watchlist';
const STATUS = {
  high: { label: 'High priority', tone: 'critical', icon: '!' },
  medium: { label: 'Medium priority', tone: 'serious', icon: '!' },
  attention: { label: 'Needs attention', tone: 'critical', icon: '!' },
  watch: { label: 'Watch', tone: 'warning', icon: '•' },
  stable: { label: 'Stable', tone: 'good', icon: '✓' },
};

function loadWatchlist() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((t) => typeof t === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

/** Status always pairs an icon and a word with its colour, so it never depends on colour alone. */
function Status({ kind }) {
  const s = STATUS[kind];
  return <span className={`status ${s.tone}`}><i aria-hidden>{s.icon}</i>{s.label}</span>;
}

function Evidence({ evidence, onOpenDoc }) {
  if (!evidence) return null;
  return (
    <div className="m-evidence">
      <blockquote lang={evidence.page.language}>{evidence.sentence}</blockquote>
      <button type="button" className="link-btn" lang={evidence.page.language} onClick={() => onOpenDoc(evidence.page.id)}>
        Source: {evidence.page.title}
      </button>
    </div>
  );
}

export default function Monitor({ filters, suggestions, onOpenEntity, onOpenDoc }) {
  const [terms, setTerms] = useState(loadWatchlist);
  const [input, setInput] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(terms));
    } catch {
      /* the watchlist just won't be remembered */
    }
  }, [terms]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    fetchMonitor({ ...filters, terms: terms.join('|') })
      .then((r) => live && (setData(r), setError(null)))
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [filters, terms]);

  const add = (term) => {
    const t = term.trim();
    if (t && !terms.some((x) => x.toLowerCase() === t.toLowerCase())) setTerms((cur) => [...cur, t].slice(-12));
    setInput('');
  };
  const remove = (t) => setTerms((cur) => cur.filter((x) => x !== t));

  if (error && !data) return <div className="card error" role="alert">{error}</div>;
  if (!data) return <SkeletonPage label="Loading the monitor" tiles={4} cards={4} />;

  const quick = (suggestions || []).filter((s) => !terms.some((t) => t.toLowerCase() === s.toLowerCase())).slice(0, 6);

  return (
    <div className={`monitor ${loading ? 'is-loading' : ''}`} aria-busy={loading}>
      <section className="card m-intro">
        <div className="m-intro-icon" aria-hidden>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6" /></svg>
        </div>
        <div>
          <h2>Public Sentiment Monitor</h2>
          <p>
            <b>Use case:</b> a district office, government department or newsroom tracks how people, places and public issues
            are discussed across the websites it monitors, and is alerted when coverage turns negative. Each alert shows the
            sentence it came from, so an officer can check it before acting.
          </p>
          <p className="muted small">
            Based on {data.pages} saved page{data.pages === 1 ? '' : 's'} in the current filters{data.capped ? ' (latest 500)' : ''}.
            Sentiment is detected automatically and can be wrong, so treat alerts as leads to verify, not conclusions.
          </p>
        </div>
      </section>

      <div className="m-grid">
        <section className="card wide">
          <div className="chart-head">
            <div>
              <h2>Alerts: negative coverage</h2>
              <p className="muted small">People, organisations and places mentioned at least 3 times in mostly negative sentences</p>
            </div>
          </div>
          {data.alerts.length === 0 ? (
            <p className="empty"><span className="status good"><i aria-hidden>✓</i>No alerts</span> Nothing is being discussed negatively often enough to flag.</p>
          ) : (
            <ul className="m-alerts">
              {data.alerts.map((a) => (
                <li key={a.key} className={`m-alert ${a.priority}`}>
                  <div className="m-alert-head">
                    <Status kind={a.priority} />
                    <button type="button" className="m-name link-btn" onClick={() => onOpenEntity(a.key)}>{a.text}</button>
                    <span className="muted small">{TYPE_NAME[a.type]} · {a.mentions} mentions in {a.pages} page{a.pages === 1 ? '' : 's'} · polarity {signed(a.polarity)}</span>
                  </div>
                  <Evidence evidence={a.evidence} onOpenDoc={onOpenDoc} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Issue tracker</h2>
          <p className="muted small m-sub">Each topic's share of negative pages</p>
          <div className="table-wrap">
            <table className="kb-table">
              <thead><tr><th>Issue</th><th className="num">Pages</th><th className="num">Negative</th><th>Status</th></tr></thead>
              <tbody>
                {data.issues.map((i) => (
                  <tr key={i.topic}>
                    <td>{i.topic}</td>
                    <td className="num">{i.pages}</td>
                    <td className="num">{Math.round(i.negativeShare * 100)}%</td>
                    <td><Status kind={i.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2>Places in the news</h2>
          <p className="muted small m-sub">Most mentioned places and the tone around them</p>
          <ul className="m-places">
            {data.places.map((p) => (
              <li key={p.key}>
                <button type="button" className="link-btn" onClick={() => onOpenEntity(p.key)}>{p.text}</button>
                <span className="muted small">{p.mentions} mentions</span>
                <SentimentBadge label={p.sentimentLabel} polarity={p.polarity} />
              </li>
            ))}
          </ul>
        </section>

        <section className="card wide">
          <h2>Watchlist</h2>
          <p className="muted small m-sub">Track any name, place or word (in any language) across the saved pages. Your list stays in this browser.</p>
          <form className="m-add" onSubmit={(e) => { e.preventDefault(); add(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. दिल्ली, police, hospital, किसान" aria-label="Word or name to watch" maxLength={60} />
            <button type="submit" className="primary" disabled={!input.trim()}>Add to watchlist</button>
          </form>
          {quick.length > 0 && (
            <div className="chips m-quick">
              <span className="muted small">Suggestions:</span>
              {quick.map((s) => <button type="button" key={s} className="chip" onClick={() => add(s)}>+ {s}</button>)}
            </div>
          )}
          {data.watchlist.length === 0 ? (
            <p className="empty">Add a word or name to start tracking it.</p>
          ) : (
            <ul className="m-watch">
              {data.watchlist.map((w) => (
                <li key={w.term}>
                  <div className="m-watch-head">
                    <b>{w.term}</b>
                    {w.pages > 0 ? (
                      <>
                        <SentimentBadge label={w.sentimentLabel} polarity={w.polarity} />
                        <span className="muted small">
                          {w.pages} page{w.pages === 1 ? '' : 's'} · {w.sentences} analysed sentence{w.sentences === 1 ? '' : 's'} · polarity {signed(w.polarity)}
                          {w.sentences > 0 && ` · ${w.counts.negative} negative, ${w.counts.positive} positive`}
                        </span>
                      </>
                    ) : <span className="muted small">Not found in these pages</span>}
                    <button type="button" className="link-btn danger m-remove" onClick={() => remove(w.term)} aria-label={`Stop watching ${w.term}`}>Remove</button>
                  </div>
                  <Evidence evidence={w.evidence} onOpenDoc={onOpenDoc} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="muted small m-foot">Monitoring {filters.language ? langName(filters.language) : 'all languages'} · updated {new Date(data.generatedAt).toLocaleString('en-IN')}</p>
    </div>
  );
}
