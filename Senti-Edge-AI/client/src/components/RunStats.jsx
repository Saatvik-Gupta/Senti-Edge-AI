import { langName } from '../languages.js';

const REASON_LABELS = {
  too_short: 'Too little text',
  blocked_by_robots: 'Blocked by robots.txt',
  language_filtered: 'Other language',
  duplicate_exact: 'Exact duplicate',
  duplicate_near: 'Near duplicate',
  not_html: 'Not a web page',
  no_main_content: 'No main content',
  timeout: 'Timed out',
  too_large: 'Page too large',
};
export const reasonLabel = (r) => {
  const key = (r || '').split(':')[0];
  return REASON_LABELS[key] || (key.startsWith('http_') ? `HTTP ${key.slice(5)}` : key.replace(/_/g, ' '));
};

export default function RunStats({ stats, running, currentDepth, maxDepth }) {
  const skippedTotal = Object.values(stats.skipped).reduce((a, b) => a + b, 0);
  const langs = Object.entries(stats.languages).sort((a, b) => b[1] - a[1]);
  const langTotal = langs.reduce((a, [, n]) => a + n, 0);

  return (
    <section className="card stats">
      <div className="tiles">
        <Tile label="Pages fetched" value={stats.pagesFetched} />
        <Tile label="Documents accepted" value={stats.documentsAccepted} accent />
        <Tile label="Skipped" value={skippedTotal} />
        <Tile
          label={running ? 'Crawling level' : 'Time'}
          value={running ? `${currentDepth ?? 0} / ${maxDepth}` : `${stats.durationSeconds ?? 0}s`}
        />
      </div>

      {langTotal > 0 && (
        <div className="lang-breakdown">
          <div className="lang-bar" role="img" aria-label="Language distribution">
            {langs.map(([code, n], i) => (
              <span key={code} className={`seg c${i % 6}`} style={{ flexGrow: n }} title={`${langName(code)}: ${n}`} />
            ))}
          </div>
          <ul className="legend">
            {langs.map(([code, n], i) => (
              <li key={code}><i className={`dot c${i % 6}`} />{langName(code)} <b>{n}</b></li>
            ))}
          </ul>
        </div>
      )}

      {skippedTotal > 0 && (
        <ul className="skip-reasons">
          {Object.entries(stats.skipped).map(([r, n]) => (
            <li key={r}>{reasonLabel(r)} <b>{n}</b></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Tile({ label, value, accent }) {
  return (
    <div className={`tile ${accent ? 'accent' : ''}`}>
      <div className="tile-value">{value}</div>
      <div className="tile-label">{label}</div>
    </div>
  );
}
