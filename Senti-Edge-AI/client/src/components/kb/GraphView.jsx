// Expandable knowledge graph. It starts small (the source and its pages) and grows as the
// reader opens nodes: click a node to show its connections, click again to hide them.
// Positions persist between steps, so opening a node doesn't reshuffle what's already there.
// Used for a crawled URL, a single page, and pasted text. Labels follow the content's language.
import { forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { graphText } from '../../languages.js';

const TYPES = ['PAGE', 'PER', 'ORG', 'LOC', 'TERM', 'CONCEPT'];
const ROOT = 'ROOT';
const PAGE_STEP = 8; // children shown per click of "show more"
const MAX_LABEL = 22;
const clip = (t) => ([...t].length > MAX_LABEL ? `${[...t].slice(0, MAX_LABEL - 1).join('')}…` : t);
const isMention = (l) => l.relation === 'mentions';
const isContains = (l) => l.relation === 'contains';
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Pushes apart any two nodes whose dot-and-label boxes overlap, so names stay readable. */
function separate(nodes, strength) {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const ox = (a.w + b.w) / 2 + 6 - Math.abs(dx);
      const oy = (a.h + b.h) / 2 + 4 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      const alongX = ox < oy;
      const push = (alongX ? ox : oy) * strength * 0.5;
      const sign = (alongX ? dx : dy) >= 0 ? 1 : -1;
      const axis = alongX ? 'x' : 'y';
      if (a.fx == null) a[axis] -= sign * push;
      if (b.fx == null) b[axis] += sign * push;
    }
  }
}

/** Full graph as lookups: nodes by key, and each node's neighbours (strongest first). */
function index(data, rootLabel) {
  const nodes = new Map(data.nodes.map((n) => [n.key, n]));
  const edges = data.edges.map((e) => ({ ...e }));
  const pages = data.nodes.filter((n) => n.type === 'PAGE');
  let root = data.center && nodes.has(data.center) ? data.center : null;
  if (!root && pages.length === 1) root = pages[0].key;
  if (!root) {
    // Several pages: a source node holds them together, so the graph starts from one place.
    nodes.set(ROOT, { key: ROOT, text: rootLabel || 'Source', type: 'SOURCE' });
    for (const p of pages) edges.push({ key: `${ROOT}|${p.key}`, source: ROOT, target: p.key, relation: 'contains', weight: 1 });
    root = ROOT;
  }
  const adj = new Map([...nodes.keys()].map((k) => [k, []]));
  for (const e of edges) {
    if (!adj.has(e.source) || !adj.has(e.target)) continue;
    adj.get(e.source).push({ other: e.target, edge: e });
    adj.get(e.target).push({ other: e.source, edge: e });
  }
  // Some items are linked to each other but to no page in this view. Join each such group
  // to the root through its best-connected item, so every node can be reached by opening.
  const link = (e) => {
    edges.push(e);
    adj.get(e.source).push({ other: e.target, edge: e });
    adj.get(e.target).push({ other: e.source, edge: e });
  };
  const reached = new Set([root]);
  const walk = (start) => {
    const group = [start];
    reached.add(start);
    for (let i = 0; i < group.length; i++) {
      for (const a of adj.get(group[i])) {
        if (!reached.has(a.other)) {
          reached.add(a.other);
          group.push(a.other);
        }
      }
    }
    return group;
  };
  walk(root);
  for (const key of nodes.keys()) {
    if (reached.has(key)) continue;
    const hub = walk(key).sort((a, b) => adj.get(b).length - adj.get(a).length)[0];
    link({ key: `${root}|${hub}`, source: root, target: hub, relation: 'mentions', weight: 1, polarity: 0, sentimentLabel: 'neutral' });
  }

  const rank = (a) => (isContains(a.edge) ? 0 : isMention(a.edge) ? 2 : 1);
  for (const list of adj.values()) list.sort((a, b) => rank(a) - rank(b) || b.edge.weight - a.edge.weight);
  // The source starts with just its pages; anything joined to it above waits for "show more".
  const rootShows = root === ROOT ? Math.max(pages.length, 1) : PAGE_STEP;
  return { nodes, edges, adj, root, rootShows };
}

export default function GraphView({ data, language, actions, rootLabel }) {
  const t = graphText(language);
  const g = useMemo(() => (data?.nodes.length ? index(data, rootLabel) : null), [data, rootLabel]);

  const [mode, setMode] = useState('graph');
  const [hidden, setHidden] = useState(() => new Set());
  const [expanded, setExpanded] = useState(() => new Set());
  const [limits, setLimits] = useState(() => new Map());
  const [hovered, setHovered] = useState(null);
  const [picked, setPicked] = useState(null); // { node: key } or { edge: key }
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [allLabels, setAllLabels] = useState(false);
  const [box, setBox] = useState({ left: -520, top: -340, width: 1040, height: 680 });
  const [, setFrame] = useState(0);

  const svgRef = useRef(null);
  const innerRef = useRef(null);
  const simRef = useRef(null);
  const posRef = useRef(new Map()); // key -> simulation node, kept across steps
  const linksRef = useRef([]);
  const drag = useRef(null);

  // A new graph starts with only the root open.
  useEffect(() => {
    if (!g) return;
    posRef.current = new Map();
    setExpanded(new Set([g.root]));
    setLimits(new Map());
    setPicked(null);
    setHovered(null);
    setView({ k: 1, x: 0, y: 0 });
  }, [g]);

  const neighbours = useCallback((key) => (g?.adj.get(key) || []).filter((a) => !hidden.has(g.nodes.get(a.other).type)), [g, hidden]);
  const shownCount = useCallback((key) => limits.get(key) || (key === g?.root ? g.rootShows : PAGE_STEP), [g, limits]);

  // What's on screen: walk out from the root through open nodes only.
  const visible = useMemo(() => {
    if (!g) return new Set();
    const seen = new Set([g.root]);
    const queue = [g.root];
    while (queue.length) {
      const k = queue.shift();
      if (!expanded.has(k)) continue;
      for (const a of neighbours(k).slice(0, shownCount(k))) {
        if (!seen.has(a.other)) {
          seen.add(a.other);
          queue.push(a.other);
        }
      }
    }
    return seen;
  }, [g, expanded, neighbours, shownCount]);

  const visibleEdges = useMemo(() => (g ? g.edges.filter((e) => visible.has(e.source) && visible.has(e.target)) : []), [g, visible]);
  const hiddenCount = (key) => neighbours(key).filter((a) => !visible.has(a.other)).length;

  // Keep one simulation; feed it the visible nodes each time the set changes.
  useEffect(() => {
    if (!g) return undefined;
    const pos = posRef.current;
    const degree = (k) => g.adj.get(k)?.length || 0;
    const nodes = [...visible].map((key, i) => {
      let n = pos.get(key);
      if (!n) {
        const info = g.nodes.get(key);
        const r = info.type === 'SOURCE' ? 18 : info.type === 'PAGE' ? 13 : 6 + Math.min(8, Math.sqrt(degree(key)) * 1.8);
        // New nodes start beside the node that revealed them, so they grow out of it.
        const parent = visibleEdges.map((e) => (e.source === key ? e.target : e.target === key ? e.source : null)).find((p) => p && pos.has(p));
        const from = parent ? pos.get(parent) : { x: 0, y: 0 };
        const angle = (i * 2.399) % (Math.PI * 2);
        n = { ...info, r, w: Math.max([...clip(info.text)].length * 7.6 + 8, r * 2), h: r * 2 + 22, x: from.x + Math.cos(angle) * 40, y: from.y + Math.sin(angle) * 40 };
        if (key === g.root) Object.assign(n, { x: 0, y: 0, fx: 0, fy: 0 });
        pos.set(key, n);
      }
      return n;
    });
    const links = visibleEdges.map((e) => ({ ...e }));
    linksRef.current = links;

    const sim = simRef.current || forceSimulation();
    simRef.current = sim;
    sim.nodes(nodes)
      .force('link', forceLink(links).id((d) => d.key).distance((l) => (isContains(l) ? 170 : isMention(l) ? 120 : 95)).strength(0.35))
      .force('charge', forceManyBody().strength(-260).distanceMax(520))
      .force('x', forceX(0).strength(0.025))
      .force('y', forceY(0).strength(0.035))
      .force('labels', (alpha) => separate(nodes, Math.min(1, alpha * 3)))
      .on('tick', () => setFrame((f) => f + 1))
      .on('end', () => fit(nodes));

    if (reducedMotion()) {
      sim.stop();
      sim.tick(300);
      setFrame((f) => f + 1);
      fit(nodes);
    } else {
      sim.alpha(0.7).restart();
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, visible, visibleEdges]);

  useEffect(() => () => simRef.current?.stop(), []);

  function fit(nodes = [...visible].map((k) => posRef.current.get(k)).filter(Boolean)) {
    if (!nodes.length) return;
    const pad = 50;
    const left = Math.min(...nodes.map((n) => n.x - n.w / 2)) - pad;
    const top = Math.min(...nodes.map((n) => n.y - n.r)) - pad;
    const right = Math.max(...nodes.map((n) => n.x + n.w / 2)) + pad;
    const bottom = Math.max(...nodes.map((n) => n.y + n.h)) + pad;
    // Never zoom in past the natural size, so a small graph doesn't turn into giant dots.
    const width = Math.max(right - left, 760);
    const height = Math.max(bottom - top, 500);
    setBox({ left: (left + right) / 2 - width / 2, top: (top + bottom) / 2 - height / 2, width, height });
    setView({ k: 1, x: 0, y: 0 });
  }

  if (!g) return <p className="empty">{t.empty}</p>;

  // ---------- actions ----------
  const showMore = (key) => setLimits((cur) => new Map(cur).set(key, shownCount(key) + PAGE_STEP));
  const toggle = (key) => {
    // The root always stays open: clicking it shows more of what's under it instead.
    if (key === g.root) {
      if (hiddenCount(key) > 0) showMore(key);
      return;
    }
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else if (neighbours(key).length) next.add(key);
      return next;
    });
  };
  const expandAll = () => {
    setExpanded(new Set([...g.nodes.keys()]));
    setLimits(new Map([...g.nodes.keys()].map((k) => [k, Infinity])));
  };
  const collapseAll = () => {
    setExpanded(new Set([g.root]));
    setLimits(new Map());
    setPicked(null);
  };

  /** Opens the nodes on the way from the root to `key`, so it becomes visible. */
  const reveal = (key) => {
    const parent = new Map([[g.root, null]]);
    const queue = [g.root];
    while (queue.length && !parent.has(key)) {
      const k = queue.shift();
      for (const a of neighbours(k)) {
        if (!parent.has(a.other)) {
          parent.set(a.other, k);
          queue.push(a.other);
        }
      }
    }
    if (!parent.has(key)) return;
    const path = [];
    for (let k = key; k !== null; k = parent.get(k)) path.unshift(k);
    setExpanded((cur) => new Set([...cur, ...path.slice(0, -1)]));
    setLimits((cur) => {
      const next = new Map(cur);
      for (let i = 0; i < path.length - 1; i++) {
        const at = neighbours(path[i]).findIndex((a) => a.other === path[i + 1]) + 1;
        if (at > shownCount(path[i])) next.set(path[i], at);
      }
      return next;
    });
  };
  const showEdge = (e) => {
    reveal(e.source);
    reveal(e.target);
    setPicked({ edge: e.key });
  };

  const toggleType = (type) => setHidden((cur) => {
    const next = new Set(cur);
    if (next.has(type)) next.delete(type);
    else next.add(type);
    return next;
  });

  // ---------- drawing ----------
  const pos = posRef.current;
  const nodes = [...visible].map((k) => pos.get(k)).filter(Boolean);
  const links = linksRef.current.filter((l) => typeof l.source === 'object' && visible.has(l.source.key) && visible.has(l.target.key));
  const touches = (l, key) => (l.source.key ?? l.source) === key || (l.target.key ?? l.target) === key;
  const focusNode = hovered || picked?.node || null;
  const focusEdge = !hovered && picked?.edge ? links.find((l) => l.key === picked.edge) : null;
  const isOn = (l) => (focusEdge ? l === focusEdge : focusNode ? touches(l, focusNode) : true);
  const nodeOn = (n) => {
    if (focusEdge) return n === focusEdge.source || n === focusEdge.target;
    if (!focusNode) return true;
    return n.key === focusNode || links.some((l) => touches(l, focusNode) && touches(l, n.key));
  };

  const counts = {};
  g.nodes.forEach((n) => { counts[n.type] = (counts[n.type] || 0) + 1; });
  const present = TYPES.filter((type) => counts[type]);
  const realEdges = g.edges.filter((e) => !isMention(e) && !isContains(e)).sort((a, b) => b.weight - a.weight);
  const nodeText = (key) => g.nodes.get(key)?.text || key;

  const selNode = picked?.node ? g.nodes.get(picked.node) : null;
  const selAll = selNode ? neighbours(selNode.key) : [];
  const selOpen = selNode && expanded.has(selNode.key);
  const selMore = selNode && selOpen ? Math.max(0, selAll.length - shownCount(selNode.key)) : 0;

  // Dragging a node moves it; a press without movement opens or closes it.
  const toLocal = (e) => {
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(innerRef.current.getScreenCTM().inverse());
  };
  const onNodeDown = (e, n) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { node: n, x: e.clientX, y: e.clientY, moved: false };
  };
  const onNodeMove = (e) => {
    const d = drag.current;
    if (!d?.node) return;
    if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
    if (!d.moved) return;
    const p = toLocal(e);
    d.node.fx = p.x;
    d.node.fy = p.y;
    simRef.current?.alphaTarget(0.25).restart();
  };
  const onNodeUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.node) return;
    simRef.current?.alphaTarget(0);
    if (d.moved) {
      if (d.node.key !== g.root) {
        d.node.fx = null;
        d.node.fy = null;
      }
      return;
    }
    setPicked({ node: d.node.key });
    toggle(d.node.key);
  };

  const onBgDown = (e) => {
    if (e.target.closest('.g-node, .g-hit')) return;
    drag.current = { pan: true, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onBgMove = (e) => {
    const d = drag.current;
    if (!d?.pan) return;
    const rect = svgRef.current.getBoundingClientRect();
    const unit = Math.max(box.width / rect.width, box.height / rect.height);
    const dx = (e.clientX - d.x) * unit;
    const dy = (e.clientY - d.y) * unit;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };
  const onBgUp = () => {
    if (drag.current?.pan && !drag.current.moved) setPicked(null);
    if (drag.current?.pan) drag.current = null;
  };
  const zoom = (factor) => setView((v) => {
    const k = Math.min(4, Math.max(0.4, v.k * factor));
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    return { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k };
  });

  const Tone = ({ label }) => <span className={`badge senti ${label}`}>{t[label]}</span>;
  const keyOf = (end) => end?.key ?? end;
  /** The relation on a link: from the server for real links, fixed for page links. */
  const relOf = (e) => e.rel
    || (isContains(e) ? { code: 'contains', directed: true, from: keyOf(e.source), to: keyOf(e.target) }
      : isMention(e) ? { code: 'mentions', directed: true, from: keyOf(e.source), to: keyOf(e.target) }
        : { code: 'with', directed: false, from: keyOf(e.source), to: keyOf(e.target) });
  const relText = (e) => t.rel[relOf(e).code] || relOf(e).code;
  const relLine = (e) => {
    const r = relOf(e);
    return t.relSentence(nodeText(r.from), relText(e), nodeText(r.to), r.directed);
  };
  // Labels appear on the links of the focused node (or link). "Show all" adds every link
  // with a named relation; plain "mentioned with" / "about" links would only add clutter.
  const named = (l) => !['with', 'about', 'mentions', 'contains'].includes(relOf(l).code);
  const showLabel = (l) => l === focusEdge || (focusNode && !focusEdge && touches(l, focusNode))
    || (allLabels && named(l));
  const describe = (e) => (isContains(e) ? t.contains(nodeText(e.source), nodeText(e.target))
    : isMention(e) ? t.pageMentions(nodeText(e.source), nodeText(e.target))
      : t.together(nodeText(e.source), nodeText(e.target), e.weight));

  return (
    <div className="g-wrap" lang={language}>
      <div className="g-toolbar">
        <div className="g-types" role="group" aria-label={t.title}>
          {present.map((type) => (
            <button type="button" key={type} className={`g-type ${hidden.has(type) ? 'off' : ''}`} aria-pressed={!hidden.has(type)} onClick={() => toggleType(type)}>
              <i className={`dot g-${type}`} />{t[type]} <b>{counts[type]}</b>
            </button>
          ))}
        </div>
        <div className="g-tools">
          {mode === 'graph' && (
            <>
              <button type="button" className="secondary" onClick={expandAll}>{t.expandAll}</button>
              <button type="button" className="secondary" onClick={collapseAll}>{t.collapseAll}</button>
              <button type="button" className={`secondary ${allLabels ? 'on' : ''}`} aria-pressed={allLabels} onClick={() => setAllLabels((v) => !v)}>{allLabels ? t.hideLabels : t.allLabels}</button>
            </>
          )}
          <div className="segmented two g-mode" role="radiogroup" aria-label={t.title}>
            {[['graph', t.viewGraph], ['list', t.viewList]].map(([id, label]) => (
              <button type="button" key={id} role="radio" aria-checked={mode === id} className={mode === id ? 'active' : ''} onClick={() => setMode(id)}>{label}</button>
            ))}
          </div>
        </div>
      </div>

      {mode === 'list' ? (
        <div className="table-wrap g-table">
          <table className="kb-table">
            <thead><tr><th>{t.connection}</th><th>{t.relation}</th><th className="num">{t.times}</th><th>{t.tone}</th><th>{t.example}</th></tr></thead>
            <tbody>
              {[...realEdges, ...g.edges.filter(isMention).sort((a, b) => b.weight - a.weight)].map((l) => (
                <tr key={l.key}>
                  <td>{isMention(l) ? describe(l) : relLine(l)}</td>
                  <td><span className={`rel-chip ${relOf(l).code}`}>{relText(l)}</span></td>
                  <td className="num">{l.weight}</td>
                  <td>{isMention(l) ? '–' : <Tone label={l.sentimentLabel} />}</td>
                  <td className="g-evidence">{l.evidence || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="g-layout">
          <div className="g-canvas">
            <svg ref={svgRef} className="graph" viewBox={`${box.left} ${box.top} ${box.width} ${box.height}`} role="group" aria-label={t.title}
              onPointerDown={onBgDown} onPointerMove={onBgMove} onPointerUp={onBgUp}>
              <g ref={innerRef} transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                <defs>
                  {['positive', 'neutral', 'negative', 'mention', 'contains'].map((tone) => (
                    <marker key={tone} id={`g-arr-${tone}`} className={`g-arrow ${tone}`} viewBox="0 0 10 10" refX="9" refY="5"
                      markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
                      <path d="M0,0 L10,5 L0,10 z" />
                    </marker>
                  ))}
                </defs>
                {links.map((l) => {
                  const r = relOf(l);
                  const [a, b] = r.from === l.target.key ? [l.target, l.source] : [l.source, l.target];
                  const tone = isContains(l) ? 'contains' : isMention(l) ? 'mention' : l.sentimentLabel;
                  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                  const cut = r.directed ? b.r + 5 : 0;
                  const x2 = b.x - ((b.x - a.x) / len) * cut;
                  const y2 = b.y - ((b.y - a.y) / len) * cut;
                  return (
                    <g key={l.key}>
                      <line x1={a.x} y1={a.y} x2={x2} y2={y2}
                        className={`g-edge ${tone} ${isOn(l) ? '' : 'dim'} ${focusEdge === l ? 'sel' : ''}`}
                        markerEnd={r.directed ? `url(#g-arr-${tone})` : undefined}
                        strokeWidth={isContains(l) || isMention(l) ? 1.2 : Math.min(6, 1.5 + Math.log2(Math.max(l.weight, 1)) * 1.3)} />
                      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="g-hit"
                        onClick={() => setPicked({ edge: l.key })} />
                    </g>
                  );
                })}
                {nodes.map((n) => {
                  const more = hiddenCount(n.key);
                  const open = expanded.has(n.key) && neighbours(n.key).length > 0;
                  return (
                    <g key={n.key} className={`g-node ${n.type} ${nodeOn(n) ? '' : 'dim'} ${n.key === picked?.node ? 'sel' : ''} ${more || open ? 'can-toggle' : ''}`}
                      transform={`translate(${n.x},${n.y})`} role="button" tabIndex={0}
                      aria-expanded={more || open ? open : undefined}
                      aria-label={`${n.text}, ${t[n.type]}${more ? `, ${t.hiddenCount(more)}` : ''}`}
                      onPointerDown={(e) => onNodeDown(e, n)} onPointerMove={onNodeMove} onPointerUp={onNodeUp}
                      onPointerEnter={() => setHovered(n.key)} onPointerLeave={() => setHovered(null)}
                      onFocus={() => setHovered(n.key)} onBlur={() => setHovered(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPicked({ node: n.key });
                          toggle(n.key);
                        }
                      }}>
                      {n.type === 'PAGE' || n.type === 'SOURCE'
                        ? <rect className="g-shape" x={-n.r} y={-n.r} width={n.r * 2} height={n.r * 2} rx={n.type === 'SOURCE' ? 6 : 4} />
                        : n.type === 'CONCEPT'
                          ? <path className="g-shape" d={`M0,${-n.r * 1.15} L${n.r * 1.15},0 L0,${n.r * 1.15} L${-n.r * 1.15},0 Z`} />
                          : <circle className="g-shape" r={n.r} />}
                      {(more > 0 || open) && (
                        <g className="g-badge" transform={`translate(${n.r * 0.95},${-n.r * 0.95})`}>
                          <circle r={more > 0 && !open ? 9 : 7} />
                          <text y={3.5} textAnchor="middle">{open && !more ? '−' : `+${more > 99 ? '99' : more}`}</text>
                        </g>
                      )}
                      <text className="g-label" y={n.r + 16} textAnchor="middle">{clip(n.text)}</text>
                      <title>{n.text}</title>
                    </g>
                  );
                })}
                {links.filter(showLabel).map((l) => {
                  const text = relText(l);
                  const w = [...text].length * 6.8 + 14;
                  return (
                    <g key={`rel-${l.key}`} className={`g-rel ${relOf(l).code} ${l === focusEdge ? 'sel' : ''}`}
                      transform={`translate(${(l.source.x + l.target.x) / 2},${(l.source.y + l.target.y) / 2})`}
                      onClick={() => setPicked({ edge: l.key })}>
                      <rect x={-w / 2} y={-10} width={w} height={20} rx={10} />
                      <text y={4} textAnchor="middle">{text}</text>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="g-zoom">
              <button type="button" onClick={() => zoom(1.3)} aria-label="Zoom in">+</button>
              <button type="button" onClick={() => zoom(1 / 1.3)} aria-label="Zoom out">−</button>
              <button type="button" onClick={() => fit()}>{t.fit}</button>
            </div>
            <div className="g-count muted small">{t.showing(visible.size, g.nodes.size)}</div>
          </div>

          <aside className="g-side">
            {focusEdge ? (
              <>
                <p className="g-sentence">{isMention(focusEdge) || isContains(focusEdge) ? describe(focusEdge) : relLine(focusEdge)}{isMention(focusEdge) ? ` (${focusEdge.weight}×)` : ''}</p>
                {!isMention(focusEdge) && !isContains(focusEdge) && (
                  <>
                    <p className="g-row">{t.relation}: <span className={`rel-chip ${relOf(focusEdge).code}`}>{relText(focusEdge)}</span></p>
                    <p className="muted small">{relOf(focusEdge).cue ? t.cueWord(relOf(focusEdge).cue) : relOf(focusEdge).code === 'in' ? t.cueIn : relOf(focusEdge).code === 'about' ? t.cueAbout : t.noCue}</p>
                    <p className="muted small">{t.together(nodeText(keyOf(focusEdge.source)), nodeText(keyOf(focusEdge.target)), focusEdge.weight)}</p>
                    <p className="g-row">{t.tone}: <Tone label={focusEdge.sentimentLabel} /></p>
                    {focusEdge.evidence && (
                      <>
                        <h4>{t.example}</h4>
                        <blockquote className="g-quote">{focusEdge.evidence}</blockquote>
                      </>
                    )}
                    <p className="muted small">{t.caveat}</p>
                  </>
                )}
                <button type="button" className="link-btn" onClick={() => setPicked(null)}>← {t.back}</button>
              </>
            ) : selNode ? (
              <>
                <h3 className="g-title">{selNode.text}</h3>
                <p className="muted small">{t[selNode.type]} · {t.linked(selAll.length)}</p>
                <div className="g-actions">
                  {selAll.length > 0 && (
                    <button type="button" className="primary g-open" onClick={() => toggle(selNode.key)}>
                      {selOpen ? t.collapse : t.expand}
                    </button>
                  )}
                  {selMore > 0 && <button type="button" className="secondary" onClick={() => showMore(selNode.key)}>{t.more(Math.min(PAGE_STEP, selMore))}</button>}
                  {actions && selNode.type !== 'SOURCE' && actions(selNode)}
                </div>
                <ul className="g-links">
                  {selAll.slice(0, 14).map((a) => {
                    const other = g.nodes.get(a.other);
                    return (
                      <li key={a.edge.key}>
                        <button type="button" onClick={() => showEdge(a.edge)}>
                          <span>
                            <span className={`rel-chip ${relOf(a.edge).code}`}>
                              {relOf(a.edge).directed ? (relOf(a.edge).from === selNode.key ? '→ ' : '← ') : ''}{relText(a.edge)}
                            </span>{' '}
                            <i className={`dot g-${other.type}`} />{other.text}{!visible.has(other.key) && <em className="g-hidden-tag"> · {t.hiddenTag}</em>}
                          </span>
                          <span className="muted small">{a.edge.weight}×</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" className="link-btn" onClick={() => setPicked(null)}>← {t.back}</button>
              </>
            ) : (
              <>
                <h4>{t.strongest}</h4>
                {realEdges.length === 0 ? <p className="muted small">{t.noLinks}</p> : (
                  <ul className="g-links">
                    {realEdges.slice(0, 6).map((l) => (
                      <li key={l.key}>
                        <button type="button" onClick={() => showEdge(l)}>
                          <span>{relLine(l)}</span>
                          <span className="muted small">{l.weight}×</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <h4>{t.howTitle}</h4>
                <ul className="g-key">
                  <li><svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden><circle r="7" className="g-key-dot" /><circle cx="6" cy="-6" r="6" className="g-key-badge" /></svg>{t.keyBadge}</li>
                  <li><svg width="26" height="8" aria-hidden><line x1="0" y1="4" x2="26" y2="4" className="g-edge positive" strokeWidth="3" /></svg>{t.positive}</li>
                  <li><svg width="26" height="8" aria-hidden><line x1="0" y1="4" x2="26" y2="4" className="g-edge neutral" strokeWidth="3" /></svg>{t.neutral}</li>
                  <li><svg width="26" height="8" aria-hidden><line x1="0" y1="4" x2="26" y2="4" className="g-edge negative" strokeWidth="3" /></svg>{t.negative}</li>
                  <li><svg width="26" height="8" aria-hidden><line x1="0" y1="4" x2="26" y2="4" className="g-edge mention" strokeWidth="1.5" /></svg>{t.mentionLine}</li>
                </ul>
                <ul className="g-how">
                  <li>{t.how1}</li>
                  <li>{t.how2}</li>
                  <li>{t.how3}</li>
                </ul>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
