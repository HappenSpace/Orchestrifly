#!/usr/bin/env node
'use strict';
// Moves older flat inbox requests into one folder per request. No AI, the standard library only.
//   node inbox-tidy.js <inbox type folder> [--apply]
// Without --apply it only lists the moves (dry run). It never edits a file, never overwrites, and skips anything it
// cannot place with certainty. For every flat <name>.md:
//   <name>.md                -> <name>/request.md
//   <name>-attachments/      -> <name>/attachments/
//   <name>-part<N>.md        -> <name>/part-<N>.md
//   <name>.png, <name>-1.pdf -> <name>/attachments/<file>   (a loose non-.md file whose name starts with <name> followed by
//                                                            a dot, a dash, an underscore or a space; the longest matching
//                                                            request name wins)
// Entries that start with "_" or "." and folders that already have a request.md are left alone.
// Exit 0: done (or nothing to do). Exit 1: the folder is missing. Exit 2: wrong usage.

const fs = require('fs');
const path = require('path');

const [dirArg, ...rest] = process.argv.slice(2);
if (!dirArg || rest.some((a) => a !== '--apply')) {
  console.error('usage: node inbox-tidy.js <inbox type folder> [--apply]');
  process.exit(2);
}
const apply = rest.includes('--apply');
const dir = path.resolve(dirArg);
if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
  console.error('inbox-tidy.js: cannot read the folder ' + dir);
  process.exit(1);
}

const entries = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !e.name.startsWith('_') && !e.name.startsWith('.'));
const isPart = (n) => /-part\d+\.md$/i.test(n);
const requests = entries.filter((e) => e.isFile() && /\.md$/i.test(e.name) && !isPart(e.name)).map((e) => e.name.replace(/\.md$/i, ''));
const moves = [];
const skipped = [];

function plan(from, to) {
  moves.push({ from, to });
}

for (const name of requests) {
  const target = path.join(dir, name);
  if (fs.existsSync(target) && !(fs.statSync(target).isDirectory() && !fs.existsSync(path.join(target, 'request.md')))) {
    skipped.push(name + '.md: "' + name + '" already exists');
    continue;
  }
  plan(path.join(dir, name + '.md'), path.join(target, 'request.md'));
  if (fs.existsSync(path.join(dir, name + '-attachments')) && fs.statSync(path.join(dir, name + '-attachments')).isDirectory()) {
    plan(path.join(dir, name + '-attachments'), path.join(target, 'attachments'));
  }
}

const claimed = new Set(moves.map((m) => m.from));
for (const e of entries) {
  const full = path.join(dir, e.name);
  if (claimed.has(full)) continue;
  if (e.isFile() && isPart(e.name)) {
    const m = /^(.*)-part(\d+)\.md$/i.exec(e.name);
    if (requests.includes(m[1]) && moves.some((x) => x.to === path.join(dir, m[1], 'request.md'))) plan(full, path.join(dir, m[1], 'part-' + m[2] + '.md'));
    else skipped.push(e.name + ': its request "' + m[1] + '.md" is not being moved');
  } else if (e.isFile() && !/\.md$/i.test(e.name)) {
    const base = e.name;
    const owners = requests.filter((r) => base.startsWith(r) && /^[.\-_ ]/.test(base.slice(r.length)) && moves.some((x) => x.to === path.join(dir, r, 'request.md')));
    owners.sort((a, b) => b.length - a.length);
    if (owners.length) plan(full, path.join(dir, owners[0], 'attachments', e.name));
    else skipped.push(e.name + ': no request name matches it');
  } else if (e.isDirectory() && /-attachments$/i.test(e.name)) {
    skipped.push(e.name + '/: no request "' + e.name.replace(/-attachments$/i, '') + '.md" next to it');
  }
}

for (const m of moves) {
  if (fs.existsSync(m.to)) {
    skipped.push(path.relative(dir, m.from) + ': the target already exists');
    m.skip = true;
  }
}

console.log((apply ? 'APPLY' : 'DRY RUN') + ' in ' + dir);
let done = 0;
for (const m of moves) {
  if (m.skip) continue;
  console.log('move: ' + path.relative(dir, m.from) + '  ->  ' + path.relative(dir, m.to));
  if (apply) {
    fs.mkdirSync(path.dirname(m.to), { recursive: true });
    fs.renameSync(m.from, m.to);
  }
  done++;
}
for (const s of skipped) console.log('left alone: ' + s);
console.log(done + ' move(s)' + (apply ? ' done' : ' planned (nothing changed; run again with --apply)') + ', ' + skipped.length + ' left alone');
