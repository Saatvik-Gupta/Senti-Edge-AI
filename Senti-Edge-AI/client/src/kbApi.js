// Client for the Module 3 Knowledge Base API.
import { errorFrom } from './api.js';

const RETRYABLE = new Set([502, 503, 504]); // server restarting or database reconnecting
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET with up to `tries` attempts, so a brief server restart or network blip doesn't show an error. */
async function get(path, params = {}, tries = 3) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ).toString();
  const url = `/api/kb${path}${query ? `?${query}` : ''}`;
  for (let attempt = 1; ; attempt += 1) {
    let res;
    try {
      res = await fetch(url);
    } catch {
      if (attempt >= tries) throw new Error('Cannot reach the server. Check that it is running (npm run dev).');
      await sleep(attempt * 1500);
      continue;
    }
    if (res.ok) return res.json();
    if (RETRYABLE.has(res.status) && attempt < tries) {
      await sleep(attempt * 1500);
      continue;
    }
    throw await errorFrom(res);
  }
}

export const kbStatus = () => get('/status', {}, 1);
export const kbStats = () => get('/stats');
export const fetchDashboard = (params) => get('/dashboard', params);
export const fetchMonitor = (params) => get('/monitor', params);
export const listDocuments = (params) => get('/documents', params);
export const getDocument = (id) => get(`/documents/${encodeURIComponent(id)}`);
export const searchDocuments = (params) => get('/search', params);
export const listEntities = (params) => get('/entities', params);
export const entityProfile = (key, source) => get(`/entities/${encodeURIComponent(key)}`, { source });
export const conceptHierarchy = (params) => get('/concepts', params);
export const fetchGraph = (params) => get('/graph', params);

export async function deleteDocument(id) {
  const res = await fetch(`/api/kb/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw await errorFrom(res);
}
