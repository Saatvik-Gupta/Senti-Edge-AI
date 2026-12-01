// Renders one AI analysis result (Module 2): insights, sentiment, entities, concepts,
// topics, relations and evidence sentences. Used in the document modal and the
// "AI Analytics" text page.

import GraphView from './kb/GraphView.jsx';

const TYPE_LABEL = { PER: 'People', ORG: 'Organisations', LOC: 'Locations', TERM: 'Terms' };
const pct = (x) => `${Math.round(x * 100)}%`;

export function SentimentBadge({ label, polarity }) {
  return (
    <span className={`badge senti ${label}`} title={polarity !== undefined ? `polarity ${polarity}` : undefined}>
      {label}
    </span>
  );
}

export function SentimentBar({ distribution }) {
  return (
    <div className="senti-bar" role="img"
      aria-label={`Positive ${pct(distribution.positive)}, neutral ${pct(distribution.neutral)}, negative ${pct(distribution.negative)}`}>
      {['positive', 'neutral', 'negative'].map((k) =>
        distribution[k] > 0 ? <span key={k} className={k} style={{ flexGrow: distribution[k] }} title={`${k} ${pct(distribution[k])}`} /> : null,
      )}
    </div>
  );
}

export default function AnalysisView({ analysis, lang }) {
  const a = analysis;
  const byType = ['PER', 'ORG', 'LOC', 'TERM'].map((t) => [t, a.entities.filter((e) => e.type === t)]).filter(([, l]) => l.length);

  return (
    <div className="analysis">
      <section className="a-block">
        <h4>Insights</h4>
        <ul className="insights" lang={lang}>
          {a.insights.map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      </section>

      <div className="a-grid">
        <section className="a-block">
          <h4>Sentiment</h4>
          <div className="senti-head">
            <SentimentBadge label={a.sentiment.label} polarity={a.sentiment.polarity} />
            <span className="muted">polarity {a.sentiment.polarity > 0 ? '+' : ''}{a.sentiment.polarity}</span>
          </div>
          <SentimentBar distribution={a.sentiment.distribution} />
          <ul className="legend small">
            <li><i className="dot pos" />Positive {a.sentiment.sentenceCounts.positive}</li>
            <li><i className="dot neu" />Neutral {a.sentiment.sentenceCounts.neutral}</li>
            <li><i className="dot neg" />Negative {a.sentiment.sentenceCounts.negative}</li>
          </ul>
          <p className="muted small">{a.sentencesAnalysed} of {a.sentencesTotal} sentences analysed</p>
        </section>

        <section className="a-block">
          <h4>Topics</h4>
          <ul className="topics">
            {a.topics.map((t) => (
              <li key={t.label}>
                <span>{t.label}</span>
                <span className="meter"><span style={{ width: pct(t.score) }} /></span>
                <b>{pct(t.score)}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="a-block">
        <h4>Named entities</h4>
        {byType.length === 0 ? <p className="muted">No entities found.</p> : (
          <div className="entity-groups">
            {byType.map(([t, list]) => (
              <div key={t}>
                <h5>{TYPE_LABEL[t]}</h5>
                <div className="entity-chips" lang={lang}>
                  {list.slice(0, 20).map((e) => (
                    <span key={e.text} className={`entity ${e.sentiment.label}`}
                      title={`${e.mentions} mention(s) · ${e.sentiment.label} (${e.sentiment.polarity}) · confidence ${Math.round(e.score * 100)}%`}>
                      {e.text}{e.mentions > 1 && <small>×{e.mentions}</small>}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            <p className="muted small">Colour shows the sentiment of the sentences each entity appears in.</p>
          </div>
        )}
      </section>

      <div className="a-grid">
        <section className="a-block">
          <h4>Concepts</h4>
          {a.conceptHierarchy.map((h) => (
            <div key={h.topic} className="concept-group">
              <h5>{h.topic}</h5>
              <div className="phrase-chips" lang={lang}>{h.concepts.map((c) => <span key={c}>{c}</span>)}</div>
            </div>
          ))}
        </section>
        <section className="a-block">
          <h4>Keywords</h4>
          <div className="phrase-chips" lang={lang}>
            {a.keywords.map((k) => <span key={k.text} title={`relevance ${k.score} · ${k.count}×`}>{k.text}</span>)}
          </div>
        </section>
      </div>

      {a.graph && (
        <section className="a-block">
          <h4>Knowledge graph</h4>
          <GraphView data={a.graph} language={lang} />
        </section>
      )}

      {a.relations.length > 0 && (
        <section className="a-block">
          <h4>Relationships</h4>
          <ul className="relations" lang={lang}>
            {a.relations.slice(0, 12).map((r, i) => (
              <li key={i} title={r.evidence}>
                <span className={`node ${r.sourceType}`}>{r.source}</span>
                <span className="edge">{r.relation === 'co_occurs_with' ? 'with' : 'about'}</span>
                <span className={`node ${r.targetType}`}>{r.target}</span>
                <span className="muted small">{r.weight}×</span>
                <SentimentBadge label={r.sentiment.label} polarity={r.sentiment.polarity} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {(a.highlights.positive.length > 0 || a.highlights.negative.length > 0) && (
        <section className="a-block">
          <h4>Strongest sentences</h4>
          <ul className="highlights" lang={lang}>
            {[...a.highlights.negative, ...a.highlights.positive].map((h) => (
              <li key={h.index} className={h.label}>{h.text}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="muted small">
        Models: {a.modelsUsed.join(', ')} · {Object.entries(a.timingsMs).map(([k, v]) => `${k} ${v} ms`).join(', ')}
      </p>
    </div>
  );
}
