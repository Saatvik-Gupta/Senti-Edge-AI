// "AI Analytics" page: paste any text and run Module 2 on it directly.
import { useState } from 'react';

import { analyzeText } from '../api.js';
import { langName } from '../languages.js';
import AnalysisView from './AnalysisView.jsx';
import PhotoReader from './PhotoReader.jsx';

const SAMPLES = {
  Hindi: 'प्रधानमंत्री नरेंद्र मोदी ने वाराणसी में नई सड़क परियोजना का उद्घाटन किया। स्थानीय लोगों ने इस फ़ैसले की जमकर तारीफ़ की। हालांकि विपक्ष के नेता अखिलेश यादव ने परियोजना में हुई देरी को लेकर सरकार की कड़ी आलोचना की। उन्होंने कहा कि किसानों को अब तक मुआवज़ा नहीं मिला है।',
  Marathi: 'मुख्यमंत्री देवेंद्र फडणवीस यांनी मुंबईत नव्या मेट्रो मार्गाचे उद्घाटन केले. प्रवाशांनी या निर्णयाचे स्वागत केले. मात्र पावसामुळे पुण्यात अनेक ठिकाणी पाणी साचल्याने नागरिकांचे हाल झाले.',
  Gujarati: 'ભારતીય ક્રિકેટ ટીમે અમદાવાદમાં ઓસ્ટ્રેલિયા સામેની મેચ શાનદાર રીતે જીતી લીધી. કેપ્ટન રોહિત શર્માએ સદી ફટકારી. ચાહકોએ સ્ટેડિયમમાં જોરદાર ઉજવણી કરી.',
  English: 'Infosys reported strong quarterly profits, and its shares rose sharply in Mumbai. However, analysts at Goldman Sachs warned that rising costs in Europe could hurt growth. CEO Salil Parekh said the company remains confident about demand for artificial intelligence services.',
};

export default function AnalyzeText({ initialText }) {
  const [text, setText] = useState(initialText || SAMPLES.Hindi);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showPhoto, setShowPhoto] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await analyzeText(text));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="analyze-page">
      <section className="card">
        <h2>Analyse text</h2>
        <p className="muted">Paste text in English or an Indian language. It runs NER, sentiment, concept and topic discovery on it.</p>
        <div className="chips sample-row">
          <span className="muted small">Samples:</span>
          {Object.keys(SAMPLES).map((k) => (
            <button type="button" key={k} className="chip" onClick={() => setText(SAMPLES[k])} disabled={busy}>{k}</button>
          ))}
        </div>
        <button type="button" className="link-btn photo-toggle" aria-expanded={showPhoto} onClick={() => setShowPhoto((v) => !v)}>
          {showPhoto ? '− Hide photo upload' : '+ Or take the text from a photo (newspaper, notice, screenshot)'}
        </button>
        {showPhoto && <PhotoReader mode="text" onUseText={(t) => { setText(t); setShowPhoto(false); }} />}
        <textarea className="analyze-input" rows={7} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
        <div className="row-end">
          <span className="muted small">{text.trim().length} characters</span>
          <button type="button" className="primary" onClick={run} disabled={busy || text.trim().length < 20}>
            {busy ? 'Analysing…' : 'Analyse'}
          </button>
        </div>
      </section>

      {error && <div className="card error" role="alert">{error}</div>}
      {result && (
        <section className="card">
          <h2>Result <span className="badge lang">{langName(result.language)} · {Math.round(result.languageInfo.confidence * 100)}%</span></h2>
          <AnalysisView analysis={result} lang={result.language} />
        </section>
      )}
    </div>
  );
}
