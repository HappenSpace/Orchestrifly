#!/usr/bin/env node
'use strict';
// Masks passwords, tokens and keys before anybody reads them: the saved files of a PR review, what the reviewers read with
// git, the build report (gate.js) and the check of a commit (hooks/guard-bash.js). No AI, the standard library only.
//   node mask-secrets.js "<item folder>/source/pr-1.diff" ["<item folder>/source/pr.md" ...]
//   git diff <base> | node mask-secrets.js --stdin            the masked text goes to the output, the places to stderr
//   git show <commit>:<path> | node mask-secrets.js --stdin <path>
// Every value it recognises becomes **** in the file itself: added, removed and unchanged lines, comments included. A value
// found once is masked everywhere in that file. The number of lines never changes.
// It prints the place, the name and the kind of each value, never the value. It finds the common forms, not every secret.
// Exit 0: done (also when nothing was found). Exit 1: refused, that file is unchanged. Exit 2: wrong usage.

const fs = require('fs');
const path = require('path');

const MASK = '****';
const WORD = /pass(?:word|wd|phrase|code)|pwd|secret|token|credential|authorization|(?:api|access|private|merchant|encryption|signing|account|auth|security|license|shared|machine|validation|decryption)[-_. ]?key|connection[-_]?string/i;
// a name such as TokenUrl or PasswordLength describes a secret, it does not hold one
const ABOUT = /(?:url|uri|endpoint|type|length|len|expiry|expires|expiration|lifetime|minutes|seconds|days|label|name|field|path|file|column|count|policy|regex|pattern|placeholder|hint|format|title|message|error|enabled|required|provider|header|id)$/i;
const CONFIG = /(?:^|[\\/])(?:\.env[^\\/]*|[^\\/]*\.(?:env|ini|cfg|conf|properties|ya?ml|toml|sh|ps1|bat|cmd|tfvars))$/i;
const COMMENT = /^\s*(?:\/\/|\/\*|\*|#|--|<!--|'|;|rem\b)|\s(?:\/\/|--|#)\s/i;
const PLACEHOLDER = /^(?:|\*+|null|none|nil|undefined|true|false|default|string|bearer|basic|\$.*|<.*>?|\{.*\}?|#\{.*|%\w+%|@\w+|@?\(.*)$/i;
const KNOWN = [
  ['cloud access key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['access token', /\b(?:gh[oprsu]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abeoprs]-[\w-]{10,}|npm_[A-Za-z0-9]{30,})/g],
  ['API key', /\b(?:(?:sk|rk|pk)_(?:live|test)_\w{10,}|sk-[\w-]{20,}|AIza[\w-]{30,}|SG\.[\w-]{16,}\.[\w-]{16,})/g],
  ['signed token', /\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/g],
];

// a line inside a private key, also when it is a string in code
const KEY_LINE = /^[\s"'`+]*(?:[A-Za-z0-9+/=]{16,}|[A-Za-z0-9+/]{1,15}={0,2}|(?:Proc-Type|DEK-Info|Version|Comment):.*)?(?:\\r)?(?:\\n)?[\s"'`+,;]*$/;
const plain = (v) => /^[A-Za-z]+$/.test(v);
const mixed = (v, min) => v.length >= min && !/\s/.test(v) && /\d/.test(v) && /[A-Za-z]/.test(v);
function entropy(v) {
  const n = {};
  for (const c of v) n[c] = (n[c] || 0) + 1;
  return -Object.values(n).reduce((s, k) => s + (k / v.length) * Math.log2(k / v.length), 0);
}
// a file name or words and numbers with - _ . between them (04-dev-handoff.md, item_2): a name, not a secret
const nameLike = (v) => /^(?:[A-Za-z]+|\d+[a-z]?)(?:[-_./\\:]+(?:[A-Za-z]+|\d+[a-z]?))+$/.test(v) || /^[\w./\\ -]+\.(?:md|js|ts|cs|json|sql|xml|html?|css|txt|ya?ml|config|diff|png|svg|dll|exe)$/i.test(v);
const address = (v) => /^(?:https?:\/\/|\.{0,2}\/)/i.test(v);

// sure enough to stop a commit: a real-looking value with a clear sign, not a guess and not a sample
const SAMPLE = /^(?:your|change|xxx|example|placeholder|dummy|test|sample|fake)/i;
const GUESS = new Set(['random-looking value', 'same value again']);
function isStrong(kind, value) {
  if (KNOWN.some(([k]) => k === kind) || kind === 'private key') return true;
  if (GUESS.has(kind) || SAMPLE.test(value) || nameLike(value) || !mixed(value, 8)) return false;
  return kind !== 'value next to a secret name' || (value.length >= 12 && !/[()[\]{}|\\]/.test(value) && entropy(value) > 3);
}

// the values to mask in one line of text: [start, end, kind, name]
function findInLine(text, ctx) {
  const hits = [];
  const add = (start, value, kind, name) => {
    if (value && !PLACEHOLDER.test(value)) hits.push([start, start + value.length, kind, name || '']);
  };
  for (const [kind, re] of KNOWN) for (const m of text.matchAll(re)) add(m.index, m[0], kind);
  for (const m of text.matchAll(/:\/\/[^\s:/@"']{0,200}:([^\s/@"']{1,200})@/g)) add(m.index + m[0].length - 1 - m[1].length, m[1], 'password in an address');
  for (const m of text.matchAll(/\b(?:Bearer|Basic)\s+([\w.~+/=-]{8,})/gi)) if (!plain(m[1])) add(m.index + m[0].length - m[1].length, m[1], 'authorization value');

  let sensitive = false;
  for (const m of text.matchAll(/[A-Za-z_@$][\w$.-]*/g)) {
    const name = m[0];
    if (!WORD.test(name) && !(name === 'pass' && !/^["']\s+:/.test(text.slice(m.index + 4)))) continue;
    sensitive = true;
    if (ABOUT.test(name)) continue;
    const from = m.index + name.length;
    const rest = text.slice(from, from + 4000);
    const before = text[m.index - 1] || '';
    // name = "value", "name": "value", name type = 'value', ("name", "value"), key="name" value="value"
    const sep = /^(?:\\*["'`\])]*\s*(?:===?|!==?|<>|:=|=>|=|:)\s*|\s+(?:as\s+)?[A-Za-z]+(?:\s*\([^)]{0,20}\))?\s*=\s*|\s*\??:\s*[A-Za-z]+\s*=\s*|\\*["'`]\s*,\s*|\\*["']\s+value\s*=\s*)/i.exec(rest);
    if (sep) {
      const at = from + sep[0].length;
      const tail = text.slice(at, at + 4000);
      const esc = /^[$@A-Za-z]{0,2}(\\+)(["'`])(.*?)(?:\1\2|$)/.exec(tail);
      const quoted = /^([$@NnbBrRuUfF]{0,2})(["'`])((?:\\.|(?!\2)[^\\])*)/.exec(tail);
      if (esc || quoted) {
        const value = esc ? esc[3] : quoted[3];
        const start = at + (esc ? esc[0].indexOf(esc[2]) + 1 : quoted[1].length + 1);
        const pair = /^\\*["'`]\s*,/.test(sep[0]);
        const word = pair ? plain(value) || nameLike(value) : WORD.test(value) && plain(value.replace(/[-_. ]/g, ''));
        // a sentence is a text of the screen; a connection string is searched part by part
        if (!word && !address(value) && (!/\s/.test(value) || /\d/.test(value)) && !/;.*=|=.*;/.test(value)) add(start, value, 'quoted value', name);
      } else {
        const v = (/^[^\s;,"'`<>&)]+/.exec(tail) || [''])[0];
        const inString = /[;"'?&]/.test(before) && /^=/.test(sep[0]);
        const literal = !/[()[\]]/.test(v) && !address(v);
        if (literal && (inString || ctx.config || (ctx.prose && /[\d!@#$%^&*]/.test(v)) || (COMMENT.test(text) && /[\d!@#$%^&*]/.test(v)) || (mixed(v, 16) && !/[.]/.test(v)))) add(at, v, 'value', name);
      }
      continue;
    }
    const element = /^[^<>]{0,200}>([^<>]+)(?:<|$)/.exec(rest);
    if (element && (before === '<' || /name\s*=\s*["']$/i.test(text.slice(0, m.index))) && element[1].trim()) {
      const v = element[1].trim();
      if (!/\s/.test(v)) add(from + element[0].indexOf('>') + 1 + element[1].indexOf(v), v, 'element value', name);
      continue;
    }
    // --password value
    const arg = /^\s+(["']?)([^\s"'-][^\s"']*)/.exec(rest);
    if (arg && /(?:^|[\s"'])--?$/.test(text.slice(0, m.index)) && !/^[=|]/.test(arg[2])) add(from + arg[0].length - arg[2].length, arg[2], 'command option', name);
  }
  for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    const v = m[2];
    if (address(v) || /\s/.test(v) || (!ctx.insert && nameLike(v))) continue;
    if (sensitive && mixed(v, 8)) add(m.index + 1, v, 'value next to a secret name');
    else if (ctx.insert && v.length >= 4) add(m.index + 1, v, 'inserted value');
    else if (mixed(v, 20) && /^[\w+/=~.-]+$/.test(v) && entropy(v) > 3.8 && !/^[\w-]+(?:\.[A-Za-z][\w-]*)+$/.test(v)) add(m.index + 1, v, 'random-looking value');
  }
  if (ctx.valueNext) {
    const m = /<value>([^<>]+)<\/value>/i.exec(text);
    if (m) add(m.index + 7, m[1], 'element value', ctx.valueNext);
  }
  return { hits, sensitive };
}

const paint = (text, hits) => {
  let out = '';
  let pos = 0;
  for (const [s, e] of hits.slice().sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
    if (e <= pos) continue;
    if (s >= pos) out += text.slice(pos, s) + MASK;
    pos = e;
  }
  return out + text.slice(pos);
};

// text of a diff or of any other file -> { text, found: [{ file, line, side, name, kind, strong }] }
function mask(input, fileName) {
  const lines = input.split('\n');
  const isDiff = /^(?:diff --git |--- |Index: )/m.test(input) && /^@@ /m.test(input);
  const found = [];
  const values = new Set();
  let file = isDiff ? '' : fileName;
  let oldLeft = 0;
  let newLeft = 0;
  let oldNo = 0;
  let newNo = 0;
  let ctx = {};
  const reset = () => {
    ctx = { config: CONFIG.test(file), prose: !isDiff, insert: false, open: '', valueNext: '', key: false };
  };
  reset();
  const places = lines.map((raw, i) => {
    let prefix = '';
    let side = '';
    let line = i + 1;
    if (isDiff) {
      // the counts of the @@ line say where a hunk ends: a removed SQL comment starts with "---" too
      const c = raw[0];
      if (oldLeft > 0 || newLeft > 0) {
        if (c === '\\') return null;
        prefix = c === '+' || c === '-' || c === ' ' ? c : '';
        side = c === '-' ? 'removed' : c === '+' ? 'added' : 'unchanged';
        line = c === '-' ? oldNo : newNo;
        if (c !== '+') oldLeft--, oldNo++;
        if (c !== '-') newLeft--, newNo++;
      } else {
        const h = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(raw);
        if (h) {
          oldNo = Number(h[1]);
          oldLeft = h[2] === undefined ? 1 : Number(h[2]);
          newNo = Number(h[3]);
          newLeft = h[4] === undefined ? 1 : Number(h[4]);
          reset();
          prefix = h[0]; // the text after it is a line of the code
          side = 'heading';
        } else {
          const f = /^(?:\+\+\+ (?:b\/)?|--- (?:a\/)?)([^\t\r]+)/.exec(raw);
          if (f && f[1] !== '/dev/null') file = f[1];
          if (f || /^(?:diff --git |index |Index: |similarity |rename |new file|deleted file|old mode|new mode)/.test(raw)) return null;
        }
      }
    }
    return { prefix, side, line, file, start: !!prefix && prefix.startsWith('@@'), ctx };
  });

  const out = lines.map((raw, i) => {
    const p = places[i];
    if (!p) return raw;
    const c = p.ctx;
    const cr = raw.endsWith('\r') ? '\r' : '';
    const text = raw.slice(p.prefix.length, raw.length - cr.length);
    const note = (kind, name, value) => found.push({ file: p.file, line: p.line, side: p.side, kind, name, strong: isStrong(kind, value || '') });

    // a private key over several lines
    if (c.key && !/-----(?:BEGIN|END) [A-Z ]*PRIVATE KEY/.test(text) && !KEY_LINE.test(text)) c.key = false;
    if (c.key || /-----BEGIN [A-Z ]*PRIVATE KEY/.test(text)) {
      const begins = /-----BEGIN [A-Z ]*PRIVATE KEY/.test(text);
      if (begins) note('private key', '');
      c.key = !/-----END [A-Z ]*PRIVATE KEY/.test(text);
      return p.prefix + (begins ? text.replace(/(-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----).*/, '$1' + MASK) : MASK) + cr;
    }
    // INSERT INTO Users (Id, Password) VALUES (...), also over several lines
    if (/\binsert\s+(?:into\s+[\w[\].#@"`]+|[\w[\].#@"`]+\s*\()/i.test(text)) c.open = ' ';
    if (c.open) {
      c.open += text + ' ';
      const columns = c.open.split(/\bvalues\b|\bselect\b/i);
      c.insert = columns.length > 1 && WORD.test(columns[0]);
    }
    const { hits, sensitive } = findInLine(text, c);
    if (c.open && (/;\s*$/.test(text) || /^\s*(?:go)?\s*$/i.test(text) || c.open.length > 200000)) {
      c.open = '';
      c.insert = false;
    }
    c.valueNext = sensitive && /<(?:setting|data|add)\b[^>]*name\s*=/i.test(text) && !/<\/|\/>/.test(text) ? 'value' : '';
    const seen = new Set();
    let end = 0;
    for (const [s, e, kind, name] of hits.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
      const v = text.slice(s, e);
      if (v.length >= 8 && /[^A-Za-z]/.test(v) && !/^[\d.,:/ -]+$/.test(v) && !nameLike(v)) values.add(v);
      if (e <= end || seen.has(s)) continue;
      seen.add(s);
      end = e;
      note(kind, name, v);
    }
    return p.prefix + paint(text, hits) + cr;
  });

  // the rest of a private key whose first line is outside the hunk
  for (let i = 0; i < out.length; i++) {
    if (!places[i] || !/-----END [A-Z ]*PRIVATE KEY/.test(out[i])) continue;
    note1(places[i]);
    for (let k = i - 1; k >= 0 && places[k] && /^[A-Za-z0-9+/=]{16,}\r?$/.test(out[k].slice(places[k].prefix.length).trim()); k--) {
      out[k] = places[k].prefix + MASK + (out[k].endsWith('\r') ? '\r' : '');
    }
  }
  function note1(p) {
    found.push({ file: p.file, line: p.line, side: p.side, kind: 'private key', name: '', strong: true });
  }

  // the same value in another place of the file, with no name next to it
  if (values.size) {
    const list = [...values].sort((a, b) => b.length - a.length).map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    for (let from = 0; from < list.length; from += 500) {
      const again = new RegExp(list.slice(from, from + 500).join('|'), 'g');
      out.forEach((t, i) => {
        if (!places[i]) return;
        const head = places[i].prefix;
        const next = t.slice(head.length).replace(again, () => {
          found.push({ file: places[i].file, line: places[i].line, side: places[i].side, kind: 'same value again', name: '', strong: false });
          return MASK;
        });
        out[i] = head + next;
      });
    }
  }
  return { text: out.join('\n'), found };
}

// PowerShell writes UTF-16 with >; everything else is kept byte by byte
function readText(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return { text: b.subarray(2).toString('utf16le'), as: 'utf8' };
  if (b[0] === 0xfe && b[1] === 0xff) return { text: Buffer.from(b.subarray(2, b.length - (b.length % 2))).swap16().toString('utf16le'), as: 'utf8' };
  return { text: b.toString('latin1'), as: 'latin1' };
}

function maskFile(f) {
  const s = fs.lstatSync(f);
  if (!s.isFile() || s.isSymbolicLink()) throw new Error('not a plain file');
  const { text, as } = readText(fs.readFileSync(f));
  const r = mask(text, path.basename(f));
  const tmp = f + '.tmp-' + process.pid;
  try {
    fs.writeFileSync(tmp, Buffer.from(r.text, as), { flag: 'wx' });
    fs.renameSync(tmp, f);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  return r.found;
}

// the places, never a value
function summary(found, name) {
  const rows = found.slice(0, 100).map((x) => {
    const key = x.name && x.name.length <= 40 && (x.name.match(/\d/g) || []).length < 4 ? x.name : '';
    return '- ' + x.file + ':' + x.line + (x.side ? ' (' + x.side + ')' : '') + ' ' + x.kind + (key ? ', ' + key : '');
  });
  if (found.length > rows.length) rows.push('- and ' + (found.length - rows.length) + ' more');
  return 'MASKED ' + found.length + ' value(s) in ' + name + '\n' + rows.map((r) => r + '\n').join('');
}

function filter(name) {
  try {
    const { text, as } = readText(fs.readFileSync(0));
    const r = mask(text, name);
    if (r.found.length) process.stderr.write(summary(r.found, name));
    process.stdout.write(Buffer.from(r.text, as));
  } catch (e) {
    process.stderr.write('mask-secrets: the text was not masked and is not shown (' + (e.code || 'unexpected error') + ')\n');
    process.exitCode = 1;
  }
}

module.exports = { mask };

if (require.main === module && process.argv[2] === '--stdin') {
  filter(process.argv[3] || 'the text');
} else if (require.main === module) {
  const files = process.argv.slice(2);
  if (!files.length || files.some((f) => f.startsWith('--'))) {
    process.stderr.write('usage: node mask-secrets.js "<file>" ["<file>" ...]   or   <git command> | node mask-secrets.js --stdin [<path>]\n');
    process.exit(2);
  }
  let bad = 0;
  for (const f of files) {
    try {
      const found = maskFile(f);
      process.stdout.write(summary(found, path.basename(f)));
    } catch (e) {
      bad = 1;
      // the code only: a message may repeat text of the file
      process.stderr.write('mask-secrets: ' + path.basename(f) + ' was not masked (' + (e.code || (e.message === 'not a plain file' ? e.message : 'unexpected error')) + '); do not read it\n');
    }
  }
  process.exitCode = bad;
}
