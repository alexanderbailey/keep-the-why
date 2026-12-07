'use strict';
// The logic behind both the `ktw` command and the hooks.
const fs = require('fs');
const path = require('path');
const D = require('./decisions');
const ends = require('./ends');
const I = require('./instructions');
const { redact } = require('./redact');
const { git, today, nowISO, tokens, similarity, stateDir, rootKey, truncate, list } = require('./util');

const LIMITS = { title: 60, decision: 220, why: 220, about: 60, by: 80, source: 60 };

// ---------- session bookkeeping (in the temp folder, not the project) ----------

function sessionFile(sessionId) { return path.join(stateDir(), `session-${String(sessionId || 'none').replace(/[^\w-]/g, '')}.json`); }
function pointerFile(root) { return path.join(stateDir(), `current-${rootKey(root)}.json`); }

function loadSession(sessionId) {
  try { return JSON.parse(fs.readFileSync(sessionFile(sessionId), 'utf8')); } catch { return { shown: [], failures: [], turn: 0 }; }
}
function saveSession(sessionId, s) {
  try { fs.writeFileSync(sessionFile(sessionId), JSON.stringify(s)); } catch { /* best effort */ }
}
function setCurrentSession(root, sessionId) {
  try { fs.writeFileSync(pointerFile(root), JSON.stringify({ sessionId, at: Date.now() })); } catch { /* best effort */ }
}
function currentSessionId(root) {
  try {
    const p = JSON.parse(fs.readFileSync(pointerFile(root), 'utf8'));
    return Date.now() - p.at < 12 * 3600e3 ? p.sessionId : null;
  } catch { return null; }
}
// The CLI calls this so the Stop hook knows a decision was recorded this turn.
function markRecorded(root) {
  const id = currentSessionId(root);
  if (!id) return;
  const s = loadSession(id);
  s.recordedTurn = s.turn;
  saveSession(id, s);
}

// ---------- reading ----------

function active(root) { return D.load(root); }

function whoDefault(root) {
  const name = git(['config', 'user.name'], root);
  return name || process.env.USER || 'the user';
}

// Checks every "Ends when:" condition and moves met ones to history. Returns notices.
function runEnds(root) {
  if (!D.exists(root)) return [];
  const doc = D.load(root);
  const notices = [];
  for (const e of [...doc.entries]) {
    if (!e.fields['ends when']) continue;
    const r = ends.check(e.fields['ends when'], root);
    if (r.met) {
      D.retire(root, doc, e, `ended by itself: ${r.detail}`, today());
      notices.push({ title: e.fields.decision ? `${e.title}: ${e.fields.decision}` : e.title, detail: r.detail });
    }
  }
  if (notices.length) D.save(root, doc);
  return notices;
}

// ---------- matching ----------

// Split a shell command into simple commands, without env assignments and wrappers.
function commandSegments(command) {
  return String(command || '')
    .replace(/\\\n/g, ' ')
    .split(/&&|\|\||;|\||\n|\$\(|`/)
    .map((s) => s.trim().replace(/^\(+/, '').replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)\s+)+/, '')
      .replace(/^(?:sudo|time|nohup|exec|command|env)\s+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

// The first command of each pipeline, in order: `cd app && npm test | tail -5` -> ["cd app", "npm test"].
function pipelineHeads(command) {
  return String(command || '').replace(/\\\n/g, ' ').split(/&&|\|\||;|\n/)
    .map((part) => commandSegments(part.split('|')[0])[0])
    .filter(Boolean)
    .map((h) => h.replace(/\s+\d*(?:>>?|<)&?\s*\S+/g, '').trim()) // drop redirections like 2>&1, > out.txt
    .filter(Boolean);
}

function normalizeCmd(c) { return String(c).trim().replace(/^\$\s+/, '').replace(/\s+/g, ' '); }

// Does the shell command run `pattern`? Matches on whole words from the start of a simple command.
function commandMatches(command, pattern) {
  const p = normalizeCmd(pattern);
  if (!p) return false;
  return commandSegments(command).some((seg) => seg === p || seg.startsWith(p + ' '));
}

function relevantToPath(entry, rel) {
  const words = D.pathWords(rel);
  return D.aboutPhrases(entry).some((ph) => D.phraseIn(ph, words));
}

// Decisions that look relevant to what the user just asked.
function relevantToPrompt(doc, prompt) {
  const P = tokens(prompt);
  const out = [];
  for (const e of doc.entries) {
    const byAbout = D.aboutPhrases(e).some((ph) => D.phraseIn(ph, P));
    const T = tokens(D.entryText(e));
    let shared = 0;
    for (const w of P) if (T.has(w)) shared++;
    const sim = similarity(P, T);
    if (byAbout || (shared >= 2 && sim >= 0.3) || (shared >= 3)) out.push({ e, score: (byAbout ? 1 : 0) + sim + shared / 10 });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5).map((x) => x.e);
}

// ---------- formatting ----------

function oneLine(e) {
  const about = e.fields.about ? ` [${e.fields.about}]` : '';
  return `- ${e.title}${e.fields.decision ? `: ${e.fields.decision}` : ''}${about}`;
}

function full(e) {
  const f = e.fields;
  const who = f['agreed by'] ? `agreed by ${f['agreed by']}` : f['learned from'] ? `learned from ${f['learned from']}` : '';
  const bits = [f.why && `why: ${f.why}`, who, f.source && `source: ${f.source}`, f['ends when'] && `ends when ${f['ends when']}`,
    f.blocked && `blocked: ${f.blocked}`].filter(Boolean);
  return `- ${e.title}${f.decision ? `: ${f.decision}` : ''}${bits.length ? ` (${bits.join('; ')})` : ''}`;
}

// ---------- writing ----------

function checkText(name, value) {
  if (!value) return null;
  if (value.length > LIMITS[name]) return tooLong(name, value);
  if (name !== 'by' && name !== 'source') {
    // No file or line references: they go stale as soon as the code moves.
    for (const m of value.matchAll(/`([^`]+)`/g)) {
      if (I.looksLikePath(m[1])) return `"${m[1]}" is a file reference. Decisions name the area in plain words instead ("checkout page"), because file paths go stale.`;
    }
    if (/\b[\w-]+\/[\w./-]+\.[a-z]{1,5}\b/i.test(value.replace(/`[^`]*`/g, '')) || /\.[a-z]{1,5}:\d+\b/i.test(value) || /\bline\s+\d+\b/i.test(value)) {
      return `${name} holds a file or line reference. Name the area in plain words instead: file paths and line numbers go stale.`;
    }
  }
  return null;
}

function tooLong(name, value) {
  if (name === 'title') return `The title is ${value.length} characters; keep it under ${LIMITS.title}. It is just a label of a few words. Put the decision itself in --decision, as one sentence.`;
  return `${name} is ${value.length} characters; keep it under ${LIMITS[name]}: one plain sentence. Leave out details; they go stale.`;
}

function tick(cmds) { return cmds.map((c) => '`' + c.replace(/`/g, '') + '`').join(', '); }

const USAGE = 'ktw add "<short title>" --decision "<the decision, one plain sentence>" [--why "<reason, if one was given>"]';

// Add a decision, or update the one it repeats.
// opts: title, decision, why, by, learned, source, about, ends, replaces, blocked[], date
function add(root, opts) {
  const msgs = [];
  const rawTitle = String(opts.title || '').trim().replace(/^#+\s*/, '').replace(/\.$/, '');
  const rawDecision = String(opts.decision === true ? '' : opts.decision || '').trim();
  if (!rawTitle) return { ok: false, error: `Give a short title and the decision: ${USAGE}` };
  if (!rawDecision) {
    return { ok: false, error: `Give the decision itself as one plain sentence with --decision. The title is only a label. ${USAGE}` };
  }
  for (const [k, v] of [['title', rawTitle], ['decision', rawDecision], ['why', opts.why], ['about', list(opts.about).join(', ')]]) {
    if (v && v.length > LIMITS[k]) return { ok: false, error: tooLong(k, v) };
  }
  const title = redact(rawTitle);
  const fields = {
    decision: redact(/[.!?]$/.test(rawDecision) ? rawDecision : rawDecision + '.'),
    why: redact(opts.why || ''), about: redact(list(opts.about).join(', ')), source: redact(opts.source || 'chat'),
    'ends when': redact(opts.ends || ''), blocked: tick(list(opts.blocked).map(redact)),
  };
  if (opts.learned) fields['learned from'] = redact(opts.learned === true ? 'a failed command' : opts.learned) + `, ${today()}`;
  else fields['agreed by'] = `${redact(opts.by || whoDefault(root))}, ${opts.date || today()}`;
  for (const [k, v] of [['title', title], ['decision', fields.decision], ['why', fields.why], ['about', fields.about], ['by', opts.by], ['source', fields.source]]) {
    const err = checkText(k, v);
    if (err) return { ok: false, error: err };
  }

  const doc = D.load(root);
  let replaced = null;
  if (opts.replaces) {
    const hits = D.find(doc, opts.replaces);
    if (hits.length !== 1) {
      return { ok: false, error: hits.length ? `"${opts.replaces}" matches ${hits.length} decisions: ${hits.map((h) => `"${h.title}"`).join(', ')}. Use more of the heading.` : `No decision matches "${opts.replaces}". See \`ktw list\`.` };
    }
    replaced = hits[0];
  }

  // Said twice? Same decision again: update it instead of adding a duplicate.
  if (!replaced) {
    const mine = `${title} ${fields.decision}`;
    const same = doc.entries.map((e) => ({ e, s: similarity(mine, D.decisionText(e)) })).sort((a, b) => b.s - a.s)[0];
    if (same && same.s >= 0.72) {
      const e = same.e;
      for (const k of ['decision', 'why', 'about', 'ends when']) if (fields[k] && !e.fields[k]) e.fields[k] = fields[k];
      if (fields.blocked) e.fields.blocked = tick([...new Set([...D.blockedCommands(e), ...list(opts.blocked)])]);
      e.fields['said again'] = [e.fields['said again'], today()].filter(Boolean).join(', ');
      D.save(root, doc);
      markRecorded(root);
      const again = e.fields['said again'].split(',').length;
      msgs.unshift(`Already kept: "${e.title}". Marked as said again (${again === 1 ? 'once' : again + ' times'}) instead of adding a duplicate.`);
      if (!e.fields.blocked) msgs.push(`It had to be said again, so it is being broken. If a command breaks it, block that command: ktw block "${truncate(e.title, 40)}" "<command>"`);
      return { ok: true, entry: e, updated: true, msgs };
    }
  }

  const entry = { title, fields: {}, extra: [] };
  for (const k of ['decision', 'why', 'agreed by', 'learned from', 'source', 'about', 'ends when', 'blocked']) if (fields[k]) entry.fields[k] = fields[k];
  if (replaced) {
    for (const k of ['about', 'ends when']) if (!entry.fields[k] && replaced.fields[k]) entry.fields[k] = replaced.fields[k];
    entry.fields.replaces = `${replaced.title} (${(replaced.fields['agreed by'] || replaced.fields['learned from'] || '').match(/\d{4}-\d{2}-\d{2}/)?.[0] || 'earlier'})`;
    D.retire(root, doc, replaced, `replaced by "${title}"`, today());
    msgs.push(`Replaced "${replaced.title}" (moved to ${D.HISTORY}).`);
  }
  if (fields['ends when']) {
    const c = ends.parseCondition(fields['ends when']);
    msgs.push(c.type === 'manual'
      ? `"Ends when" can't be checked automatically. When it happens, run: ktw end "${truncate(title, 40)}" --reason "..."`
      : `It will end by itself when ${c.type === 'merged' ? `branch \`${c.branch}\` is merged` : c.type === 'release' ? `release ${c.version} ships` : `${c.date} comes`}.`);
  }
  doc.entries.unshift(entry);
  D.save(root, doc);
  markRecorded(root);
  msgs.unshift(`Kept in ${D.FILE}: "${title}".`);

  // Other decisions that might now contradict this one.
  if (!replaced) {
    const related = doc.entries.filter((e) => e !== entry).map((e) => ({ e, s: similarity(D.entryText(entry), D.entryText(e)) }))
      .filter((x) => x.s >= 0.34).sort((a, b) => b.s - a.s).slice(0, 3);
    for (const r of related) msgs.push(`Related decision: "${r.e.title}". If the new one replaces it, run: ktw end "${truncate(r.e.title, 40)}" --reason "replaced by: ${truncate(title, 50)}"`);
  }
  // Instruction lines that say the same or the opposite: fix them in place, don't let two versions live on.
  const lines = I.similarLines(root, `${title} ${fields.decision} ${fields.why}`);
  if (lines.length) {
    msgs.push('These instruction lines are about the same thing. If one is now outdated or says the same, edit or delete it in place so only one version remains:');
    for (const l of lines) msgs.push(`  ${l.file}:${l.line}: ${truncate(l.text, 110)}`);
  }
  return { ok: true, entry, msgs };
}

function end(root, query, reason) {
  const doc = D.load(root);
  const hits = D.find(doc, query);
  if (hits.length !== 1) return { ok: false, error: hits.length ? `"${query}" matches ${hits.length} decisions: ${hits.map((h) => `"${h.title}"`).join(', ')}` : `No decision matches "${query}".` };
  D.retire(root, doc, hits[0], redact(reason || 'ended'), today());
  D.save(root, doc);
  markRecorded(root);
  return { ok: true, msgs: [`Ended "${hits[0].title}" (moved to ${D.HISTORY}).`] };
}

function edit(root, query, opts) {
  const doc = D.load(root);
  const hits = D.find(doc, query);
  if (hits.length !== 1) return { ok: false, error: hits.length ? `"${query}" matches ${hits.length} decisions: ${hits.map((h) => `"${h.title}"`).join(', ')}` : `No decision matches "${query}".` };
  const e = hits[0];
  const map = { title: 'title', decision: 'decision', why: 'why', about: 'about', source: 'source', ends: 'ends when' };
  for (const [o, k] of Object.entries(map)) {
    if (opts[o] == null) continue;
    const v = redact(o === 'about' ? list(opts[o]).join(', ') : String(opts[o]));
    const err = checkText(o === 'ends' ? 'why' : o, v);
    if (err) return { ok: false, error: err };
    if (k === 'title') e.title = v; else if (v) e.fields[k] = v; else delete e.fields[k];
  }
  if (opts.by) e.fields['agreed by'] = `${redact(opts.by)}, ${(e.fields['agreed by'] || '').match(/\d{4}-\d{2}-\d{2}/)?.[0] || today()}`;
  if (opts.blocked) e.fields.blocked = tick([...new Set([...D.blockedCommands(e), ...list(opts.blocked)])]);
  if (opts.unblock) {
    const rm = list(opts.unblock).map(normalizeCmd);
    const left = D.blockedCommands(e).filter((c) => !rm.includes(normalizeCmd(c)));
    if (left.length) e.fields.blocked = tick(left); else delete e.fields.blocked;
  }
  D.save(root, doc);
  markRecorded(root);
  return { ok: true, msgs: [`Updated "${e.title}".`] };
}

module.exports = {
  LIMITS, USAGE, loadSession, saveSession, setCurrentSession, currentSessionId, markRecorded, active, runEnds, commandSegments,
  commandMatches, pipelineHeads, normalizeCmd, relevantToPath, relevantToPrompt, oneLine, full, add, end, edit, whoDefault, tick, nowISO,
};
