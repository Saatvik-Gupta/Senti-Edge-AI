// Report and data export, only when the user clicks. Nothing is written automatically.
import { langName } from '../../languages.js';
import { TYPE_NAME } from '../kb/EntitiesPanel.jsx';

export const pageColumns = [
  ['Title', (p) => p.title],
  ['URL', (p) => p.url],
  ['Website', (p) => p.domain],
  ['Language', (p) => langName(p.language)],
  ['Sentiment', (p) => p.sentimentLabel],
  ['Polarity', (p) => p.polarity],
  ['Topic', (p) => p.mainTopic],
  ['Words', (p) => p.wordCount],
  ['Fetched', (p) => p.fetchedAt],
];

export const entityColumns = [
  ['Entity', (e) => e.text],
  ['Type', (e) => TYPE_NAME[e.type]],
  ['Mentions', (e) => e.mentions],
  ['Pages', (e) => e.documents],
  ['Sentiment', (e) => e.sentimentLabel],
  ['Polarity', (e) => e.polarity],
];

/**
 * Page text comes from the web, so a title like "=HYPERLINK(...)" must not run as a formula
 * when the file is opened in Excel.
 */
function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function save(name, extension, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.${extension}`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(name, columns, rows) {
  const lines = [
    columns.map(([h]) => csvCell(h)).join(','),
    ...rows.map((r) => columns.map(([, get]) => csvCell(get(r))).join(',')),
  ];
  // The byte-order mark makes Excel read Hindi, Marathi and Gujarati correctly.
  save(name, 'csv', 'text/csv;charset=utf-8', `﻿${lines.join('\r\n')}`);
}

export function downloadJson(name, data) {
  save(name, 'json', 'application/json', JSON.stringify(data, null, 2));
}
