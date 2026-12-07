'use strict';
// Nothing keep-the-why writes may hold a secret. Every field passes through redact() first.

const PATTERNS = [
  /sk-(ant-)?[A-Za-z0-9_-]{20,}/g,
  /(ghp|gho|ghs|ghu|ghr)_[A-Za-z0-9]{30,}/g,
  /github_pat_[A-Za-z0-9_]{30,}/g,
  /npm_[A-Za-z0-9]{30,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /xox[abprs]-[A-Za-z0-9-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWT
  /[Bb]earer\s+[A-Za-z0-9._~+\/-]{12,}/g,
  /\b[A-Fa-f0-9]{32,}\b/g, // long hex keys
  /\b[A-Za-z0-9+\/]{40,}={0,2}(?![A-Za-z0-9+\/])/g, // long base64-ish blobs
];

function redact(text) {
  if (text == null) return text;
  let s = String(text);
  // user:password@ in URLs
  s = s.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\/\s:@]+:[^\/\s@]+@/gi, '$1[redacted]@');
  // NAME=value and name: value where the name sounds secret
  s = s.replace(/\b([A-Za-z0-9_.-]*(?:secret|token|passw(?:or)?d|pwd|api[_-]?key|apikey|private[_-]?key|access[_-]?key|credentials?|authorization)[A-Za-z0-9_.-]*)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
    (m, k, sep) => `${k}${sep}[redacted]`);
  for (const re of PATTERNS) s = s.replace(re, '[redacted]');
  return s;
}

module.exports = { redact };
