#!/usr/bin/env node
'use strict';
// The Design lane: checks that a mock-up file is plain HTML and CSS (no AI, no network, writes nothing).
//   node mockup-check.js <02-mockup.html>
// It reports a problem for: a script, an event attribute (onclick=...), iframe/object/embed/link/base/meta refresh, a form with an
// action, any link or file outside the page (http, https, //, ftp, file, javascript, data), @import, a secret-like text, or a file
// over 200 KB. It refuses a missing file, a link and a file that is not .html. Prints one JSON line.

const fs = require('fs');
const path = require('path');

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};

const MAX_BYTES = 200 * 1024;
const RULES = [
  [/<\s*script\b/i, 'a script tag'],
  [/\son[a-z]+\s*=/i, 'an event attribute such as onclick'],
  [/<\s*(iframe|object|embed|base)\b/i, 'an iframe, object, embed or base tag'],
  [/<\s*link\b/i, 'a link tag (use inline CSS)'],
  [/<\s*meta\b[^>]*http-equiv/i, 'a meta http-equiv tag'],
  [/<\s*form\b[^>]*\baction\s*=/i, 'a form with an action'],
  [/\b(src|href|action|poster|srcset|formaction|xlink:href)\s*=\s*["']?\s*(https?:|\/\/|ftp:|file:|javascript:|data:|vbscript:)/i, 'a link or file outside the page'],
  [/url\(\s*["']?\s*(https?:|\/\/|ftp:|file:|javascript:|data:)/i, 'a CSS url() outside the page'],
  [/@import\b/i, 'a CSS @import'],
  [/expression\s*\(/i, 'a CSS expression'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{20,}|\bsk-[A-Za-z0-9_-]{20,}|(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*\S{6,}/i, 'a text that looks like a secret'],
];

function check(file) {
  if (!file) refuse('usage: mockup-check.js <02-mockup.html>');
  if (path.extname(file).toLowerCase() !== '.html') refuse('the mock-up must be an .html file');
  let st;
  try {
    st = fs.lstatSync(file);
  } catch (e) {
    refuse('the mock-up file does not exist');
  }
  if (!st.isFile() || st.isSymbolicLink()) refuse('the mock-up is not a plain file (or it is a link)');
  const problems = [];
  if (st.size > MAX_BYTES) problems.push('the file is larger than 200 KB (' + st.size + ' bytes)');
  const text = fs.readFileSync(file, 'utf8').slice(0, MAX_BYTES * 2);
  for (const [re, what] of RULES) if (re.test(text)) problems.push('it contains ' + what);
  return { ok: problems.length === 0, bytes: st.size, problems };
}

try {
  process.stdout.write(JSON.stringify(check(process.argv[2])) + '\n');
} catch (e) {
  process.stderr.write('mockup-check: ' + (e instanceof Refuse ? e.message : 'unexpected error') + '\n');
  process.exit(1);
}
