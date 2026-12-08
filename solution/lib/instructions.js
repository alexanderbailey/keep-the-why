'use strict';
// Looks at the project's own instruction files (CLAUDE.md and friends) and DECISIONS.md:
//  - stale references: commands and paths an instruction mentions that the code no longer has
//  - written prohibitions ("never run `x`", "don't edit `dist/`") that hooks can enforce
//  - lines that duplicate or may contradict a new decision
const fs = require('fs');
const path = require('path');
const { git, similarity, levenshtein, tokens, truncate } = require('./util');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'vendor', '.venv', 'venv', 'target', '.next', 'coverage']);

function instructionFiles(root) {
  const found = [];
  const add = (rel) => { if (fs.existsSync(path.join(root, rel)) && !found.includes(rel)) found.push(rel); };
  ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md', 'AGENTS.md'].forEach(add);
  try {
    for (const f of fs.readdirSync(path.join(root, '.claude/rules'))) if (f.endsWith('.md')) add(`.claude/rules/${f}`);
  } catch { /* none */ }
  const walk = (dir, depth) => {
    if (depth > 3) return;
    let items = [];
    try { items = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return; }
    for (const it of items) {
      if (!it.isDirectory() || SKIP_DIRS.has(it.name) || it.name.startsWith('.')) continue;
      const sub = dir ? `${dir}/${it.name}` : it.name;
      add(`${sub}/CLAUDE.md`);
      walk(sub, depth + 1);
    }
  };
  walk('', 1);
  return found;
}

function readLines(root, rel) {
  try { return fs.readFileSync(path.join(root, rel), 'utf8').split('\n'); } catch { return []; }
}

// ---------- stale references ----------

const PM_BUILTIN = new Set(['install', 'i', 'ci', 'add', 'remove', 'rm', 'uninstall', 'update', 'up', 'upgrade', 'init', 'create',
  'exec', 'dlx', 'x', 'npx', 'publish', 'pack', 'link', 'unlink', 'outdated', 'audit', 'why', 'list', 'ls', 'info', 'view',
  'config', 'cache', 'version', 'login', 'logout', 'whoami', 'help', 'prune', 'dedupe', 'rebuild', 'store', 'workspace',
  'workspaces', 'import', 'patch', 'env', 'set', 'get', 'start', 'test', 't', 'restart', 'stop', '-r', '--filter', '-w']);

function looksLikePath(s) {
  if (!s || /\s/.test(s) || /^[a-z]+:\/\//i.test(s) || s.startsWith('-') || s.startsWith('@') || s.startsWith('$')) return false;
  if (/[*?{}<>|]/.test(s)) return false;
  if (s.startsWith('/') || s.startsWith('~')) return false; // outside the project
  return /\//.test(s) || /^[\w.-]+\.(js|jsx|ts|tsx|mjs|cjs|json|md|py|rb|go|rs|java|kt|cs|php|sh|yml|yaml|toml|sql|css|scss|html|vue|svelte|lock|cfg|ini|txt)$/i.test(s);
}

let renameCache = null;
function renames(root) {
  if (renameCache && renameCache.root === root) return renameCache.map;
  const map = new Map();
  const out = git(['log', '-M', '--diff-filter=R', '--name-status', '--format=', '-n', '2000'], root) || '';
  for (const line of out.split('\n')) {
    const p = line.split('\t');
    if (p.length === 3 && /^R/.test(p[0]) && !map.has(p[1])) map.set(p[1], p[2]);
  }
  renameCache = { root, map };
  return map;
}

function renamedTo(root, ref) {
  const clean = ref.replace(/^\.\//, '').replace(/\/+$/, '');
  const map = renames(root);
  if (map.has(clean)) return map.get(clean);
  // A folder that moved: every file under it was renamed to a new common prefix.
  const moved = [...map.entries()].filter(([from]) => from.startsWith(clean + '/'));
  if (moved.length) {
    const [from, to] = moved[0];
    const rest = from.slice(clean.length);
    if (to.endsWith(rest)) return to.slice(0, to.length - rest.length);
  }
  return null;
}

function scripts(root) {
  try { return Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts || {}); } catch { return null; }
}

function makeTargets(root) {
  for (const f of ['Makefile', 'makefile', 'GNUmakefile']) {
    try {
      const txt = fs.readFileSync(path.join(root, f), 'utf8');
      return [...txt.matchAll(/^([A-Za-z0-9_.\/-]+)\s*:(?!=)/gm)].map((m) => m[1]);
    } catch { /* try next */ }
  }
  return null;
}

function closest(name, options) {
  let best = null, bestD = Infinity;
  for (const o of options) {
    const d = o.includes(name) || name.includes(o) ? 1 : levenshtein(name, o);
    if (d < bestD) { best = o; bestD = d; }
  }
  return bestD <= Math.max(2, Math.floor(name.length / 3)) ? best : null;
}

// Commands written in an instruction that point at a script or target the project no longer has.
function checkCommand(root, cmd) {
  const c = cmd.trim().replace(/^\$\s+/, '');
  let m = c.match(/^(npm|pnpm|yarn|bun)\s+(run\s+)?([\w:.-]+)/);
  if (m) {
    const [, pm, run, name] = m;
    if (!run && (pm === 'npm' || PM_BUILTIN.has(name))) return null;
    const list = scripts(root);
    if (!list || list.includes(name)) return null;
    const near = closest(name, list);
    return `package.json has no \`${name}\` script${near ? ` (closest: \`${near}\`)` : ''}`;
  }
  m = c.match(/^make\s+([\w.\/-]+)/);
  if (m) {
    const t = makeTargets(root);
    if (!t || t.includes(m[1])) return null;
    const near = closest(m[1], t);
    return `the Makefile has no \`${m[1]}\` target${near ? ` (closest: \`${near}\`)` : ''}`;
  }
  return null;
}

function checkPath(root, ref) {
  const clean = ref.replace(/^\.\//, '').replace(/:\d+$/, '');
  if (fs.existsSync(path.join(root, clean))) return null;
  const to = renamedTo(root, clean);
  if (to) return `\`${clean}\` was moved to \`${to}\``;
  const seen = git(['log', '-1', '--format=%h', '--', clean], root);
  if (seen) return `\`${clean}\` no longer exists (removed in history)`;
  // Never in history, but a file of the same name lives elsewhere: the instruction has the wrong place.
  const base = clean.split('/').pop();
  if (/\.[A-Za-z0-9]{1,5}$/.test(base)) {
    const same = trackedFiles(root).filter((f) => f.split('/').pop() === base && f !== clean);
    if (same.length && same.length <= 3) return `\`${clean}\` doesn't exist; there is ${same.map((f) => `\`${f}\``).join(', ')}`;
  }
  return null; // never existed: probably an example or a built file
}

let filesCache = null;
function trackedFiles(root) {
  if (filesCache && filesCache.root === root) return filesCache.files;
  const files = (git(['ls-files'], root) || '').split('\n').filter(Boolean);
  filesCache = { root, files };
  return files;
}

// Every stale reference across the instruction files and DECISIONS.md.
function staleReferences(root) {
  const out = [];
  const files = [...instructionFiles(root), ...(fs.existsSync(path.join(root, 'DECISIONS.md')) ? ['DECISIONS.md'] : [])];
  for (const rel of files) {
    const lines = readLines(root, rel);
    let fence = false;
    lines.forEach((line, i) => {
      if (/^\s*```/.test(line)) { fence = !fence; return; }
      const refs = fence ? [line.trim()] : [...line.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim());
      for (const ref of refs) {
        if (!ref) continue;
        const problem = looksLikePath(ref) ? checkPath(root, ref) : checkCommand(root, ref);
        if (problem) out.push({ file: rel, line: i + 1, text: truncate(line, 120), ref, problem });
      }
    });
  }
  return out;
}

// ---------- written prohibitions ----------

const NEG = String.raw`(?:never|don['’]?t|do\s+not|must\s+not|mustn['’]t|should\s+not|shouldn['’]t|no\s+longer|stop)`;
const CMD_VERBS = String.raw`(?:run|use|call|execute|invoke|type|do)`;
const EDIT_VERBS = String.raw`(?:edit|modify|change|touch|write\s+to|commit\s+to|update|hand-edit|alter)`;

function prohibitionsInLine(line) {
  const cmds = [], paths = [];
  const l = line.replace(/\*\*/g, '');
  if (/don['’]?t\s+forget|never\s+forget|do\s+not\s+forget/i.test(l) && !new RegExp(`${NEG}\\s+${CMD_VERBS}`, 'i').test(l.replace(/(don['’]?t|never|do\s+not)\s+forget/ig, ''))) {
    return { cmds, paths };
  }
  const grab = (re, into, pathish) => {
    for (const m of l.matchAll(re)) {
      // Every backticked item right after the verb: "never run `a` or `b`".
      const tail = l.slice(m.index + m[0].length - 1);
      const items = tail.match(/^`[^`]+`(?:\s*(?:,|or|and|\/)\s*`[^`]+`)*/);
      if (!items) continue;
      for (const it of items[0].matchAll(/`([^`]+)`/g)) {
        const v = it[1].trim();
        if (pathish ? looksLikePath(v) || /\/$/.test(v) : !looksLikePath(v)) into.push(v);
      }
    }
  };
  grab(new RegExp(`${NEG}\\s+(?:ever\\s+)?${CMD_VERBS}\\s+\``, 'gi'), cmds, false);
  grab(new RegExp(`\\bavoid\\s+(?:running\\s+|using\\s+)?\``, 'gi'), cmds, false);
  grab(new RegExp(`\\binstead\\s+of\\s+(?:running\\s+|using\\s+)?\``, 'gi'), cmds, false);
  grab(new RegExp(`${NEG}\\s+(?:ever\\s+)?${EDIT_VERBS}\\s+(?:anything\\s+in\\s+|files\\s+in\\s+|files\\s+under\\s+|the\\s+)?\``, 'gi'), paths, true);
  // "use `pnpm`, not `npm`"
  for (const m of l.matchAll(/,?\s+not\s+`([^`]+)`/gi)) if (!looksLikePath(m[1])) cmds.push(m[1].trim());
  return { cmds: [...new Set(cmds)], paths: [...new Set(paths)] };
}

function writtenProhibitions(root) {
  const out = [];
  for (const rel of instructionFiles(root)) {
    readLines(root, rel).forEach((line, i) => {
      const { cmds, paths } = prohibitionsInLine(line);
      for (const c of cmds) out.push({ kind: 'command', value: c, file: rel, line: i + 1, text: truncate(line, 160) });
      for (const p of paths) out.push({ kind: 'path', value: p, file: rel, line: i + 1, text: truncate(line, 160) });
    });
  }
  return out;
}

// ---------- duplicates and look-alikes ----------

function contentLines(root) {
  const out = [];
  for (const rel of instructionFiles(root)) {
    let fence = false;
    readLines(root, rel).forEach((line, i) => {
      if (/^\s*```/.test(line)) { fence = !fence; return; }
      if (fence || /^\s*#/.test(line) || /^\s*<!--/.test(line)) return;
      const t = line.replace(/^\s*([-*+]|\d+\.)\s+/, '').trim();
      if (tokens(t).size >= 2) out.push({ file: rel, line: i + 1, text: t });
    });
  }
  return out;
}

// Instruction lines that look like they are about the same thing as `text`.
// Names of things (Bootstrap, Postgres, Stripe): capitalised words that don't start a sentence.
function names(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/(?<![.!?:]\s|^|\n|[-*]\s)\b([A-Z][a-zA-Z0-9]{2,})\b/g)) out.add(m[1].toLowerCase());
  return out;
}

function similarLines(root, text, min = 0.34) {
  const T = tokens(text);
  const N = names(text);
  const ticks = [...String(text).matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  return contentLines(root)
    .map((l) => {
      const shared = ticks.some((t) => l.text.includes(t)) || [...names(` ${l.text}`)].some((n) => N.has(n)) || [...N].some((n) => l.text.toLowerCase().includes(n));
      return { ...l, score: Math.max(similarity(T, tokens(l.text)), shared ? 0.5 : 0) };
    })
    .filter((l) => l.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

function duplicateLines(root) {
  const lines = contentLines(root);
  const out = [];
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const s = similarity(lines[i].text, lines[j].text);
    if (s >= 0.85) out.push({ a: lines[i], b: lines[j], score: s });
  }
  return out;
}

module.exports = {
  instructionFiles, staleReferences, writtenProhibitions, prohibitionsInLine, similarLines, duplicateLines, looksLikePath, checkCommand,
};
