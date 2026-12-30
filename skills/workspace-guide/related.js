#!/usr/bin/env node
'use strict';
// Finds earlier items of the project that look like a new request. No AI, the standard library only.
//   node related.js <work-items folder> <request file> [--exclude <item folder>] [--top <n>]
// It compares the request with every earlier item (its title and the top of its requirement, answer or request) with a
// plain word-overlap score (TF-IDF cosine) and prints the best matches, one per line:
//   CR002 | Demo2 Skeleton and Signup | score 0.41 | state: stopped | terms: signup, email, password | <item folder>
// "none" when nothing is close enough. The terms are shown so that the user can see why an item matched. It is a hint, not a
// verdict: the orchestrator shows the matches and the user can say no.
// Works with any language (words are letters and digits of any script). Exit 0 always, except a missing folder or file (1).

const fs = require('fs');
const path = require('path');

const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';
const args = process.argv.slice(2);
const [itemsRoot, requestFile] = args;
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
if (!itemsRoot || !requestFile || itemsRoot.startsWith('--') || requestFile.startsWith('--')) {
  console.error('usage: node related.js <work-items folder> <request file> [--exclude <item folder>] [--top <n>]');
  process.exit(1);
}
const exclude = opt('--exclude') ? path.resolve(opt('--exclude')) : null;
const top = Math.max(1, Number(opt('--top')) || 3);
const THRESHOLD = 0.15;
const MIN_SHARED = 2;

const read = (f) => {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch (e) {
    return null;
  }
};
const above = (t) => {
  const i = t.indexOf(QA_HEADING);
  return i < 0 ? t : t.slice(0, i);
};
const request = read(path.resolve(requestFile));
if (request === null || !fs.existsSync(path.resolve(itemsRoot))) {
  console.error('related.js: cannot read the request file or the folder');
  process.exit(1);
}

const STOP = new Set('the and for with that this from are was were will would should must can not but all any each when then than into your you our its has have had been being only also more most such use used using per via'.split(' '));
function tokens(text) {
  const out = [];
  for (const w of (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])) {
    const latin = /^[a-z0-9]+$/.test(w);
    if (latin ? w.length < 3 || /^\d+$/.test(w) || STOP.has(w) : w.length < 2) continue;
    out.push(w);
  }
  return out;
}

// the earlier items: _items/<Type>/<folder> that have a STATUS.md
const items = [];
const itemsDir = path.join(path.resolve(itemsRoot), '_items');
if (fs.existsSync(itemsDir)) {
  for (const type of fs.readdirSync(itemsDir)) {
    const tdir = path.join(itemsDir, type);
    if (!fs.statSync(tdir).isDirectory()) continue;
    for (const name of fs.readdirSync(tdir)) {
      const dir = path.join(tdir, name);
      if (!fs.statSync(dir).isDirectory() || !fs.existsSync(path.join(dir, 'STATUS.md'))) continue;
      if (exclude && path.resolve(dir) === exclude) continue;
      const m = /^([A-Za-z]+\d+)-(.*)$/.exec(name);
      const status = read(path.join(dir, 'STATUS.md')) || '';
      const state = (/^- State:\s*(.+)$/m.exec(status) || [, 'unknown'])[1].trim();
      let body = null;
      for (const f of ['01-requirement.md', '01-answer.md', '01-finding.md', path.join('source', 'request.md'), '00-raw-item.md']) {
        const t = read(path.join(dir, f));
        if (t !== null) {
          body = above(t).slice(0, 2500);
          break;
        }
      }
      if (body === null) {
        // a part of a split item has no requirement of its own: its request is in source/
        try {
          const src = fs.readdirSync(path.join(dir, 'source')).find((x) => /\.md$/i.test(x));
          if (src) body = read(path.join(dir, 'source', src));
        } catch (e) {
          /* no source folder */
        }
      }
      const title = m ? m[2] : name;
      items.push({ id: m ? m[1] : name, title, state, dir, text: (title + ' ').repeat(3) + (body || '') });
    }
  }
}

if (!items.length) {
  console.log('none');
  process.exit(0);
}

// TF-IDF cosine similarity
const docs = items.map((it) => tokens(it.text));
const reqTokens = tokens(request);
const df = new Map();
for (const d of [...docs, reqTokens]) for (const t of new Set(d)) df.set(t, (df.get(t) || 0) + 1);
const N = docs.length + 1;
const vec = (d) => {
  const tf = new Map();
  for (const t of d) tf.set(t, (tf.get(t) || 0) + 1);
  const v = new Map();
  let norm = 0;
  for (const [t, c] of tf) {
    const w = (1 + Math.log(c)) * (Math.log((N + 1) / (df.get(t) + 1)) + 1);
    v.set(t, w);
    norm += w * w;
  }
  return { v, norm: Math.sqrt(norm) || 1 };
};
const rv = vec(reqTokens);
const scored = items.map((it, i) => {
  const dv = vec(docs[i]);
  let dot = 0;
  const shared = [];
  for (const [t, w] of rv.v) {
    if (dv.v.has(t)) {
      dot += w * dv.v.get(t);
      shared.push([t, w * dv.v.get(t)]);
    }
  }
  shared.sort((a, b) => b[1] - a[1]);
  return { it, score: dot / (rv.norm * dv.norm), shared: shared.map((s) => s[0]) };
});
const best = scored.filter((s) => s.score >= THRESHOLD && s.shared.length >= MIN_SHARED).sort((a, b) => b.score - a.score || a.it.id.localeCompare(b.it.id)).slice(0, top);
if (!best.length) console.log('none');
for (const b of best) console.log(b.it.id + ' | ' + b.it.title + ' | score ' + b.score.toFixed(2) + ' | state: ' + b.it.state + ' | terms: ' + b.shared.slice(0, 5).join(', ') + ' | ' + b.it.dir);
