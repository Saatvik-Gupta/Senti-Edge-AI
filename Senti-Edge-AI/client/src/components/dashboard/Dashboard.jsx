// Module 4: Interactive Analytics Dashboard. One filter row scopes every number below it.
import { useCallback, useEffect, useMemo, useState } from 'react';

import { fetchDashboard, getDocument, kbStats } from '../../kbApi.js';
import { langName } from '../../languages.js';
import { SentimentBadge } from '../AnalysisView.jsx';
import DocumentModal from '../DocumentModal.jsx';
import { TYPE_NAME } from '../kb/EntitiesPanel.jsx';
import EntityProfile from '../kb/EntityProfile.jsx';
import { BarList, ChartCard, DataTable, SentimentSplit, StackedBars, StatTile, TrendLine, signed } from './charts.jsx';
import { downloadCsv, downloadJson, entityColumns, pageColumns } from './exports.js';
import Monitor from './Monitor.jsx';
import Pager, { usePaged } from '../Pager.jsx';
import SkeletonPage from '../Skeleton.jsx';

const NO_PAGES = [];

const RANGES = [
  { value: '', label: 'All time' },
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
];
const NO_FILTERS = { source: '', language: '', sentiment: '', days: '' };

const timeFormatter = (unit) => (iso) => {
  const d = new Date(iso);
  if (unit === 'hour') return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric' });
  if (unit === 'month') return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export default function Dashboard({ onShowInGraph, initialPane = 'overview' }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [options, setOptions] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [profileKey, setProfileKey] = useState(null);
  const [openDoc, setOpenDoc] = useState(null);
  const [pane, setPane] = useState(initialPane);

  useEffect(() => {
    kbStats().then(setOptions).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    let live = true;
    setLoading(true); // the previous charts stay on screen, dimmed, until the new data arrives
    fetchDashboard(filters)
      .then((r) => {
        if (live) {
          setData(r);
          setError(null);
        }
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [filters]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const filtered = Object.values(filters).some(Boolean);

  const showDocument = useCallback(async (id) => {
    try {
      setOpenDoc(await getDocument(id));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  const summary = useMemo(() => [
    filters.source ? `URL: ${filters.source}` : 'All URLs',
    filters.language ? langName(filters.language) : 'all languages',
    filters.sentiment || 'all sentiment',
    RANGES.find((r) => r.value === filters.days)?.label.toLowerCase(),
  ].join(' · '), [filters]);

  if (error && !data) return <div className="card error" role="alert">{error}</div>;
  const paged = usePaged(data?.pages ?? NO_PAGES, 12);
  if (!data) return <SkeletonPage label="Loading the dashboard" tiles={5} cards={4} />;

  const counts = Object.fromEntries(data.sentiment.map((s) => [s.value, s.count]));
  const empty = data.totals.documents === 0;
  const formatTime = timeFormatter(data.trend.unit);
  const stamp = new Date(data.generatedAt);

  return (
    <div className="dash">
      {error && <div className="card error" role="alert">{error}</div>}

      <div className="print-only report-head">
        <h1>Senti Edge-AI: {pane === 'monitor' ? 'Public Sentiment Monitor' : 'Analytics Report'}</h1>
        <p>Generated {stamp.toLocaleString('en-IN')}</p>
        <p>Filters: {summary}</p>
      </div>

      <div className="dash-filters no-print">
        <select value={filters.days} onChange={set('days')} aria-label="Date range">
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <select value={filters.source} onChange={set('source')} aria-label="Source URL">
          <option value="">All URLs</option>
          {options?.sources.map((s) => <option key={s.url} value={s.url}>{s.url}</option>)}
        </select>
        <select value={filters.language} onChange={set('language')} aria-label="Language">
          <option value="">All languages</option>
          {options?.languages.map((l) => <option key={l.value} value={l.value}>{langName(l.value)}</option>)}
        </select>
        <select value={filters.sentiment} onChange={set('sentiment')} aria-label="Sentiment">
          <option value="">All sentiment</option>
          <option value="positive">Positive</option>
          <option value="neutral">Neutral</option>
          <option value="negative">Negative</option>
        </select>
        {filtered && <button type="button" className="link-btn" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>}
        <span className="dash-actions">
          <button type="button" className="secondary" disabled={empty} onClick={() => window.print()}>Print / Save PDF</button>
          <button type="button" className="secondary" disabled={empty} onClick={() => downloadCsv('senti-pages', pageColumns, data.pages)}>Pages CSV</button>
          <button type="button" className="secondary" disabled={empty} onClick={() => downloadCsv('senti-entities', entityColumns, data.entities)}>Entities CSV</button>
          <button type="button" className="secondary" disabled={empty} onClick={() => downloadJson('senti-dashboard', { filters, ...data })}>JSON</button>
        </span>
      </div>

      <nav className="tabs dash-tabs no-print" aria-label="Dashboard views">
        <button type="button" className={pane === 'overview' ? 'active' : ''} aria-current={pane === 'overview' ? 'page' : undefined} onClick={() => setPane('overview')}>Analytics overview</button>
        <button type="button" className={pane === 'monitor' ? 'active' : ''} aria-current={pane === 'monitor' ? 'page' : undefined} onClick={() => setPane('monitor')}>
          Application: Public Sentiment Monitor
        </button>
      </nav>

      {empty ? (
        <section className="card welcome">
          <h2>{filtered ? 'No saved pages match these filters' : 'Nothing saved yet'}</h2>
          <p className="muted">{filtered ? 'Clear a filter or choose a wider date range.' : 'Crawl a URL in Data Ingestion with "Save to Knowledge Base" on.'}</p>
        </section>
      ) : pane === 'monitor' ? (
        <Monitor
          filters={filters}
          suggestions={data.topEntities.filter((e) => e.type !== 'TERM').map((e) => e.text)}
          onOpenEntity={setProfileKey}
          onOpenDoc={showDocument}
        />
      ) : (
        <div className={`dash-grid ${loading ? 'is-loading' : ''}`} aria-busy={loading}>
          <section className="card wide stat-row">
            <StatTile label="Pages" value={data.totals.documents} />
            <StatTile label="Words analysed" value={data.totals.words} />
            <StatTile label="Average polarity" value={signed(data.totals.polarity)} note={`${data.totals.polarityLabel}, on a -1 to +1 scale`} />
            <StatTile label="Unique entities" value={data.totals.entities} />
            <StatTile label="Unique concepts" value={data.totals.concepts} />
          </section>

          <section className="card wide">
            <h2>Key findings</h2>
            <ul className="insights">{data.insights.map((s) => <li key={s}>{s}</li>)}</ul>
          </section>

          <ChartCard title="Sentiment of pages" subtitle="Share of saved pages by overall tone" wide
            table={{ headers: ['Sentiment', 'Pages'], rows: data.sentiment.map((s) => [s.value, s.count]), numeric: [1] }}>
            <SentimentSplit counts={counts} />
          </ChartCard>

          <ChartCard title="Sentiment trend" subtitle="Average polarity per crawl time, from -1 (negative) to +1 (positive)" wide
            table={data.trend.points.length ? {
              headers: ['Time', 'Avg polarity', 'Pages', 'Positive', 'Neutral', 'Negative'],
              rows: data.trend.points.map((p) => [formatTime(p.at), signed(p.polarity), p.pages, p.positive, p.neutral, p.negative]),
              numeric: [1, 2, 3, 4, 5],
            } : null}>
            {data.trend.points.length >= 2
              ? <TrendLine points={data.trend.points} formatTime={formatTime} />
              : (
                <p className="empty">
                  A trend needs crawls at two or more different times. So far there is one point
                  {data.trend.points[0] ? `: ${signed(data.trend.points[0].polarity)} on ${formatTime(data.trend.points[0].at)}` : ''}.
                  Crawl the same URL again later to see how its sentiment changes.
                </p>
              )}
          </ChartCard>

          <ChartCard title="Topics" subtitle="Pages by main topic"
            table={{ headers: ['Topic', 'Pages', 'Avg polarity'], rows: data.topics.map((t) => [t.value, t.count, signed(t.polarity)]), numeric: [1, 2] }}>
            <BarList items={data.topics.slice(0, 10).map((t) => ({ id: t.value, label: t.value, value: t.count, hint: `Average polarity ${signed(t.polarity)}` }))} />
          </ChartCard>

          <ChartCard title="Most mentioned entities" subtitle="Click a name for its profile"
            table={{
              headers: ['Entity', 'Type', 'Mentions', 'Pages', 'Sentiment'],
              rows: data.topEntities.map((e) => [e.text, TYPE_NAME[e.type], e.mentions, e.documents, e.sentimentLabel]),
              numeric: [2, 3],
            }}>
            <BarList
              items={data.topEntities.slice(0, 10).map((e) => ({ id: e.key, label: e.text, tag: TYPE_NAME[e.type], value: e.mentions, hint: `${e.documents} page(s), ${e.sentimentLabel}` }))}
              onSelect={(it) => setProfileKey(it.id)}
            />
          </ChartCard>

          <ChartCard title="Sentiment by language" subtitle="Multilingual comparison, in pages"
            table={{
              headers: ['Language', 'Pages', 'Words', 'Positive', 'Neutral', 'Negative', 'Avg polarity'],
              rows: data.languages.map((l) => [langName(l.value), l.count, l.words, l.positive, l.neutral, l.negative, signed(l.polarity)]),
              numeric: [1, 2, 3, 4, 5, 6],
            }}>
            <StackedBars items={data.languages.map((l) => ({ ...l, label: langName(l.value) }))} />
          </ChartCard>

          <ChartCard title="Sentiment by website" subtitle="Pages from each site"
            table={{ headers: ['Website', 'Pages', 'Positive', 'Neutral', 'Negative'], rows: data.domains.map((d) => [d.value, d.count, d.positive, d.neutral, d.negative]), numeric: [1, 2, 3, 4] }}>
            <StackedBars items={data.domains} />
          </ChartCard>

          <ChartCard title="Entity types" subtitle="Unique entities found, by type"
            table={{ headers: ['Type', 'Unique entities', 'Mentions'], rows: data.entityTypes.map((t) => [TYPE_NAME[t.value], t.entities, t.mentions]), numeric: [1, 2] }}>
            <BarList items={data.entityTypes.map((t) => ({ id: t.value, label: TYPE_NAME[t.value], value: t.entities, hint: `${t.mentions} mentions` }))} />
          </ChartCard>

          <section className="card">
            <h2>Top concepts</h2>
            <p className="muted small">Ranked by how many pages share them</p>
            <div className="phrase-chips concept-cloud">
              {data.topConcepts.map((c) => <span key={c.key} title={`${c.topic} · ${c.count} mention(s)`}>{c.text} <small className="muted">{c.documents}</small></span>)}
            </div>
          </section>

          <section className="card wide">
            <h2>Pages</h2>
            <p className="muted small">{data.pagesCapped ? `Latest ${data.pages.length} of ${data.totals.documents} pages. ` : ''}Click a title to open its analysis</p>
            <div className="table-wrap">
              <table className="kb-table">
                <thead>
                  <tr><th>Page</th><th>Language</th><th>Sentiment</th><th className="num">Polarity</th><th>Topic</th><th className="num">Words</th></tr>
                </thead>
                <tbody>
                  {data.pages.map((p, i) => (
                    // Rows off the current page are hidden on screen but still printed.
                    <tr key={p.id} className={Math.floor(i / paged.size) === paged.page ? '' : 'off-page'}>
                      <td className="page-cell">
                        <button type="button" className="link-btn" lang={p.language} onClick={() => showDocument(p.id)}>{p.title || p.url}</button>
                        <div className="muted small">{p.domain}</div>
                      </td>
                      <td>{langName(p.language)}</td>
                      <td>{p.sentimentLabel && <SentimentBadge label={p.sentimentLabel} polarity={p.polarity} />}</td>
                      <td className="num">{signed(p.polarity)}</td>
                      <td>{p.mainTopic || '–'}</td>
                      <td className="num">{p.wordCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager {...paged} noun="pages" />
          </section>

          <section className="card wide print-only">
            <h2>Top entities</h2>
            <DataTable
              headers={['Entity', 'Type', 'Mentions', 'Pages', 'Sentiment']}
              rows={data.topEntities.map((e) => [e.text, TYPE_NAME[e.type], e.mentions, e.documents, e.sentimentLabel])}
              numeric={[2, 3]}
            />
          </section>
        </div>
      )}

      {profileKey && (
        <EntityProfile
          entityKey={profileKey}
          source={filters.source}
          blockEscape={Boolean(openDoc)}
          onClose={() => setProfileKey(null)}
          onOpenEntity={setProfileKey}
          onOpenDoc={showDocument}
          onShowInGraph={(key) => onShowInGraph(filters.source, key)}
        />
      )}
      {openDoc && <DocumentModal key={openDoc.id} doc={openDoc} onClose={() => setOpenDoc(null)} />}
    </div>
  );
}
