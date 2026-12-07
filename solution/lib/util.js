'use strict';
// Small helpers shared by the CLI (bin/ktw) and the hooks (hooks/handler.js).
// Plain Node, no dependencies, no network.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const crypto = require('crypto');

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return null; }
}

// The project root: the git top level of the folder Claude runs in, or that folder.
function projectRoot(cwd) {
  const start = process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd();
  return git(['rev-parse', '--show-toplevel'], start) || path.resolve(start);
}

const pad = (n) => String(n).padStart(2, '0');
function today(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function nowISO() { return new Date().toISOString().replace(/\.\d+Z$/, 'Z'); }

const STOP = new Set(('a an the and or but if then else of to in on at by for with from into onto as is are was were be been being ' +
  'it its this that these those there here we you i our your my me us they them he she his her do does did done not no ' +
  'dont don\'t never always should must can could would will shall may might please just only also any all some each every ' +
  'than so too very use using used run running when where what which who whom why how up out about over under again ' +
  'file files code thing things way make sure get got let lets let\'s now new old one ok okay yes yeah').split(/\s+/));

function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 3 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

// Meaningful words of a text, lowercased and lightly stemmed.
function tokens(text) {
  const out = new Set();
  for (const raw of String(text || '').toLowerCase().split(/[^a-z0-9_.\/-]+/)) {
    for (const part of raw.split(/[\/.]+/)) {
      const w = part.replace(/^[-_]+|[-_]+$/g, '');
      if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) continue;
      out.add(stem(w));
    }
  }
  return out;
}

// How alike two texts are, 0..1 (overlap over the smaller set, softened by Jaccard).
function similarity(a, b) {
  const A = a instanceof Set ? a : tokens(a);
  const B = b instanceof Set ? b : tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  const jacc = inter / (A.size + B.size - inter);
  const contain = inter / Math.min(A.size, B.size);
  return (jacc + contain) / 2;
}

// Glob to RegExp: ** any depth, * within a segment, ? one char. A pattern with no wildcard
// matches that file or anything under that folder.
function globToRegex(glob) {
  let g = String(glob).trim().replace(/^\.\//, '').replace(/^\/+/, '');
  if (!/[*?]/.test(g)) {
    g = g.replace(/\/+$/, '');
    return new RegExp(`^${escapeRe(g)}(/.*)?$`);
  }
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; }
      else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += escapeRe(c);
  }
  // "src/api/*" also matches deeper files: a folder rule applies inside it.
  return new RegExp(`^${re}(/.*)?$`);
}

function escapeRe(s) { return s.replace(/[.+^${}()|[\]\\*?]/g, '\\$&'); }

function matchesAnyGlob(rel, globs) {
  return (globs || []).some((g) => {
    try { return globToRegex(g).test(rel); } catch { return false; }
  });
}

function relPath(root, file) {
  if (!file) return '';
  const abs = path.isAbsolute(file) ? file : path.join(root, file);
  return path.relative(root, abs).split(path.sep).join('/');
}

function slug(text, max = 40) {
  return String(text).toLowerCase().replace(/`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '') || 'rule';
}

function shortHash(text) { return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 4); }

// Per-session scratch state lives outside the project: it is not memory, just bookkeeping.
function stateDir() {
  const dir = path.join(os.tmpdir(), 'keep-the-why');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function rootKey(root) { return crypto.createHash('sha1').update(root).digest('hex').slice(0, 12); }

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[m][n];
}

function truncate(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

function list(v) {
  if (v == null) return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.flatMap((x) => String(x).split(',')).map((s) => s.trim()).filter(Boolean);
}

module.exports = {
  readJSON, writeJSON, git, projectRoot, today, nowISO, tokens, similarity, globToRegex, matchesAnyGlob,
  relPath, slug, shortHash, stateDir, rootKey, levenshtein, truncate, list, escapeRe,
};
