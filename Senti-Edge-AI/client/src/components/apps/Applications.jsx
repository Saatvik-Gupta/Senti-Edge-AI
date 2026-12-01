// Showcase page: real-life applications of Senti Edge-AI.
// Each one tells a short story (problem, how the system helps, which modules do it), runs a
// live example through the real AI pipeline, and links straight to the feature in the app.
import { useState } from 'react';

import { analyzeText } from '../../api.js';
import { langName } from '../../languages.js';
import { SentimentBadge } from '../AnalysisView.jsx';
import { EducationArt, GovernanceArt, KioskArt, MediaArt } from './Illustrations.jsx';

const TYPE = { PER: 'Person', ORG: 'Organisation', LOC: 'Place', TERM: 'Term' };

const APPS = [
  {
    id: 'governance',
    sector: 'Government · Public grievances',
    title: 'Governance & grievance monitoring',
    teaser: 'Find which places and services people complain about, before small problems grow.',
    Art: GovernanceArt,
    who: 'A District Collector\'s office in Uttar Pradesh',
    problem: 'Hundreds of complaints and local news reports arrive every week in Hindi, Marathi and English. Reading them all by hand is slow, and urgent problems are noticed late.',
    steps: [
      { module: 'Data Ingestion', text: 'Crawls local news sites and public grievance portals every day, in any Indian language.' },
      { module: 'AI Analytics', text: 'Finds the places, departments and people in each complaint, and whether the tone is negative.' },
      { module: 'Knowledge Base', text: 'Links complaints that mention the same place or department, so repeated problems stand out.' },
      { module: 'Dashboard', text: 'The Public Sentiment Monitor raises alerts like "Alambagh: water supply, negative in 8 reports", with the sentence as proof.' },
    ],
    outcome: 'Officers see where action is needed today, and can check every alert against the original text.',
    sample: 'लखनऊ के आलमबाग इलाके में पिछले दस दिनों से पानी की सप्लाई बंद है। नगर निगम में कई बार शिकायत करने के बाद भी कोई कार्रवाई नहीं हुई। स्थानीय लोगों में भारी नाराज़गी है। हालांकि बिजली विभाग ने समय पर मरम्मत का काम पूरा किया, जिसकी लोगों ने तारीफ़ की।',
    open: { target: 'monitor', label: 'Open the Public Sentiment Monitor' },
  },
  {
    id: 'media',
    sector: 'Media · Newsrooms',
    title: 'Media & news monitoring',
    teaser: 'See who is in the news, who they are linked with, and how they are covered.',
    Art: MediaArt,
    who: 'A regional news channel\'s research desk',
    problem: 'Editors need to know how a leader, company or event is being covered across many Hindi and English websites, and who keeps appearing alongside them.',
    steps: [
      { module: 'Data Ingestion', text: 'Collects articles from several news sites, following links a few levels deep.' },
      { module: 'AI Analytics', text: 'Tags every person, organisation and place, and scores the tone of each sentence.' },
      { module: 'Knowledge Base', text: 'The knowledge graph shows who appears with whom, and semantic search finds related stories in any language.' },
      { module: 'Dashboard', text: 'Trends show whether coverage is getting more positive or negative over time.' },
    ],
    outcome: 'Research that took a day of reading becomes a few minutes of exploring the graph.',
    sample: 'Infosys reported strong quarterly profits, and its shares rose sharply in Mumbai. However, analysts at Goldman Sachs warned that rising costs in Europe could hurt growth. CEO Salil Parekh said the company remains confident about demand for artificial intelligence services.',
    open: { target: 'graph', label: 'Explore the knowledge graph' },
  },
  {
    id: 'education',
    sector: 'Education · E-learning',
    title: 'Organising learning content',
    teaser: 'Turn long tutorials and notes into topics and concepts students can browse.',
    Art: EducationArt,
    who: 'An e-learning platform for engineering students',
    problem: 'The platform has thousands of tutorial pages. Students can\'t find which pages cover a concept, and teachers can\'t see what is missing.',
    steps: [
      { module: 'Data Ingestion', text: 'Crawls the platform\'s tutorial pages (for example, a programming site).' },
      { module: 'AI Analytics', text: 'Extracts technical terms (Python, SQL), key phrases and the main topic of each page.' },
      { module: 'Knowledge Base', text: 'The concept hierarchy groups pages by topic; semantic search answers "pages about databases" even without the exact word.' },
      { module: 'Dashboard', text: 'Shows which topics are well covered and which have few pages.' },
    ],
    outcome: 'Students find material by meaning, and teachers see gaps in the course.',
    sample: 'Students learn Python and SQL in the first semester. In Python, they practise loops and functions, and in SQL they query a database. Later they use NumPy and Pandas with Python to analyse data, and NumPy makes the maths fast. Many beginners say Python is easier than Java because its syntax is simple and readable.',
    open: { target: 'analyze', label: 'Analyse this text in AI Analytics' },
  },
  {
    id: 'kiosk',
    sector: 'Citizen services · Information centres',
    title: 'Multilingual information kiosks',
    teaser: 'Serve citizens in their own language, from content written in many languages.',
    Art: KioskArt,
    who: 'A village information kiosk under Digital India',
    problem: 'Government notices and news exist in many languages, but a citizen in Gujarat or Maharashtra needs them in their own language, with the key facts pulled out.',
    steps: [
      { module: 'Data Ingestion', text: 'Detects the language of every page automatically (Hindi, Marathi, Gujarati, Bengali, Tamil and more).' },
      { module: 'AI Analytics', text: 'Finds names, places and the main topic in that same language, using Indian-language AI models.' },
      { module: 'Knowledge Base', text: 'Each language gets its own graph, labelled in that language, so it reads naturally.' },
      { module: 'Dashboard', text: 'Shows how much content exists per language, to see which languages are under-served.' },
    ],
    outcome: 'Citizens get the key facts in their own language, without the kiosk needing a person who reads every script.',
    sample: 'ગુજરાત સરકારે અમદાવાદ અને વડોદરામાં નવી આરોગ્ય યોજના શરૂ કરી છે. આ યોજનાથી દર્દીઓને સરકારી હોસ્પિટલોમાં મફત સારવાર અને દવાઓ મળશે. ડૉક્ટરોએ કહ્યું કે આથી ગરીબ પરિવારોને મોટી રાહત મળશે.',
    open: { target: 'analyze', label: 'Analyse this text in AI Analytics' },
  },
];

function LiveExample({ app, onOpen }) {
  const [state, setState] = useState({ status: 'idle' });

  const run = async () => {
    setState({ status: 'running' });
    try {
      setState({ status: 'done', result: await analyzeText(app.sample) });
    } catch (e) {
      setState({ status: 'error', error: e.message });
    }
  };

  const r = state.result;
  const entities = r?.entities.filter((e) => e.type !== 'TERM').slice(0, 8) || [];
  const terms = r?.entities.filter((e) => e.type === 'TERM').slice(0, 6) || [];

  return (
    <div className="live">
      <div className="live-head">
        <h4>Live example</h4>
        <span className="muted small">Real AI, running now on this sample</span>
      </div>
      <blockquote className="live-sample" lang={r?.language}>{app.sample}</blockquote>
      <div className="live-actions">
        <button type="button" className="primary" onClick={run} disabled={state.status === 'running'}>
          {state.status === 'running' ? 'Analysing…' : state.status === 'done' ? 'Run again' : 'Run live example'}
        </button>
        <button type="button" className="secondary" onClick={() => onOpen(app.open.target, app.sample)}>{app.open.label} →</button>
      </div>
      {state.status === 'error' && <p className="inline-error" role="alert">{state.error}</p>}
      {r && (
        <div className="live-result" aria-live="polite">
          <div className="live-facts">
            <div><span className="muted small">Language</span><b>{langName(r.language)}</b></div>
            <div><span className="muted small">Overall tone</span><SentimentBadge label={r.sentiment.label} polarity={r.sentiment.polarity} /></div>
            <div><span className="muted small">Main topic</span><b>{r.topics[0]?.label || '–'}</b></div>
            <div><span className="muted small">Time taken</span><b>{(Object.values(r.timingsMs).reduce((a, b) => a + b, 0) / 1000).toFixed(1)} s</b></div>
          </div>
          {entities.length + terms.length > 0 && (
            <>
              <h5>Found in the text</h5>
              <div className="entity-chips" lang={r.language}>
                {entities.map((e) => (
                  <span key={e.text} className={`entity ${e.sentiment.label}`} title={`${TYPE[e.type]} · ${e.sentiment.label}`}>
                    <em className="etype">{e.type}</em>{e.text}
                  </span>
                ))}
                {terms.map((e) => <span key={e.text} className="entity neutral"><em className="etype">TERM</em>{e.text}</span>)}
              </div>
            </>
          )}
          <h5>What the system concludes</h5>
          <ul className="insights" lang={r.language}>{r.insights.slice(0, 3).map((s) => <li key={s}>{s}</li>)}</ul>
          {(r.highlights.negative[0] || r.highlights.positive[0]) && (
            <ul className="highlights" lang={r.language}>
              {r.highlights.negative[0] && <li className="negative"><b>Most negative:</b> {r.highlights.negative[0].text}</li>}
              {r.highlights.positive[0] && <li className="positive"><b>Most positive:</b> {r.highlights.positive[0].text}</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function Applications({ onOpen }) {
  const [selected, setSelected] = useState(APPS[0].id);
  const [step, setStep] = useState(0);
  const app = APPS.find((a) => a.id === selected);

  const choose = (id) => {
    setSelected(id);
    setStep(0);
  };

  return (
    <div className="apps">
      <section className="card apps-hero">
        <div>
          <h2>From research project to real use</h2>
          <p>
            Senti Edge-AI reads web text in English and Indian languages, finds who and what it is about and how it feels,
            and connects it all into a searchable knowledge graph. Here are four places that matters. Pick one to see the
            story, then run it live.
          </p>
        </div>
        <ol className="apps-flow" aria-label="How the system works">
          {['Collect', 'Analyse', 'Connect', 'Act'].map((s, i) => <li key={s}><span>{i + 1}</span>{s}</li>)}
        </ol>
      </section>

      <div className="apps-grid" role="tablist" aria-label="Real-life applications">
        {APPS.map(({ id, sector, title, teaser, Art }) => (
          <button type="button" key={id} role="tab" aria-selected={selected === id} className={`app-card ${selected === id ? 'active' : ''}`} onClick={() => choose(id)}>
            <Art />
            <span className="app-sector">{sector}</span>
            <b>{title}</b>
            <span className="muted small">{teaser}</span>
          </button>
        ))}
      </div>

      <section className="card app-detail" role="tabpanel" aria-label={app.title} key={app.id}>
        <div className="app-detail-head">
          <app.Art />
          <div>
            <span className="app-sector">{app.sector}</span>
            <h2>{app.title}</h2>
            <p className="app-who"><b>Example user:</b> {app.who}</p>
            <h4>The problem</h4>
            <p>{app.problem}</p>
          </div>
        </div>

        <h4>How Senti Edge-AI helps</h4>
        <ol className="app-steps">
          {app.steps.map((s, i) => (
            <li key={s.module}>
              <button type="button" className={step === i ? 'active' : ''} aria-expanded={step === i} onClick={() => setStep(i)}>
                <span className="step-num">{i + 1}</span>
                <span className="step-mod">{s.module}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="step-text" aria-live="polite"><b>{app.steps[step].module}:</b> {app.steps[step].text}</p>
        <div className="step-nav">
          <button type="button" className="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>← Previous</button>
          <button type="button" className="secondary" disabled={step === app.steps.length - 1} onClick={() => setStep(step + 1)}>Next →</button>
        </div>

        <p className="app-outcome"><b>Result:</b> {app.outcome}</p>

        <LiveExample key={app.id} app={app} onOpen={onOpen} />
      </section>
    </div>
  );
}
