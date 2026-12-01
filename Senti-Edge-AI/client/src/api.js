// Client for the Module 1 ingestion API (NDJSON streaming) and Module 2 analysis API.

export async function errorFrom(res) {
  const body = await res.json().catch(() => ({}));
  const issues = body.issues?.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  return new Error(issues || body.error || `Request failed (${res.status})`);
}

export async function modelStatus() {
  const res = await fetch('/api/analyze/models');
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function readPhoto(image, languages) {
  const res = await fetch('/api/ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image, languages }),
  });
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function analyzeText(text) {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

/**
 * Starts an ingestion job and calls onEvent for every progress event.
 * Resolves with the final result. Pass an AbortSignal to stop the crawl.
 */
export async function streamIngest(config, { onEvent, signal }) {
  const res = await fetch('/api/ingest/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
    signal,
  });

  if (!res.ok) throw await errorFrom(res);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let result = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const event = JSON.parse(line);
      if (event.event === 'result') result = event.data;
      else onEvent?.(event);
    }
  }
  return result;
}
