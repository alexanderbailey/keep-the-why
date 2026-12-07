'use strict';
// Reads and writes DECISIONS.md and DECISIONS-HISTORY.md at the project root.
// The files are plain Markdown that people edit by hand too, so parsing is forgiving:
// "## " starts a decision, "- Field: value" lines are its fields, anything else is kept as it is.
const fs = require('fs');
const path = require('path');
const { tokens, similarity } = require('./util');

const FILE = 'DECISIONS.md';
const HISTORY = 'DECISIONS-HISTORY.md';

const HEADER = `# Decisions

Kept by keep-the-why. One entry per decision, newest first: a short title, then the decision in one sentence.
When a decision changes, its entry is replaced and the old version moves to ${HISTORY}.
Edit by hand any time.
`;

const HISTORY_HEADER = `# Decision history

Decisions that ended or were replaced, newest first. Kept for the record; never loaded into Claude's context.
`;

// Field order in the file. Unknown fields keep their place after these.
const ORDER = ['ended', 'decision', 'why', 'agreed by', 'learned from', 'source', 'about', 'ends when', 'replaces', 'blocked', 'said again'];
const LABEL = {
  'ended': 'Ended', 'decision': 'Decision', 'why': 'Why', 'agreed by': 'Agreed by', 'learned from': 'Learned from', 'source': 'Source',
  'about': 'About', 'ends when': 'Ends when', 'replaces': 'Replaces', 'blocked': 'Blocked', 'said again': 'Said again',
};

function parse(text) {
  const lines = String(text || '').split('\n');
  const header = [];
  const entries = [];
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { cur = { title: h[1], fields: {}, extra: [] }; entries.push(cur); continue; }
    if (!cur) { header.push(line); continue; }
    const f = line.match(/^\s*[-*]\s+([A-Za-z][A-Za-z ]{1,24}?):\s*(.*)$/);
    if (f) { cur.fields[f[1].toLowerCase().trim()] = f[2].trim(); continue; }
    if (line.trim()) cur.extra.push(line);
  }
  return { header: header.join('\n').trim() ? header.join('\n').replace(/\s+$/, '') + '\n' : '', entries };
}

function serialize(doc, defaultHeader) {
  const out = [(doc.header || defaultHeader).replace(/\s+$/, ''), ''];
  for (const e of doc.entries) {
    out.push(`## ${e.title}`);
    const keys = [...ORDER.filter((k) => e.fields[k]), ...Object.keys(e.fields).filter((k) => !ORDER.includes(k) && e.fields[k])];
    for (const k of keys) out.push(`- ${LABEL[k] || k[0].toUpperCase() + k.slice(1)}: ${e.fields[k]}`);
    for (const x of e.extra || []) out.push(x);
    out.push('');
  }
  return out.join('\n').replace(/\n+$/, '\n');
}

function load(root, which = FILE) {
  const file = path.join(root, which);
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* none yet */ }
  return parse(text);
}

function save(root, doc, which = FILE) {
  const file = path.join(root, which);
  fs.writeFileSync(file, serialize(doc, which === FILE ? HEADER : HISTORY_HEADER));
}

function exists(root) { return fs.existsSync(path.join(root, FILE)); }

// Move an entry to the history file with a line saying when and why it stopped.
function retire(root, doc, entry, reason, date) {
  doc.entries = doc.entries.filter((e) => e !== entry);
  const hist = load(root, HISTORY);
  const moved = { title: entry.title, fields: { ...entry.fields, ended: `${date}, ${reason}` }, extra: entry.extra || [] };
  hist.entries.unshift(moved);
  save(root, hist, HISTORY);
}

// Commands listed on a "Blocked:" line, written as `cmd`, `cmd2` (backticks optional).
function blockedCommands(entry) {
  const v = entry.fields.blocked || '';
  const ticked = [...v.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
  if (ticked.length) return ticked;
  return v.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

// The comma-separated phrases of "About:".
function aboutPhrases(entry) {
  return String(entry.fields.about || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

function entryText(e) { return [e.title, e.fields.decision, e.fields.why, e.fields.about].filter(Boolean).join(' '); }
function decisionText(e) { return [e.title, e.fields.decision].filter(Boolean).join(' '); }

// Find decisions by words from the heading. Returns best matches, best first.
function find(doc, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const exact = doc.entries.filter((e) => e.title.toLowerCase() === q);
  if (exact.length) return exact;
  const sub = doc.entries.filter((e) => e.title.toLowerCase().includes(q));
  if (sub.length) return sub;
  const inText = doc.entries.filter((e) => (e.fields.decision || '').toLowerCase().includes(q));
  if (inText.length) return inText;
  const scored = doc.entries.map((e) => ({ e, s: similarity(q, decisionText(e)) })).filter((x) => x.s >= 0.4).sort((a, b) => b.s - a.s);
  if (scored.length > 1 && scored[0].s - scored[1].s >= 0.15) return [scored[0].e];
  return scored.map((x) => x.e);
}

// Split a file path into words: src/checkoutPage/order-summary.tsx -> src checkout page order summary tsx
function pathWords(rel) {
  return tokens(String(rel).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[\/._-]+/g, ' '));
}

// A phrase matches when all its meaningful words appear.
function phraseIn(phrase, wordSet) {
  const t = [...tokens(phrase)];
  return t.length > 0 && t.every((w) => wordSet.has(w));
}

module.exports = {
  FILE, HISTORY, HEADER, parse, serialize, load, save, exists, retire, blockedCommands, aboutPhrases,
  entryText, decisionText, find, pathWords, phraseIn,
};
