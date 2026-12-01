// Pretrained Hugging Face models (ONNX, run locally with transformers.js).
// Model files are downloaded once into server/models/ and reused; no user data is stored there.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { env, pipeline } from '@huggingface/transformers';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../models');
env.cacheDir = path.join(ROOT, 'hub');
env.localModelPath = path.join(ROOT, 'local');
env.allowLocalModels = true;

export const MODELS = {
  nerIndic: {
    id: 'indic-ner-muril', // assembled locally, see ensureIndicNer()
    task: 'token-classification',
    dtype: 'q8',
    description: 'MuRIL fine-tuned on Naamapadam: PER / ORG / LOC in 11 Indian languages',
    source: 'theanugrah/muril-indic-ner (ONNX int8) + vaibhav006/indic-ner-muril-naamapadam (tokenizer)',
  },
  nerLatin: {
    id: 'onnx-community/bert-base-multilingual-cased-ner-hrl-ONNX',
    task: 'token-classification',
    dtype: 'q8',
    description: 'mBERT NER: PER / ORG / LOC for English and other Latin-script languages',
  },
  sentiment: {
    id: 'onnx-community/twitter-xlm-roberta-base-sentiment-ONNX',
    task: 'text-classification',
    dtype: 'q8',
    description: 'XLM-RoBERTa sentiment: negative / neutral / positive, multilingual incl. Hindi',
  },
  embeddings: {
    id: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
    task: 'feature-extraction',
    dtype: 'q8',
    description: 'Multilingual Sentence-BERT embeddings (50+ languages) for concepts, keyphrases and topics',
  },
};

// The Indic NER ONNX repo has no tokenizer.json, which transformers.js needs; the
// base model has it. Assemble both into the layout transformers.js expects.
const INDIC_FILES = [
  ['theanugrah/muril-indic-ner', 'config.json', 'config.json'],
  ['theanugrah/muril-indic-ner', 'model.onnx', 'onnx/model_quantized.onnx'],
  ['vaibhav006/indic-ner-muril-naamapadam', 'tokenizer.json', 'tokenizer.json'],
  ['vaibhav006/indic-ner-muril-naamapadam', 'tokenizer_config.json', 'tokenizer_config.json'],
];

async function ensureIndicNer(onLog = console.log) {
  const dir = path.join(env.localModelPath, MODELS.nerIndic.id);
  for (const [repo, file, target] of INDIC_FILES) {
    const dest = path.join(dir, target);
    if (existsSync(dest)) continue;
    onLog(`Downloading ${repo}/${file} ...`);
    const res = await fetch(`https://huggingface.co/${repo}/resolve/main/${file}`);
    if (!res.ok) throw new Error(`Failed to download ${repo}/${file}: HTTP ${res.status}`);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  }
}

const loaded = new Map(); // key -> Promise<pipeline>
const status = {}; // key -> 'loading' | 'ready' | 'error: ...'

/** Lazily load (and on first use, download) a model pipeline. */
export function getModel(key) {
  if (!loaded.has(key)) {
    const m = MODELS[key];
    status[key] = 'loading';
    const p = (async () => {
      if (key === 'nerIndic') await ensureIndicNer();
      const pipe = await pipeline(m.task, m.id, { dtype: m.dtype });
      status[key] = 'ready';
      return pipe;
    })().catch((err) => {
      status[key] = `error: ${err.message}`;
      loaded.delete(key); // allow retry
      throw err;
    });
    loaded.set(key, p);
  }
  return loaded.get(key);
}

export const modelStatus = () =>
  Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, { ...m, status: status[k] || 'not_loaded' }]));

export const preloadAll = () => Promise.all(Object.keys(MODELS).map(getModel));
