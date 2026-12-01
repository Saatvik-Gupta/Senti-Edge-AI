// "Knowledge Base" page (Module 3): search, entities, concepts and the knowledge graph.
import { useCallback, useEffect, useState } from 'react';

import { getDocument, kbStats, kbStatus } from '../../kbApi.js';
import DocumentModal from '../DocumentModal.jsx';
import ConceptsPanel from './ConceptsPanel.jsx';
import EntitiesPanel from './EntitiesPanel.jsx';
import EntityProfile from './EntityProfile.jsx';
import GraphPanel from './GraphPanel.jsx';
import SearchPanel from './SearchPanel.jsx';
import SkeletonPage from '../Skeleton.jsx';

const TABS = [
  { id: 'search', label: 'Search' },
  { id: 'entities', label: 'Entities' },
  { id: 'concepts', label: 'Concepts' },
  { id: 'graph', label: 'Knowledge graph' },
];

export default function KnowledgeBase({ initialSource = null, initialTab = 'search', initialCenter = null }) {
  const [status, setStatus] = useState(null);
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState(initialTab);
  const [error, setError] = useState(null);
  const [profileKey, setProfileKey] = useState(null);
  const [openDoc, setOpenDoc] = useState(null);
  const [graphCenter, setGraphCenter] = useState(initialCenter);
  // '' = all URLs. null until stats load, then defaults to the most recently crawled URL.
  const [source, setSource] = useState(initialSource);

  const refresh = useCallback(async () => {
    try {
      const s = await kbStatus();
      setStatus(s);
      if (s.connected) {
        const st = await kbStats();
        setStats(st);
        setSource((cur) => {
          if (cur === null) return st.sources[0]?.url ?? '';
          // The selected URL may have just lost its last document.
          return cur && !st.sources.some((x) => x.url === cur) ? '' : cur;
        });
      }
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const showDocument = async (id) => {
    try {
      setOpenDoc(await getDocument(id));
    } catch (e) {
      setError(e.message);
    }
  };

  const changeSource = (e) => {
    setSource(e.target.value);
    setGraphCenter(null);
  };

  const showInGraph = (key) => {
    setProfileKey(null);
    setGraphCenter(key);
    setTab('graph');
  };

  if (error && !status) return <div className="card error" role="alert">{error}</div>;
  if (!status) return <SkeletonPage label="Connecting to the Knowledge Base" tiles={5} cards={2} />;
  if (!status.connected) {
    return (
      <section className="card error" role="alert">
        <h2>Knowledge Base is not connected</h2>
        <p>{status.error || 'The server is still connecting. Reload in a few seconds.'}</p>
      </section>
    );
  }

  const c = stats?.counts;
  return (
    <div className="kb">
      {error && <div className="card error" role="alert">{error}</div>}

      <section className="card">
        <div className="tiles five">
          {[['Documents', c?.documents], ['Entities', c?.entities], ['Concepts', c?.concepts], ['Relationships', c?.relations], ['Crawls', c?.crawls]].map(([label, value]) => (
            <div className="tile" key={label}>
              <div className="tile-value">{value ?? <span className="sk sk-num" aria-label="Loading" />}</div>
              <div className="tile-label">{label}</div>
            </div>
          ))}
        </div>
      </section>

      {c && c.documents === 0 ? (
        <section className="card welcome">
          <h2>The Knowledge Base is empty</h2>
          <p className="muted">Go to Data Ingestion, keep "Save to Knowledge Base" on, and crawl some URLs.</p>
        </section>
      ) : (
        <>
          <label className="source-picker">
            <span>Source</span>
            <select value={source ?? ''} onChange={changeSource}>
              <option value="">All URLs</option>
              {stats?.sources.map((s) => <option key={s.url} value={s.url}>{s.url} ({s.documents} page{s.documents === 1 ? '' : 's'})</option>)}
            </select>
          </label>

          <nav className="tabs kb-tabs" aria-label="Knowledge Base sections">
            {TABS.map((t) => (
              <button type="button" key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </nav>

          {source !== null && tab === 'search' && <SearchPanel stats={stats} source={source} onOpenDoc={showDocument} onOpenEntity={setProfileKey} onShowInGraph={showInGraph} onChanged={refresh} />}
          {source !== null && tab === 'entities' && <EntitiesPanel source={source} onOpenEntity={setProfileKey} />}
          {source !== null && tab === 'concepts' && <ConceptsPanel source={source} onShowInGraph={showInGraph} />}
          {source !== null && tab === 'graph' && <GraphPanel source={source} center={graphCenter} setCenter={setGraphCenter} onOpenEntity={setProfileKey} onOpenDoc={showDocument} />}
        </>
      )}

      {profileKey && (
        <EntityProfile
          entityKey={profileKey}
          source={source}
          blockEscape={Boolean(openDoc)}
          onClose={() => setProfileKey(null)}
          onOpenEntity={setProfileKey}
          onOpenDoc={showDocument}
          onShowInGraph={showInGraph}
        />
      )}
      {openDoc && <DocumentModal key={openDoc.id} doc={openDoc} onClose={() => setOpenDoc(null)} />}
    </div>
  );
}
