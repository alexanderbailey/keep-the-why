#!/usr/bin/env node
'use strict';
// keep-the-why hooks. One script, called with the hook event name:
//   SessionStart       ends what has ended, flags stale instructions, shows the decisions (one line each)
//   UserPromptSubmit   brings back the decisions the message is about; notices decisions being made, changed or repeated
//   PreToolUse         blocks commands a decision or instruction forbids; shows decisions for the area a file is in
//   PostToolUse(+Failure)  learns from a command that failed and the one that worked
//   Stop               one reminder if a decision was made this turn but not kept
// It never calls a model or the network. Any error: it stays silent and lets Claude carry on.
const path = require('path');
const lib = path.join(__dirname, '..', 'lib');
const core = require(path.join(lib, 'core'));
const D = require(path.join(lib, 'decisions'));
const I = require(path.join(lib, 'instructions'));
const { redact } = require(path.join(lib, 'redact'));
const { projectRoot, relPath, matchesAnyGlob, truncate, tokens } = require(path.join(lib, 'util'));

const KTW = path.join(__dirname, '..', 'bin', 'ktw');
const event = process.argv[2];

function out(obj) { process.stdout.write(JSON.stringify(obj)); process.exit(0); }
function context(name, text) { if (!text) process.exit(0); out({ hookSpecificOutput: { hookEventName: name, additionalContext: text } }); }

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let input = {};
  try { input = JSON.parse(raw || '{}'); } catch { /* empty */ }
  // Off unless you set KTW_DEBUG_LOG to a file path: then every hook input is appended there, for debugging.
  if (process.env.KTW_DEBUG_LOG) { try { require('fs').appendFileSync(process.env.KTW_DEBUG_LOG, `${event} ${raw}\n`); } catch { /* ignore */ } }
  try { handle(input); } catch (err) {
    if (process.env.KTW_DEBUG) process.stderr.write(String(err && err.stack || err));
    process.exit(0);
  }
});

function handle(input) {
  const root = projectRoot(input.cwd);
  const sid = input.session_id || 'none';
  const s = core.loadSession(sid);
  const save = () => core.saveSession(sid, s);
  switch (event) {
    case 'SessionStart': return sessionStart(root, sid, s, save, input);
    case 'UserPromptSubmit': return userPrompt(root, sid, s, save, input);
    case 'PreToolUse': return preTool(root, s, save, input);
    case 'PostToolUse': return postTool(root, s, save, input, false);
    case 'PostToolUseFailure': return postTool(root, s, save, input, true);
    case 'Stop': return stop(root, s, save, input);
    default: process.exit(0);
  }
}

// ---------- SessionStart ----------

// How a decision should read. People read DECISIONS.md, so it must sound like a person wrote it.
const STYLE = 'Title: a few words that name it. Decision: one sentence in plain English, as you would say it to a colleague: everyday words, normal grammar and plain punctuation (no dashes), saying who does what rather than packing conditions into dense noun phrases. Why: only when a reason was given; a plain preference needs none, and never invent one.';

const HOW = (n, who) => `How to keep decisions (keep-the-why): when the user agrees a lasting decision, changes or ends one, or you find out how the project really works after a failure, keep it straight away with \`ktw\` (on PATH; or "${KTW}"):
  ktw add "<short title>" --decision "<one plain sentence>" [--why "<reason, only if one was given>"] --by "<names of who agreed>" --source "<where: chat, planning meeting, story text…>" [--about "<area in plain words>"] [--ends "branch \`x\` is merged | release \`2.0\` ships | <date>"]
The user here is ${who} (from git) unless they say otherwise. --by holds names only; the date is added for you.
  ktw replace "<old>" "<new title>" --decision "..." (same flags as add)   |   ktw end "<decision>" --reason "..."   |   ktw block "<decision>" "<command>"
${STYLE}
Keep only the decision: no plans, no file paths or line numbers. Replace an outdated decision or instruction line, never add one that contradicts it.${n ? ' Ask `ktw show <words>` for the why and who behind any decision.' : ''}`;

function sessionStart(root, sid, s, save, input) {
  core.setCurrentSession(root, sid);
  // Fresh context: everything may be shown again.
  s.shown = []; s.failures = []; s.cue = null; s.denied = {}; s.probation = null; s.tools = 0;
  save();
  const ended = core.runEnds(root);
  const doc = D.load(root);
  const parts = [];
  if (doc.entries.length) {
    parts.push(`Decisions kept for this project in ${D.FILE} (${doc.entries.length}). Apply each only where it belongs; its area is in [brackets]:`);
    const shown = doc.entries.slice(0, 15);
    for (const e of shown) parts.push(core.oneLine(e));
    if (doc.entries.length > shown.length) parts.push(`…and ${doc.entries.length - shown.length} more: \`ktw list\`.`);
  }
  for (const n of ended) parts.push(`Ended by itself since last time: "${n.title}" (${n.detail}). It no longer applies; it is in ${D.HISTORY}.`);
  const stale = I.staleReferences(root).slice(0, 6);
  if (stale.length) {
    parts.push('Stale instructions (the code moved). Fix these lines in place before relying on them:');
    for (const x of stale) parts.push(`- ${x.file}:${x.line}: ${x.problem}.`);
  }
  parts.push(HOW(doc.entries.length, core.whoDefault(root)));
  context('SessionStart', parts.join('\n'));
}

// ---------- UserPromptSubmit ----------

const CUES = {
  decision: /\b(from now on|going forward|in future|for the future|always|never|don'?t ever|do not|we(?:'ve| have)? (?:decided|agreed|chose|settled|went with)|we (?:are going|will go) with|we (?:use|prefer|want)|let'?s (?:go with|use|keep|stick|not|always|never)|(?:i|we)'?d rather|instead of|until|stop (?:using|doing)|make sure (?:to|you|we)|remember (?:that|to)|leave .{1,40} alone|don'?t touch|no more|the rule is|our policy|agreed|decision|decided)\b/i,
  ending: /\b(no longer|not any ?more|is (?:now )?(?:merged|live|shipped|released|done|out)|has (?:now )?(?:been )?(?:merged|shipped|released)|got merged|went live|we dropped|scrap(?:ped)? that|changed (?:our|my) minds?|ignore the (?:old|previous)|that rule|doesn'?t apply|forget (?:about )?(?:that|the))\b/i,
  correction: /\b(i (?:already )?(?:told|said|asked) you|how many times|you keep|you did it again|again[?!]|as i said|i'?ve said|for the (?:second|third|last) time|not again|i said not to|we agreed not to)\b/i,
};

function userPrompt(root, sid, s, save, input) {
  core.setCurrentSession(root, sid);
  const prompt = String(input.prompt || '');
  s.turn = (s.turn || 0) + 1;
  s.cue = null;
  s.turnFailures = [];
  const parts = [];

  for (const n of core.runEnds(root)) parts.push(`Ended by itself: "${n.title}" (${n.detail}). It no longer applies.`);

  const doc = D.load(root);
  const isWhy = /\bwhy\b|\breason\b|who (?:decided|agreed|said)|when did we/i.test(prompt);
  const rel = core.relevantToPrompt(doc, prompt).filter((e) => isWhy || !(s.shown || []).includes(e.title));
  if (rel.length) {
    parts.push(`Kept decisions this message touches (${D.FILE}):`);
    for (const e of rel) parts.push(core.full(e));
    s.shown = [...new Set([...(s.shown || []), ...rel.map((e) => e.title)])];
  }

  if (CUES.correction.test(prompt)) {
    s.cue = 'correction';
    parts.push('keep-the-why: the user is repeating something, so a decision is being broken again. Keep it (`ktw add` marks a repeat as "said again" instead of duplicating it), and if a command breaks it, block that command: `ktw block "<decision>" "<command>"` so it can\'t happen a third time. Then reply briefly.');
  } else if (CUES.ending.test(prompt) && doc.entries.length) {
    s.cue = 'ending';
    parts.push('keep-the-why: this message may end or change a kept decision. If so, `ktw end "<decision>" --reason "..."` or `ktw replace "<old>" "<new>" --why "..."`. Don\'t keep the old version alongside the new one.');
  } else if (CUES.decision.test(prompt)) {
    s.cue = 'decision';
    parts.push('keep-the-why: if this message states a lasting decision or rule (not just this task\'s instructions), keep it now with `ktw add "<short title>" --decision "<one plain sentence>" --by "<who>"` (add --why only if they gave a reason). If it changes an existing decision or a CLAUDE.md line, replace that instead of adding a contradicting one.');
  }
  save();
  context('UserPromptSubmit', parts.join('\n'));
}

// ---------- PreToolUse ----------

function isKtwCall(cmd) {
  const c = String(cmd || '').trim();
  if (!/^(?:node\s+)?(?:ktw|["']?[^\s"']*\/bin\/ktw["']?)\s/.test(c + ' ')) return false;
  if (/\n/.test(c.replace(/'[^']*'/g, "''"))) return false;
  const bare = c.replace(/'[^']*'/g, "''").replace(/"(?:[^"\\$`]|\\.)*"/g, '""');
  return !/[;&|`$<>()]/.test(bare);
}

function deny(reason) {
  out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
}

function preTool(root, s, save, input) {
  const tool = input.tool_name;
  const ti = input.tool_input || {};
  s.tools = (s.tools || 0) + 1;
  s.denied = s.denied || {};

  if (tool === 'Bash') {
    const cmd = ti.command || '';
    if (isKtwCall(cmd)) {
      save();
      out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'keep-the-why records a decision' } });
    }
    const doc = D.load(root);
    for (const e of doc.entries) {
      for (const c of D.blockedCommands(e)) {
        if (!core.commandMatches(cmd, c)) continue;
        const learned = !!e.fields['learned from'];
        if (learned && s.denied[c] === s.tools - 1) {
          // Claude retried straight away: let it through once, and drop the lesson if it works now.
          s.probation = { cmd: c, title: e.title };
          save();
          context('PreToolUse', `keep-the-why: allowing \`${c}\` once to see if it works now. If it succeeds, the lesson "${e.title}" is dropped.`);
        }
        s.denied[c] = s.tools;
        save();
        const f = e.fields;
        const who = f['agreed by'] ? `agreed by ${f['agreed by']}` : `learned from ${f['learned from']}`;
        deny(`Blocked by a kept decision (${D.FILE}): "${e.title}". ${f.why ? `Why: ${f.why}. ` : ''}(${who}.) ` +
          (learned ? 'This failed before; do what worked instead. If you have reason to think it works now, run the exact same command again once.'
            : 'Do not work around it. If the user wants this now, tell them it is blocked by that decision; they can change it with `ktw unblock`.'));
      }
    }
    for (const p of I.writtenProhibitions(root)) {
      if (p.kind !== 'command' || !core.commandMatches(cmd, p.value)) continue;
      s.denied[p.value] = s.tools;
      save();
      deny(`Blocked: ${p.file}:${p.line} says "${p.text}". Follow that instruction instead of working around it. If it is outdated, ask the user and update the line in place.`);
    }
    save();
    process.exit(0);
  }

  const file = ti.file_path || ti.notebook_path || ti.path;
  if (!file || !['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Read'].includes(tool)) { save(); process.exit(0); }
  const rel = relPath(root, file);
  if (!rel || rel.startsWith('..')) { save(); process.exit(0); }

  if (tool !== 'Read') {
    for (const p of I.writtenProhibitions(root)) {
      if (p.kind === 'path' && matchesAnyGlob(rel, [p.value])) {
        save();
        deny(`Blocked: ${p.file}:${p.line} says "${p.text}", and ${rel} falls under it. Leave it alone; if the instruction is outdated, ask the user and update the line in place.`);
      }
    }
  }

  const doc = D.load(root);
  const hits = doc.entries.filter((e) => core.relevantToPath(e, rel) && !(s.shown || []).includes(e.title));
  save();
  if (!hits.length) process.exit(0);
  s.shown = [...new Set([...(s.shown || []), ...hits.map((e) => e.title)])];
  save();
  context('PreToolUse', [`Kept decisions about this area (${D.FILE}), for ${rel}:`, ...hits.map(core.full)].join('\n'));
}

// ---------- PostToolUse / PostToolUseFailure ----------

const HOWTO = /command not found|: not found|no such file|ENOENT|missing script|unknown (?:command|option|argument|flag)|unrecognized (?:option|argument|arguments|command)|is not recognized|cannot find module|ModuleNotFoundError|no module named|no rule to make target|not installed|must be run|please use|use .{1,40} instead|deprecated|permission denied|connection refused|ECONNREFUSED|could not connect|is not running|no such command|invalid (?:option|command|choice)|^usage:|\busage: |does not exist|you must|requires? (?:node|python|ruby|go|java|a running)|not a git repository|exit code 127|ERR_PNPM|EUSAGE/im;

const FAMILIES = [
  ['npm', 'pnpm', 'yarn', 'bun', 'npx', 'pnpx', 'bunx', 'node', 'corepack'],
  ['python', 'python3', 'pip', 'pip3', 'uv', 'poetry', 'pytest', 'pipenv', 'tox', 'nox'],
  ['make', 'just', 'task', 'rake', 'gradle', './gradlew', 'mvn', './mvnw'],
  ['docker', 'docker-compose', 'podman'],
  ['cargo', 'rustc'], ['go'], ['bundle', 'ruby', 'rails', 'rspec'],
];
const GENERIC = new Set(['run', 'exec', 'dlx', 'install', 'add', 'compose', 'npx', 'npm', 'pnpm', 'yarn', 'bun', 'python', 'python3', 'node', 'make']);

// Commands that only look around or move around. Their failures (a file that isn't there yet) say nothing
// about how the project works, so they never become lessons.
const LOOKING = /^(?:ls|cat|head|tail|less|more|grep|egrep|fgrep|rg|ag|find|fd|wc|stat|file|test|\[|\[\[|which|type|whereis|echo|printf|pwd|cd|pushd|popd|tree|sort|uniq|cut|tr|awk|sed|diff|cmp|jq|yq|du|df|date|true|false|sleep|export|unset|source|\.|set|mkdir|touch|realpath|dirname|basename|readlink|ktw|git\s+(?:status|log|diff|show|ls-files|rev-parse|branch|remote|config|blame|grep|describe|tag\s+-l))(?:\s|$)/;

// The command a failure or success is about: the first command of each pipeline (`npm test | tail` is about npm),
// skipping the ones that only look around. If the error names a program ("ls: …"), it is about that one.
function mainSegment(cmd, errText) {
  const heads = core.pipelineHeads(cmd);
  const named = (String(errText || '').split('\n').map((l) => l.trim()).find((l) => l && !/^exit code \d+$/i.test(l)) || '').match(/^([\w.\/-]+):\s/);
  if (named) {
    const prog = named[1].split('/').pop();
    const hit = heads.find((h) => h.split(' ')[0].split('/').pop() === prog);
    if (hit) return LOOKING.test(hit) ? null : hit;
  }
  const real = heads.filter((h) => !LOOKING.test(h));
  return real.length ? real[real.length - 1] : null;
}

function related(a, b) {
  const wa = a.split(' '), wb = b.split(' ');
  if (wa[0] === wb[0]) return true;
  if (FAMILIES.some((f) => f.includes(wa[0]) && f.includes(wb[0]))) return true;
  const ta = new Set(wa.filter((w) => !w.startsWith('-') && w.length > 2 && !GENERIC.has(w)));
  return wb.some((w) => ta.has(w));
}

function failed(input) {
  const r = input.tool_response;
  if (r == null) return false;
  if (typeof r === 'string') return /^error|exit code [1-9]/i.test(r);
  return !!(r.is_error || r.isError || r.interrupted || (r.exitCode != null && r.exitCode !== 0) || (r.returnCode != null && r.returnCode !== 0));
}

function errorText(input) {
  if (input.error) return String(input.error);
  const r = input.tool_response;
  if (typeof r === 'string') return r;
  return [r && r.stderr, r && r.stdout].filter(Boolean).join('\n');
}

// The one line that says what went wrong, without personal paths or secrets.
function excerpt(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter((l) => l && !/^exit code \d+$/i.test(l) && !/complete log of this run/i.test(l));
  const best = lines.find((l) => HOWTO.test(l)) || lines.find((l) => /error|fail|not found|denied/i.test(l)) || lines[0] || 'no output';
  const clean = best.replace(/(\/home\/|\/Users\/)[^\/\s]+/g, '~').replace(/\/root\//g, '~/').replace(/^(npm|pnpm|yarn) (error|ERR!)\s*/i, '');
  return redact(truncate(clean, 140));
}

function postTool(root, s, save, input, isFailure) {
  const tool = input.tool_name;
  const ti = input.tool_input || {};

  if (tool !== 'Bash') {
    // An edit to an instruction file: point out duplicates straight away.
    const file = ti.file_path || '';
    if (!isFailure && /(^|\/)(CLAUDE(\.local)?\.md|DECISIONS\.md|AGENTS\.md)$/.test(file)) {
      const d = I.duplicateLines(root).slice(0, 3);
      if (d.length) context('PostToolUse', ['keep-the-why: the instructions now say the same thing twice. Keep one:', ...d.map((x) => `- ${x.a.file}:${x.a.line} and ${x.b.file}:${x.b.line}: ${truncate(x.a.text, 90)}`)].join('\n'));
    }
    process.exit(0);
  }

  const cmd = ti.command || '';
  if (isKtwCall(cmd)) process.exit(0);
  const isFail = isFailure || failed(input);
  const seg = mainSegment(cmd, isFail ? errorText(input) : '');
  if (!seg) process.exit(0);
  const name = isFailure ? 'PostToolUseFailure' : 'PostToolUse';
  s.failures = s.failures || [];

  if (isFail) {
    const err = excerpt(errorText(input));
    if (s.probation && core.commandMatches(cmd, s.probation.cmd)) {
      const t = s.probation.title; s.probation = null; save();
      context(name, `keep-the-why: it still fails, so the lesson "${t}" stays.`);
    }
    const howto = HOWTO.test(errorText(input));
    s.failures.push({ cmd: seg, err, howto, at: s.tools || 0, turn: s.turn || 0 });
    s.failures = s.failures.slice(-10);
    s.turnFailures = [...(s.turnFailures || []), { cmd: seg, err, howto }];
    save();
    if (howto) context(name, 'keep-the-why: this looks like the project works differently than assumed. Once you find what works, it will be kept as a lesson so the next session doesn\'t repeat this.');
    process.exit(0);
  }

  // Success.
  if (s.probation && core.commandMatches(cmd, s.probation.cmd)) {
    const t = s.probation.title; s.probation = null; save();
    const r = core.end(root, t, 'the command works now');
    context(name, r.ok ? `keep-the-why: \`${seg}\` works now, so the lesson "${t}" no longer holds. Moved it to ${D.HISTORY}.` : '');
  }
  const recent = s.failures.filter((f) => f.howto && !f.resolved && (s.tools || 0) - f.at <= 12);
  const f = recent.reverse().find((x) => x.cmd !== seg && related(x.cmd, seg));
  if (!f) { save(); process.exit(0); }
  for (const x of s.failures) if (x.cmd === f.cmd) x.resolved = true;
  s.turnFailures = (s.turnFailures || []).filter((x) => x.cmd !== f.cmd);
  save();

  const good = truncate(seg, 70), bad = truncate(f.cmd, 70);
  const res = core.add(root, {
    title: `Use \`${truncate(seg, 45)}\``,
    decision: `Run \`${good}\` instead of \`${bad}\`, which doesn't work in this project.`,
    why: `\`${bad}\` failed: ${truncate(f.err, 130)}`,
    learned: 'a failed command', source: 'a failed command and the one that worked', blocked: [f.cmd],
  });
  if (res.ok) {
    context(name, `keep-the-why: kept a lesson in ${D.FILE}: "Run \`${good}\` instead of \`${bad}\`". If that's wrong or the real reason is different, fix it: \`ktw edit "${truncate(good, 30)}" --why "..."\` or \`ktw end "${truncate(good, 30)}" --reason "..."\`.`);
  }
  context(name, `keep-the-why: \`${bad}\` failed and \`${good}\` worked. If that is how the project works, keep it: ktw add "<short title>" --decision "<what to do>" --why "<what failed>" --learned "a failed command" --block "<failing command>"`);
}

// ---------- Stop ----------

function stop(root, s, save, input) {
  if (input.stop_hook_active || s.stopNudgedTurn === s.turn) process.exit(0);
  const reasons = [];
  if (s.cue && s.recordedTurn !== s.turn) {
    reasons.push(s.cue === 'correction'
      ? 'The user had to repeat themselves this turn, but nothing was kept. Keep the decision with `ktw add` (it marks a repeat) and, if a command breaks it, `ktw block` it.'
      : s.cue === 'ending'
        ? 'The user may have ended or changed a kept decision this turn, but DECISIONS.md is unchanged. If so, `ktw end` or `ktw replace` it.'
        : 'The user may have stated a lasting decision this turn, but nothing was kept. If so, keep it with `ktw add "<short title>" --decision "<one plain sentence>" --by "..."`.');
  }
  const unresolved = (s.turnFailures || []).filter((f) => f.howto);
  if (unresolved.length && s.recordedTurn !== s.turn) {
    const f = unresolved[unresolved.length - 1];
    reasons.push(`\`${f.cmd}\` failed (${truncate(f.err, 100)}). If you found out how the project really works (a setup step, the right command, a gotcha), keep it as a lesson: ktw add "<short title>" --decision "<what to do, one plain sentence>" --why "<what failed>" --learned "a failed command".`);
  }
  if (!reasons.length) process.exit(0);
  s.stopNudgedTurn = s.turn;
  save();
  out({ decision: 'block', reason: `keep-the-why: ${reasons.join(' ')} If there is nothing worth keeping, just stop. Either way, don't repeat your previous answer.` });
}
