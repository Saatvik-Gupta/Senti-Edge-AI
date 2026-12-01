// Grey placeholder shapes shown while data loads, so the page keeps its layout instead of
// flashing a line of "Loading…" text.

/** A row of stat tiles. */
export function SkeletonTiles({ count = 5 }) {
  return (
    <div className="sk-tiles" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-tile" key={i}><span className="sk sk-num" /><span className="sk sk-line short" /></div>
      ))}
    </div>
  );
}

/** A card-shaped placeholder with a title and a few lines (or a chart block). */
export function SkeletonCard({ lines = 3, chart = false, wide = false }) {
  return (
    <div className={`card sk-card ${wide ? 'wide' : ''}`} aria-hidden>
      <span className="sk sk-title" />
      {chart ? <span className="sk sk-chart" /> : Array.from({ length: lines }, (_, i) => <span className={`sk sk-line ${i === lines - 1 ? 'short' : ''}`} key={i} />)}
    </div>
  );
}

/** A whole page of placeholders, with a screen-reader message. */
export default function SkeletonPage({ label = 'Loading', tiles = 5, cards = 4 }) {
  return (
    <div className="sk-page" role="status" aria-live="polite">
      <span className="visually-hidden">{label}…</span>
      {tiles > 0 && <div className="card"><SkeletonTiles count={tiles} /></div>}
      <div className="sk-grid">
        {Array.from({ length: cards }, (_, i) => <SkeletonCard key={i} chart={i % 2 === 0} />)}
      </div>
    </div>
  );
}
