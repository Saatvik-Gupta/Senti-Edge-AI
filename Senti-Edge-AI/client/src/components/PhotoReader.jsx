// Upload, drop or paste a photo / screenshot. Its text is read on the server (OCR); any web
// addresses found can be added to the crawl, and the text itself can be analysed.
import { useRef, useState } from 'react';

import { readPhoto } from '../api.js';
import { LANGUAGES, langChipProps } from '../languages.js';

const OCR_CODES = new Set(['en', 'hi', 'mr', 'gu', 'bn', 'pa', 'ta', 'te', 'kn', 'ml', 'ur']);
const MAX_SIDE = 2200; // big phone photos are scaled down: faster upload and OCR, same text

/** Reads a file as a data URL, scaling it down first if it is very large. */
async function prepare(file) {
  const original = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('This file is not an image the browser can open'));
    i.src = original;
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  if (scale === 1 && file.size < 3 * 1024 * 1024) return { dataUrl: original, width: img.naturalWidth, height: img.naturalHeight };
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.92), width: canvas.width, height: canvas.height };
}

/**
 * @param {'urls'|'text'} mode  "urls": offer the found addresses; "text": hand back the text
 * @param {(urls: string[]) => void} [onUseUrls]
 * @param {(text: string) => void} [onUseText]
 * @param {(text: string) => void} [onAnalyse]
 */
export default function PhotoReader({ mode = 'urls', onUseUrls, onUseText, onAnalyse, disabled }) {
  const inputRef = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [langs, setLangs] = useState(['en', 'hi']);
  const [state, setState] = useState({ status: 'idle' });
  const [added, setAdded] = useState(new Set());
  const [dragging, setDragging] = useState(false);

  const take = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setState({ status: 'error', error: 'Please choose an image file (PNG, JPEG, WebP).' });
      return;
    }
    try {
      setPhoto({ name: file.name || 'pasted image', ...(await prepare(file)) });
      setState({ status: 'idle' });
      setAdded(new Set());
    } catch (e) {
      setState({ status: 'error', error: e.message });
    }
  };

  const read = async () => {
    setState({ status: 'reading' });
    try {
      setState({ status: 'done', result: await readPhoto(photo.dataUrl, langs) });
    } catch (e) {
      setState({ status: 'error', error: e.message });
    }
  };

  const toggleLang = (code) => setLangs((ls) => {
    if (ls.includes(code)) return ls.length > 1 ? ls.filter((l) => l !== code) : ls;
    return ls.length < 4 ? [...ls, code] : ls;
  });

  const use = (urls) => {
    onUseUrls?.(urls);
    setAdded((cur) => new Set([...cur, ...urls]));
  };

  const r = state.result;

  return (
    <div className="photo">
      <div
        className={`drop ${dragging ? 'over' : ''} ${photo ? 'has-photo' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); take(e.dataTransfer.files[0]); }}
        onPaste={(e) => take([...e.clipboardData.files].find((f) => f.type.startsWith('image/')))}
        tabIndex={0}
        role="button"
        aria-label="Choose, drop or paste a photo"
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) { e.preventDefault(); inputRef.current?.click(); } }}
      >
        {photo ? (
          <>
            <img src={photo.dataUrl} alt="Uploaded photo preview" />
            <span className="drop-name">{photo.name} · {photo.width}×{photo.height} · click to change</span>
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 7h3l2-2h6l2 2h3v12H4z" /><circle cx="12" cy="13" r="3.5" />
            </svg>
            <b>Choose a photo or screenshot</b>
            <span className="muted small">or drag it here, or paste it (Ctrl + V)</span>
          </>
        )}
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { take(e.target.files[0]); e.target.value = ''; }} />
      </div>

      {photo && (
        <>
          <div className="field">
            <span>Text in the photo is in <em>(up to 4)</em></span>
            <div className="chips">
              {LANGUAGES.filter((l) => OCR_CODES.has(l.code)).map((l) => (
                <button type="button" key={l.code} {...langChipProps(l)} className={`chip ${langs.includes(l.code) ? 'active' : ''}`} onClick={() => toggleLang(l.code)} disabled={disabled}>{l.name}</button>
              ))}
            </div>
          </div>
          <button type="button" className="primary" onClick={read} disabled={disabled || state.status === 'reading'}>
            {state.status === 'reading' ? 'Reading the photo…' : 'Read text from photo'}
          </button>
          {state.status === 'reading' && (
            <p className="muted small">The first time a language is used, its OCR data downloads once. That can take a few minutes; after that it takes seconds.</p>
          )}
        </>
      )}

      {state.status === 'error' && <p className="inline-error" role="alert">{state.error}</p>}

      {r && (
        <div className="photo-result" aria-live="polite">
          <p className="muted small">Read {r.words} words · confidence {r.confidence}% · {(r.ms / 1000).toFixed(1)} s</p>

          {mode === 'urls' && (
            r.urls.length ? (
              <>
                <h5>Web addresses found</h5>
                <ul className="photo-urls">
                  {r.urls.map((u) => (
                    <li key={u}>
                      <span className="url" title={u}>{u}</span>
                      <button type="button" className="secondary" disabled={added.has(u) || disabled} onClick={() => use([u])}>
                        {added.has(u) ? 'Added ✓' : 'Add'}
                      </button>
                    </li>
                  ))}
                </ul>
                {r.urls.length > 1 && (
                  <button type="button" className="link-btn" disabled={disabled} onClick={() => use(r.urls)}>Add all {r.urls.length} addresses</button>
                )}
              </>
            ) : <p className="muted small">No web address was found in this photo. You can still analyse its text.</p>
          )}

          {r.text && (
            <>
              <h5>Text in the photo</h5>
              <pre className="photo-text">{r.text}</pre>
              <div className="photo-actions">
                {mode === 'text' && <button type="button" className="secondary" onClick={() => onUseText?.(r.text)}>Use this text</button>}
                {mode === 'urls' && onAnalyse && r.words >= 4 && (
                  <button type="button" className="secondary" onClick={() => onAnalyse(r.text)}>Analyse this text →</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
