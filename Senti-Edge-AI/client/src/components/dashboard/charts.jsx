// Small hand-built chart pieces for the dashboard. Each chart has one job, and every value
// is also reachable without hovering: as a direct label or in the card's table view.
import { useEffect, useRef, useState } from 'react';

const fmt = (n) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K` : n.toLocaleString('en-IN'));
export const signed = (p) => `${p > 0 ? '+' : ''}${p}`;
const SENTIMENTS = ['positive', 'neutral', 'negative'];
const NAMES = { positive: 'Positive', neutral: 'Neutral', negative: 'Negative' };

export function StatTile({ label, value, note }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{typeof value === 'number' ? fmt(value) : value}</div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

/** A chart with a Chart / Table switch, so nothing depends on seeing colour or hovering. */
export function ChartCard({ title, subtitle, table, children, wide }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={`card chart-card ${wide ? 'wide' : ''}`}>
      <header className="chart-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        {table && (
          <button type="button" className="link-btn no-print" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
            {asTable ? 'View chart' : 'View table'}
          </button>
        )}
      </header>
      {asTable && table ? <DataTable {...table} /> : children}
    </section>
  );
}

export function DataTable({ headers, rows, numeric = [] }) {
  return (
    <div className="table-wrap">
      <table className="kb-table">
        <thead>
          <tr>{headers.map((h, i) => <th key={h} className={numeric.includes(i) ? 'num' : ''}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>{r.map((c, i) => <td key={i} className={numeric.includes(i) ? 'num' : ''}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ranked horizontal bars: one series, so one colour. The value sits at the bar's tip. */
export function BarList({ items, onSelect }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="bar-list">
      {items.map((it) => {
        const label = (
          <>
            <span className="bar-name" lang={it.lang}>{it.label}</span>
            {it.tag && <span className="bar-tag">{it.tag}</span>}
          </>
        );
        return (
          <li key={it.id}>
            {onSelect
              ? <button type="button" className="bar-label as-link" onClick={() => onSelect(it)}>{label}</button>
              : <span className="bar-label">{label}</span>}
            <span className="bar-track" title={it.hint}>
              <span className="bar-fill" style={{ '--share': it.value / max }} />
              <span className="bar-value">{fmt(it.value)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SentimentLegend() {
  return (
    <ul className="legend chart-legend">
      {SENTIMENTS.map((s) => <li key={s}><i className={`swatch ${s}`} />{NAMES[s]}</li>)}
    </ul>
  );
}

/** One whole split into three parts. A part too narrow for its label prints none. */
export function SentimentSplit({ counts }) {
  const total = SENTIMENTS.reduce((n, s) => n + (counts[s] || 0), 0);
  if (!total) return null;
  const share = (s) => Math.round(((counts[s] || 0) / total) * 100);
  return (
    <>
      <div className="split" role="img" aria-label={SENTIMENTS.map((s) => `${NAMES[s]} ${counts[s] || 0} (${share(s)}%)`).join(', ')}>
        {SENTIMENTS.filter((s) => counts[s]).map((s) => (
          <span key={s} className={`split-part ${s}`} style={{ flexGrow: counts[s] }} title={`${NAMES[s]}: ${counts[s]} pages (${share(s)}%)`}>
            {share(s) >= 10 ? `${share(s)}%` : ''}
          </span>
        ))}
      </div>
      <SentimentLegend />
    </>
  );
}

/** Stacked bars, comparing the sentiment mix of several groups on a shared scale. */
export function StackedBars({ items }) {
  const max = Math.max(...items.map((i) => i.positive + i.neutral + i.negative), 1);
  return (
    <>
      <ul className="stack-list">
        {items.map((it) => {
          const total = it.positive + it.neutral + it.negative;
          return (
            <li key={it.value}>
              <span className="bar-label"><span className="bar-name">{it.label || it.value}</span></span>
              <span className="bar-track">
                <span className="stack" style={{ '--share': total / max }}
                  role="img" aria-label={`${it.label || it.value}: ${SENTIMENTS.map((s) => `${it[s]} ${s}`).join(', ')}`}>
                  {SENTIMENTS.filter((s) => it[s]).map((s) => (
                    <span key={s} className={`stack-part ${s}`} style={{ flexGrow: it[s] }} title={`${it.label || it.value}: ${it[s]} ${s}`} />
                  ))}
                </span>
                <span className="bar-value">{total}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <SentimentLegend />
    </>
  );
}

const HEIGHT = 240;
const PAD = { top: 16, right: 56, bottom: 28, left: 40 };
const Y_TICKS = [1, 0.5, 0, -0.5, -1];

/** Polarity over time. One series, on a fixed -1 to +1 scale so a small wobble doesn't look dramatic. */
export function TrendLine({ points, formatTime }) {
  const wrap = useRef(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!wrap.current) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const iw = Math.max(width - PAD.left - PAD.right, 40);
  const ih = HEIGHT - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * iw : iw / 2);
  const y = (p) => PAD.top + ((1 - p) / 2) * ih;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.polarity).toFixed(1)}`).join(' ');
  const last = points.length - 1;
  const xLabels = [...new Set([0, Math.floor(last / 2), last])];

  const nearest = (clientX) => {
    const rect = wrap.current.getBoundingClientRect();
    const i = Math.round(((clientX - rect.left - PAD.left) / iw) * last);
    return Math.max(0, Math.min(last, i));
  };
  const onKey = (e) => {
    if (e.key === 'ArrowRight') setActive((a) => Math.min(last, (a ?? -1) + 1));
    if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? last + 1) - 1));
    if (e.key === 'Escape') setActive(null);
  };
  const a = active === null ? null : points[active];

  return (
    <div className="trend" ref={wrap}>
      <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" tabIndex={0} onKeyDown={onKey}
        aria-label={`Average polarity across ${points.length} time points, from ${points[0].polarity} to ${points[last].polarity}. Use the left and right arrow keys to read each point.`}
        onPointerMove={(e) => setActive(nearest(e.clientX))} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}>
        {Y_TICKS.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={PAD.left + iw} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis-line' : 'grid-line'} />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="axis-text">{signed(t)}</text>
          </g>
        ))}
        {xLabels.map((i) => (
          <text key={i} x={x(i)} y={HEIGHT - 8} className="axis-text"
            textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}>{formatTime(points[i].at)}</text>
        ))}
        <path d={path} className="trend-line" />
        {a && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + ih} className="crosshair" />}
        <circle cx={x(active ?? last)} cy={y((a || points[last]).polarity)} r={4.5} className="trend-dot" />
        <text x={x(last) + 10} y={y(points[last].polarity) + 4} className="end-label">{signed(points[last].polarity)}</text>
      </svg>
      {a && (
        <div className="chart-tip" style={{ left: Math.min(x(active) + 10, Math.max(width - 180, 0)), top: 8 }}>
          <b>{signed(a.polarity)}</b> average polarity
          <div className="muted small">{formatTime(a.at)} · {a.pages} page{a.pages === 1 ? '' : 's'}</div>
          <div className="muted small">{a.positive} positive, {a.neutral} neutral, {a.negative} negative</div>
        </div>
      )}
    </div>
  );
}
