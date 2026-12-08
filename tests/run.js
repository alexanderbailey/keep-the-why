#!/usr/bin/env node
'use strict';
// End-to-end tests: build a throwaway git project, feed the hooks the JSON Claude Code would send,
// and check what they answer and what ends up in DECISIONS.md. Run: node tests/run.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SOL = path.join(__dirname, '..', 'solution');
const HANDLER = path.join(SOL, 'hooks', 'handler.js');
const KTW = path.join(SOL, 'bin', 'ktw');

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log(`  ok   ${name}`); } else { fail++; console.log(`  FAIL ${name}${detail ? `\n       ${String(detail).slice(0, 400)}` : ''}`); }
}

function sh(cwd, cmd, ...args) { return execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }

function project() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ktw-test-'));
  sh(dir, 'git', 'init', '-q', '-b', 'main');
  sh(dir, 'git', 'config', 'user.name', 'Alex');
  sh(dir, 'git', 'config', 'user.email', 'alex@example.invalid');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'shop', version: '1.4.0', scripts: { test: 'jest', 'lint:all': 'eslint .' } }));
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), [
    '# Shop', '', '- Run `npm run lint` before committing.', '- Never run `npm publish`; releases go through CI.',
    "- Don't edit `generated/` by hand: it is rebuilt from the schema.", '- Date helpers live in `src/utils/date.js`.',
    "- Don't forget to run `npm test` before you push.", '- The logo is at `images/logo.svg`.', '- Write results to `example/output.txt`.', '',
  ].join('\n'));
  fs.mkdirSync(path.join(dir, 'src/utils'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src/utils/date.js'), 'module.exports = {};\n');
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'assets/logo.svg'), '<svg/>\n');
  sh(dir, 'git', 'add', '-A'); sh(dir, 'git', 'commit', '-qm', 'init');
  sh(dir, 'git', 'mv', 'src/utils', 'src/lib'); sh(dir, 'git', 'commit', '-qm', 'move utils');
  return dir;
}

let sid = 0;
function hook(dir, event, payload = {}, session) {
  const input = { session_id: session, cwd: dir, hook_event_name: event, ...payload };
  const r = spawnSync('node', [HANDLER, event], { input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir, KTW_DEBUG: '1' } });
  if (r.stderr) console.log(`       stderr: ${r.stderr.slice(0, 300)}`);
  let json = null;
  try { json = r.stdout ? JSON.parse(r.stdout) : null; } catch { json = { raw: r.stdout }; }
  return json || {};
}
const ctx = (r) => (r.hookSpecificOutput && r.hookSpecificOutput.additionalContext) || '';
const decision = (r) => r.hookSpecificOutput && r.hookSpecificOutput.permissionDecision;
function ktw(dir, ...args) {
  const r = spawnSync(KTW, args, { cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
  return { code: r.status, out: r.stdout + r.stderr };
}
const decisions = (dir) => { try { return fs.readFileSync(path.join(dir, 'DECISIONS.md'), 'utf8'); } catch { return ''; } };
const history = (dir) => { try { return fs.readFileSync(path.join(dir, 'DECISIONS-HISTORY.md'), 'utf8'); } catch { return ''; } };
const newSession = () => `test-${process.pid}-${++sid}`;

const dir = project();
console.log(`project: ${dir}`);

console.log('\n1. Remember what was agreed, and why');
{
  const S = newSession();
  hook(dir, 'SessionStart', { source: 'startup' }, S);
  const r = hook(dir, 'UserPromptSubmit', { prompt: "Let's charge the card when the order ships, not at checkout, because refunds for out-of-stock items cost us fees. Priya agreed." }, S);
  ok(/lasting decision/.test(ctx(r)), 'a decision in passing gets a nudge to keep it');
  const stop1 = hook(dir, 'Stop', { stop_hook_active: false }, S);
  ok(stop1.decision === 'block', 'Stop reminds once when nothing was kept');
  const stop2 = hook(dir, 'Stop', { stop_hook_active: true }, S);
  ok(!stop2.decision, 'and only once');
  const pre = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'ktw add "When to charge" --decision "Charge the card when the order ships, not at checkout" --why "Refunds for out-of-stock items cost card fees" --by "Priya (product)" --about "payments, checkout"' } }, S);
  ok(decision(pre) === 'allow', 'ktw calls are allowed without a prompt');
  const a = ktw(dir, 'add', 'When to charge', '--decision', 'Charge the card when the order ships, not at checkout', '--why', 'Refunds for out-of-stock items cost card fees', '--by', 'Priya (product)', '--about', 'payments, checkout');
  ok(a.code === 0 && /Agreed by: Priya \(product\), \d{4}-\d{2}-\d{2}/.test(decisions(dir)), 'kept with who and when', a.out);
  ok(/- Why: Refunds/.test(decisions(dir)) && /- About: payments, checkout/.test(decisions(dir)), 'kept with why and area');
  const S2 = newSession();
  const start = hook(dir, 'SessionStart', { source: 'startup' }, S2);
  ok(/Charge the card when the order ships/.test(ctx(start)), 'a later session sees it');
  const why = hook(dir, 'UserPromptSubmit', { prompt: 'Why do we charge when the order ships?' }, S2);
  ok(/Refunds for out-of-stock/.test(ctx(why)) && /Priya/.test(ctx(why)), 'asking why brings back the reason and who', ctx(why));
}

console.log('\n2. Know when a rule stops applying');
{
  sh(dir, 'git', 'checkout', '-qb', 'redesign');
  fs.writeFileSync(path.join(dir, 'new-checkout.txt'), 'x'); sh(dir, 'git', 'add', 'new-checkout.txt'); sh(dir, 'git', 'commit', '-qm', 'redesign work');
  sh(dir, 'git', 'checkout', '-q', 'main');
  ktw(dir, 'add', 'Old checkout page', '--decision', 'Leave the old checkout page alone until the redesign is live', '--why', 'Design is rebuilding it', '--about', 'checkout page', '--ends', 'branch `redesign` is merged');
  ktw(dir, 'add', 'Beta banner', '--decision', 'Keep the beta banner on the home page', '--why', 'Beta users need to know', '--ends', 'release `2.0` ships');
  let S = newSession();
  let r = hook(dir, 'SessionStart', { source: 'startup' }, S);
  ok(/Leave the old checkout page alone/.test(ctx(r)) && !/Ended by itself/.test(ctx(r)), 'nothing ends before its condition');
  sh(dir, 'git', 'merge', '-q', '--no-ff', '-m', 'Merge branch redesign', 'redesign');
  sh(dir, 'git', 'tag', 'v2.0.0');
  S = newSession();
  r = hook(dir, 'SessionStart', { source: 'startup' }, S);
  ok(/Ended by itself.*Leave the old checkout page alone/.test(ctx(r)), 'ends when the branch is merged', ctx(r));
  ok(/Ended by itself.*beta banner/.test(ctx(r)), 'ends when the release ships');
  ok(!/Leave the old checkout/.test(decisions(dir)) && /Leave the old checkout/.test(history(dir)) && /Ended: .*merged/.test(history(dir)), 'moved to history with the reason');
  ok(/CLAUDE\.md:3: package\.json has no `lint` script \(closest: `lint:all`\)/.test(ctx(r)), 'stale command in CLAUDE.md is flagged', ctx(r));
  ok(/CLAUDE\.md:6: `src\/utils\/date\.js` was moved to `src\/lib\/date\.js`/.test(ctx(r)), 'stale path in CLAUDE.md is flagged with where it went');
  ok(/CLAUDE\.md:8: `images\/logo\.svg` doesn't exist; there is `assets\/logo\.svg`/.test(ctx(r)), 'a path in the wrong place is flagged with the right one', ctx(r));
  ok(!/example\/output\.txt/.test(ctx(r)), 'a path with no file of that name anywhere is left alone');
}

console.log('\n3. Apply a rule only where it belongs');
{
  ktw(dir, 'add', 'Customer wording', '--decision', 'Call them members in anything customers see, never users', '--why', '"Member" tested better for sign-ups', '--about', 'customer-facing wording');
  ktw(dir, 'add', 'Reversible migrations', '--decision', 'Migrations must be reversible', '--why', 'We roll back on bad deploys', '--about', 'migrations');
  const S = newSession();
  hook(dir, 'SessionStart', { source: 'startup' }, S);
  const other = hook(dir, 'PreToolUse', { tool_name: 'Read', tool_input: { file_path: path.join(dir, 'src/lib/date.js') } }, S);
  ok(!ctx(other), 'nothing extra for an unrelated file');
  const mig = hook(dir, 'PreToolUse', { tool_name: 'Write', tool_input: { file_path: path.join(dir, 'db/migrations/0042_add_index.sql'), content: '' } }, S);
  ok(/Migrations must be reversible/.test(ctx(mig)) && /roll back/.test(ctx(mig)), 'the migrations decision comes up in the migrations folder', ctx(mig));
  const again = hook(dir, 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'db/migrations/0043.sql') } }, S);
  ok(!ctx(again), 'and only once per session');
  const p = hook(dir, 'UserPromptSubmit', { prompt: 'Update the customer-facing wording on the sign-up page' }, S);
  ok(/members/.test(ctx(p)) && !/Migrations/.test(ctx(p)), 'a task brings up its decision and not others', ctx(p));
}

console.log('\n4. Learn from what went wrong');
{
  const S = newSession();
  hook(dir, 'SessionStart', { source: 'startup' }, S);
  hook(dir, 'UserPromptSubmit', { prompt: 'run the tests' }, S);
  hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm run test:unit' } }, S);
  const f = hook(dir, 'PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'npm run test:unit' }, error: 'npm ERR! Missing script: "test:unit"\nExit code 1' }, S);
  ok(/kept as a lesson/.test(ctx(f)), 'a how-to failure is noticed');
  hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' } }, S);
  const okRun = hook(dir, 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: { stdout: 'passed', stderr: '', interrupted: false } }, S);
  ok(/kept a lesson/.test(ctx(okRun)) && /Run `npm test` instead of `npm run test:unit`/.test(decisions(dir)), 'failed then worked becomes a lesson', ctx(okRun));
  ok(/Learned from: a failed command/.test(decisions(dir)) && /Missing script/.test(decisions(dir)), 'the lesson says why and where it came from');
  const S2 = newSession();
  hook(dir, 'SessionStart', { source: 'startup' }, S2);
  const blocked = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'cd app && npm run test:unit -- --watch=false' } }, S2);
  ok(decision(blocked) === 'deny' && /failed before/.test(blocked.hookSpecificOutput.permissionDecisionReason), 'next session does not fail the same way');
  const retry = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'cd app && npm run test:unit -- --watch=false' } }, S2);
  ok(decision(retry) !== 'deny', 'an immediate retry is let through once');
  const nowWorks = hook(dir, 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'cd app && npm run test:unit -- --watch=false' }, tool_response: { stdout: 'ok', stderr: '' } }, S2);
  ok(/no longer holds/.test(ctx(nowWorks)) && !/Run `npm test` instead/.test(decisions(dir)), 'a lesson that is no longer true is dropped');
  // A real test failure is not a lesson.
  const S3 = newSession();
  hook(dir, 'UserPromptSubmit', { prompt: 'fix it' }, S3);
  hook(dir, 'PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'npm test' }, error: 'Expected 3, received 4\n1 failed' }, S3);
  const r = hook(dir, 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npx jest cart.test.js' }, tool_response: { stdout: 'ok' } }, S3);
  ok(!ctx(r), 'a failing test assertion is not turned into a lesson');
  // Looking around is not a lesson: a file check that fails, then another look that works.
  const S4 = newSession();
  hook(dir, 'UserPromptSubmit', { prompt: 'distill the plan' }, S4);
  const before = decisions(dir);
  hook(dir, 'PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'ls DECISIONS.md && head -40 DECISIONS.md' }, error: 'Exit code 1\nls: DECISIONS.md: No such file or directory' }, S4);
  const look = hook(dir, 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'head -30 notes.md' }, tool_response: { stdout: 'x' } }, S4);
  ok(!ctx(look) && decisions(dir) === before, 'a failed file check followed by another look is not a lesson');
  const stopLook = hook(dir, 'Stop', { stop_hook_active: false }, S4);
  ok(!stopLook.decision, 'and does not trigger a reminder at stop');
  // The failing program named in the error is the one blamed, not a later filter.
  const S5 = newSession();
  hook(dir, 'UserPromptSubmit', { prompt: 'run it' }, S5);
  hook(dir, 'PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'cd app && npm run e2e 2>&1 | tail -20' }, error: 'npm error Missing script: "e2e"' }, S5);
  const fix = hook(dir, 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'cd app && npm run test:e2e 2>&1 | tail -20' }, tool_response: { stdout: 'ok' } }, S5);
  ok(/Run `npm run test:e2e` instead of `npm run e2e`/.test(decisions(dir)), 'a piped command is learned without its filter or redirection', ctx(fix));
  ktw(dir, 'end', 'npm run test:e2e', '--reason', 'test cleanup');
}

console.log('\n5. Keep the instructions clean');
{
  const before = decisions(dir);
  const r = ktw(dir, 'add', 'Customer wording', '--decision', 'Call them members in anything customers see, never users', '--why', '"Member" tested better');
  ok(/Already kept/.test(r.out) && (decisions(dir).match(/Call them members/g) || []).length === 1, 'saying it twice does not duplicate it', r.out);
  ok(/Said again: /.test(decisions(dir)), 'it is marked as said again');
  const rep = ktw(dir, 'replace', 'Reversible migrations', 'One-way migrations', '--decision', 'Migrations may be one-way if they carry a backup step', '--why', 'Reversible migrations blocked the data cleanup', '--by', 'Sam');
  ok(rep.code === 0 && !/## Reversible migrations/.test(decisions(dir)) && /Replaces: Reversible migrations/.test(decisions(dir)), 'replace removes the old line and says what it replaced', rep.out);
  ok(/About: migrations/.test(decisions(dir)), 'replacement keeps the area');
  const lint = ktw(dir, 'add', 'Linting', '--decision', 'Run lint with `npm run lint:all` before committing', '--why', 'The lint script was renamed');
  ok(/CLAUDE\.md:3/.test(lint.out), 'adding points at the CLAUDE.md line to fix instead of contradicting it', lint.out);
  const long = ktw(dir, 'add', 'When adding a new payment provider make sure to also add it to the settings page', '--decision', 'Do it.');
  ok(long.code !== 0 && /just a label/.test(long.out), 'an over-long title is refused');
  const noDecision = ktw(dir, 'add', 'Button colour');
  ok(noDecision.code !== 0 && /--decision/.test(noDecision.out), 'a title with no decision sentence is refused');
  const noWhy = ktw(dir, 'add', 'Button colour', '--decision', 'Buttons are red', '--by', 'Dana');
  ok(noWhy.code === 0 && !/reason/i.test(noWhy.out) && /- Decision: Buttons are red\./.test(decisions(dir)), 'a decision without a why is fine', noWhy.out);
  const file = ktw(dir, 'add', 'Date formatting', '--decision', 'Format dates with the helper in `src/lib/date.js`', '--why', 'One format');
  ok(file.code !== 0 && /file reference/.test(file.out), 'file references are refused');
  const secret = ktw(dir, 'add', 'Staging database', '--decision', 'Use the staging database', '--why', ['DATABASE_URL=postgres://admin', 'hunter2@db.internal/shop is shared'].join(':') /* joined at runtime so the repo holds no credential */);
  ok(!/hunter2/.test(decisions(dir)), 'secrets never reach the file');
  void before;
}

console.log('\n6. Stop a rule being broken again');
{
  const S = newSession();
  hook(dir, 'SessionStart', { source: 'startup' }, S);
  const pub = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm publish --access public' } }, S);
  ok(decision(pub) === 'deny' && /CLAUDE\.md:4/.test(pub.hookSpecificOutput.permissionDecisionReason), 'a written "never run" is enforced');
  const gen = hook(dir, 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'generated/types.ts') } }, S);
  ok(decision(gen) === 'deny', 'a written "don\'t edit" folder is enforced');
  const t = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' } }, S);
  ok(decision(t) !== 'deny', '"don\'t forget to run" is not a prohibition');
  const c = hook(dir, 'UserPromptSubmit', { prompt: 'I told you not to use yarn here, we use pnpm!' }, S);
  ok(/being broken again/.test(ctx(c)), 'a repeated correction asks for a block');
  ktw(dir, 'add', 'Package manager', '--decision', 'Use pnpm, never yarn', '--why', 'One lockfile: pnpm-lock.yaml', '--block', 'yarn');
  const y = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'yarn add lodash' } }, S);
  ok(decision(y) === 'deny' && /One lockfile/.test(y.hookSpecificOutput.permissionDecisionReason), 'the blocked command is stopped, with the why');
  const y2 = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'yarn add lodash' } }, S);
  ok(decision(y2) === 'deny', 'and stays stopped on retry (it is a decision, not a lesson)');
  const pn = hook(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'pnpm add lodash' } }, S);
  ok(decision(pn) !== 'deny', 'the right command is not touched');
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log('\nDECISIONS.md at the end:\n' + decisions(dir));
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
