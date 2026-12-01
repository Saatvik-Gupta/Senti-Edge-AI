// Pre-download all AI models (~800 MB, one time) so the first analysis is fast.
// Usage: npm run models
import { modelStatus, preloadAll } from '../src/analytics/models.js';

const t0 = Date.now();
console.log('Downloading / loading models...');
await preloadAll();
for (const [key, m] of Object.entries(modelStatus())) console.log(`  ${key.padEnd(11)} ${m.status.padEnd(7)} ${m.id}`);
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
