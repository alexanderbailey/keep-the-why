'use strict';
// "Ends when:" conditions keep-the-why can check by itself:
//   branch `redesign` is merged      -> the branch is merged into the main branch
//   release `2.0` ships / tag `v2.0` -> a matching git tag, package.json version or CHANGELOG heading
//   2026-12-20 (any date)            -> that date has come
// Anything else stays as plain words: Claude retires it when it sees it has happened.
const fs = require('fs');
const path = require('path');
const { git, today } = require('./util');

function parseCondition(text) {
  const t = String(text || '');
  let m = t.match(/branch\s+`?([\w.\/-]+)`?\s+(?:is\s+|gets\s+|has\s+been\s+)?merged/i) ||
          t.match(/`([\w.\/-]+)`\s+(?:branch\s+)?(?:is\s+|gets\s+|has\s+been\s+)?merged/i) ||
          t.match(/merg(?:e|ed|ing)\s+(?:of\s+)?(?:the\s+)?(?:branch\s+)?`([\w.\/-]+)`/i);
  if (m) return { type: 'merged', branch: m[1] };
  m = t.match(/(?:release|version|tag)\s+`?v?(\d+(?:\.\d+){0,2}[\w.-]*)`?/i) || t.match(/`v?(\d+\.\d+(?:\.\d+)?)`/);
  if (m) return { type: 'release', version: m[1] };
  m = t.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (m) return { type: 'date', date: m[1] };
  return { type: 'manual' };
}

function mainBranch(root) {
  for (const b of ['main', 'master', 'origin/main', 'origin/master', 'trunk', 'develop']) {
    if (git(['rev-parse', '--verify', '--quiet', b], root)) return b;
  }
  return 'HEAD';
}

function cmpVersion(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

// Returns { met: true|false|null, detail }. null means it can't be checked automatically.
function check(text, root) {
  const c = parseCondition(text);
  if (c.type === 'date') {
    return today() >= c.date ? { met: true, detail: `${c.date} has come` } : { met: false };
  }
  if (c.type === 'release') {
    const v = c.version;
    const tags = (git(['tag', '-l'], root) || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const hit = tags.find((tg) => tg.replace(/^v/i, '') === v || tg.replace(/^v/i, '').startsWith(v + '.') || tg.endsWith('-' + v) || tg.endsWith('/' + v) || tg.endsWith('/v' + v));
    if (hit) return { met: true, detail: `tag \`${hit}\` exists` };
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
      if (pkg.version && /^\d/.test(v) && cmpVersion(pkg.version, v) >= 0) return { met: true, detail: `package.json is at version ${pkg.version}` };
    } catch { /* no package.json */ }
    for (const f of ['CHANGELOG.md', 'CHANGES.md', 'HISTORY.md']) {
      try {
        const txt = fs.readFileSync(path.join(root, f), 'utf8');
        const re = new RegExp(`^#+\\s*\\[?v?${v.replace(/\./g, '\\.')}\\]?(\\s|$)`, 'm');
        if (re.test(txt)) return { met: true, detail: `${f} has a ${v} release heading` };
      } catch { /* none */ }
    }
    return { met: false };
  }
  if (c.type === 'merged') {
    const b = c.branch;
    const main = mainBranch(root);
    const current = git(['rev-parse', '--abbrev-ref', 'HEAD'], root);
    if (current === b) return { met: false };
    const ref = ['', 'origin/'].map((p) => p + b).find((r) => git(['rev-parse', '--verify', '--quiet', r], root));
    if (ref) {
      if (main.replace(/^origin\//, '') === b) return { met: false };
      const same = git(['rev-parse', ref], root) === git(['rev-parse', main], root);
      try {
        require('child_process').execFileSync('git', ['merge-base', '--is-ancestor', ref, main], { cwd: root, stdio: 'ignore', timeout: 4000 });
        // A brand-new branch with no commits of its own is "contained" too; don't count that.
        if (!same) return { met: true, detail: `branch \`${b}\` is merged into ${main}` };
      } catch { /* not merged */ }
      return { met: false };
    }
    const log = git(['log', main, '--merges', '-i', '--format=%s', `--grep=${b}`, '-n', '1'], root);
    if (log) return { met: true, detail: `merge commit found: "${log}"` };
    return { met: false };
  }
  return { met: null };
}

module.exports = { parseCondition, check };
