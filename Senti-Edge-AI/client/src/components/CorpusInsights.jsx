// Aggregated AI results across all analysed documents of a crawl.
import { useMemo } from 'react';

import { SentimentBar } from './AnalysisView.jsx';

export default function CorpusInsights({ documents, running, total }) {
  const analysed = documents.filter((d) => d.analysis);

  const agg = useMemo(() => {
    const docSent = { positive: 0, neutral: 0, negative: 0 };
    const entities = new Map();
    const topics = new Map();
    for (const d of analysed) {
      const a = d.analysis;
      docSent[a.sentiment.label]++;
      for (const e of a.entities) {
        const k = `${e.type}:${e.text}`;
        const cur = entities.get(k) || { text: e.text, type: e.type, mentions: 0, docs: 0, polaritySum: 0 };
        cur.mentions += e.mentions;
        cur.docs++;
        cur.polaritySum += e.sentiment.polarity * e.mentions;
        entities.set(k, cur);
      }
      const t = a.topics[0];
      if (t) topics.set(t.label, (topics.get(t.label) || 0) + 1);
    }
    const n = analysed.length || 1;
    return {
      docSent,
      distribution: { positive: docSent.positive / n, neutral: docSent.neutral / n, negative: docSent.negative / n },
      entities: [...entities.values()].sort((a, b) => b.mentions - a.mentions).slice(0, 15),
      topics: [...topics.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [analysed]);

  const label = (p) => (p > 0.1 ? 'positive' : p < -0.1 ? 'negative' : 'neutral');

  return (
    <section className="card corpus">
      <div className="docs-head">
        <h2>AI insights across documents</h2>
        <span className="muted small">
          {analysed.length} / {total} analysed{running || analysed.length < total ? ' · analysing…' : ''}
        </span>
      </div>
      {analysed.length === 0 ? (
        <p className="empty">Analysis results appear as each document is processed.</p>
      ) : (
        <div className="corpus-grid">
          <div>
            <h5>Document sentiment</h5>
            <SentimentBar distribution={agg.distribution} />
            <ul className="legend small">
              <li><i className="dot pos" />Positive {agg.docSent.positive}</li>
              <li><i className="dot neu" />Neutral {agg.docSent.neutral}</li>
              <li><i className="dot neg" />Negative {agg.docSent.negative}</li>
            </ul>
            <h5>Main topics</h5>
            <ul className="topic-counts">
              {agg.topics.map(([t, c]) => <li key={t}>{t} <b>{c}</b></li>)}
            </ul>
          </div>
          <div>
            <h5>Most mentioned entities</h5>
            <div className="entity-chips">
              {agg.entities.map((e) => (
                <span key={`${e.type}:${e.text}`} className={`entity ${label(e.polaritySum / e.mentions)}`}
                  title={`${e.type} · ${e.mentions} mentions in ${e.docs} document(s)`}>
                  <em className="etype">{e.type}</em>{e.text}<small>×{e.mentions}</small>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
