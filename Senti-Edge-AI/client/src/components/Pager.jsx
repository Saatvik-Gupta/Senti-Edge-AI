// Page controls for long tables: "Showing 1–15 of 60" with previous / next and page numbers.
import { useEffect, useState } from 'react';

/** Splits `items` into pages. Goes back to page 1 when the list itself changes. */
export function usePaged(items, size = 15) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  useEffect(() => setPage(0), [items]);
  const current = Math.min(page, pages - 1);
  return { rows: items.slice(current * size, current * size + size), page: current, pages, setPage, size, total: items.length };
}

/** Page numbers to show: always first and last, the current one and its neighbours. */
function numbers(page, pages) {
  const keep = new Set([0, pages - 1, page - 1, page, page + 1]);
  const out = [];
  for (let i = 0; i < pages; i += 1) {
    if (keep.has(i)) out.push(i);
    else if (out[out.length - 1] !== '…') out.push('…');
  }
  return out;
}

export default function Pager({ page, pages, setPage, size, total, noun = 'rows' }) {
  if (total <= size) return null;
  const from = page * size + 1;
  const to = Math.min(total, from + size - 1);
  return (
    <nav className="pager no-print" aria-label="Pages">
      <span className="muted small">Showing <b>{from}–{to}</b> of <b>{total}</b> {noun}</span>
      <div className="pager-buttons">
        <button type="button" className="pg" onClick={() => setPage(page - 1)} disabled={page === 0} aria-label="Previous page">‹</button>
        {numbers(page, pages).map((n, i) => (n === '…'
          ? <span key={`gap${i}`} className="pg-gap">…</span>
          : <button type="button" key={n} className={`pg ${n === page ? 'active' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n + 1}</button>))}
        <button type="button" className="pg" onClick={() => setPage(page + 1)} disabled={page === pages - 1} aria-label="Next page">›</button>
      </div>
    </nav>
  );
}
