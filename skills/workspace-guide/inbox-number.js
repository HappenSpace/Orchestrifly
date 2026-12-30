#!/usr/bin/env node
'use strict';
// Inbox numbers (INB001, INB002, ...). No AI, the standard library only.
//   node inbox-number.js next    <work-items folder> [--count N]   print the next number(s) and keep _counters.json
//   node inbox-number.js resolve <work-items folder> <INB015|15>   print the request folder, its type, and the item that started it
//   node inbox-number.js number  <work-items folder> [--apply]     number older requests that no item has started (dry run without --apply)
// One counter "INB" in _counters.json, shared by all types: the larger of the counter and the highest INB number found in
// the inbox folders, plus 1. Never overwrites, never edits a request, never touches a folder under _items.
// Exit 0: done. Exit 1: refused (the message says why). Exit 2: wrong usage.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};
const lstat = (p) => {
  try {
    return fs.lstatSync(p);
  } catch (e) {
    return null;
  }
};
const isRealDir = (p) => {
  const s = lstat(p);
  return !!s && s.isDirectory() && !s.isSymbolicLink();
};
const fmt = (n) => 'INB' + String(n).padStart(3, '0');
const INB_NAME = /^INB(\d+)(?:-|$)/i;
const skipName = (n) => n.startsWith('_') || n.startsWith('.');

function workItems(arg) {
  const wi = path.resolve(arg || '');
  if (!arg || !isRealDir(wi) || path.basename(wi) !== 'work-items') refuse('the work-items folder of a project is needed (a folder named work-items, not a link)');
  if (!isRealDir(path.join(wi, '_inbox'))) refuse('the work-items folder has no _inbox folder');
  return wi;
}

// every entry (folder or older flat file) of every type folder of the inbox: { type, name, full, isDir }
function inboxEntries(wi) {
  const out = [];
  const inbox = path.join(wi, '_inbox');
  for (const t of fs.readdirSync(inbox)) {
    if (skipName(t) || !isRealDir(path.join(inbox, t))) continue;
    for (const e of fs.readdirSync(path.join(inbox, t))) {
      if (skipName(e)) continue;
      const full = path.join(inbox, t, e);
      const s = lstat(full);
      if (!s || s.isSymbolicLink()) continue;
      out.push({ type: t, name: e, full, isDir: s.isDirectory() });
    }
  }
  return out;
}

function readCounters(wi) {
  const f = path.join(wi, '_counters.json');
  const s = lstat(f);
  if (!s) return {};
  if (!s.isFile() || s.isSymbolicLink()) refuse('_counters.json is not a plain file');
  try {
    const o = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('x');
    return o;
  } catch (e) {
    refuse('_counters.json cannot be read as JSON; nothing was changed');
  }
}

function scanMax(wi) {
  let max = 0;
  for (const e of inboxEntries(wi)) {
    const m = e.name.match(INB_NAME);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

// the next n numbers, without writing anything
function peek(wi, n) {
  const c = readCounters(wi);
  const base = Math.max(Number(c.INB) || 0, scanMax(wi));
  return Array.from({ length: n }, (_, i) => base + 1 + i);
}

// keep the counter at last (call after the folders exist)
function commit(wi, last) {
  const c = readCounters(wi);
  c.INB = Math.max(Number(c.INB) || 0, last);
  const body = '{ ' + Object.keys(c).map((k) => JSON.stringify(k) + ': ' + JSON.stringify(c[k])).join(', ') + ' }\n';
  const f = path.join(wi, '_counters.json');
  const tmp = f + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, body, { flag: 'wx' });
  fs.renameSync(tmp, f);
}

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// items that already started: { number, folder, text } from every STATUS.md under _items
function startedItems(wi) {
  const out = [];
  const items = path.join(wi, '_items');
  if (!isRealDir(items)) return out;
  for (const t of fs.readdirSync(items)) {
    const td = path.join(items, t);
    if (skipName(t) || !isRealDir(td)) continue;
    for (const i of fs.readdirSync(td)) {
      const st = path.join(td, i, 'STATUS.md');
      const s = lstat(st);
      if (!s || !s.isFile()) continue;
      const m = i.match(/^([A-Za-z]+\d+)/);
      out.push({ number: m ? m[1] : i, folder: path.join(td, i), text: fs.readFileSync(st, 'utf8') });
    }
  }
  return out;
}

// the item that started this inbox request folder (by the recorded INB number or name, or by the hash of request.md), or null
function startedBy(entry, started) {
  const req = path.join(entry.full, 'request.md');
  const hash = entry.isDir && lstat(req) && lstat(req).isFile() ? sha(req) : null;
  const inb = entry.name.match(INB_NAME);
  for (const it of started) {
    if (hash && it.text.toLowerCase().includes(hash)) return it.number;
    if (inb && new RegExp('\\bINB0*' + Number(inb[1]) + '\\b', 'i').test(it.text)) return it.number;
    const recorded = it.text.split('\n').filter((l) => /source file|inbox/i.test(l)).join('\n');
    if (recorded.includes(entry.name)) return it.number;
  }
  return null;
}

function resolve(wi, arg) {
  const m = String(arg || '').match(/^(?:INB)?0*(\d+)$/i);
  if (!m) refuse('give an inbox number such as INB015');
  const n = Number(m[1]);
  const hits = inboxEntries(wi).filter((e) => {
    const x = e.name.match(INB_NAME);
    return x && Number(x[1]) === n;
  });
  if (hits.length === 0) return { found: false, number: fmt(n) };
  if (hits.length > 1) refuse(fmt(n) + ' exists more than once (' + hits.map((h) => h.type + '/' + h.name).join(', ') + '); rename one');
  const e = hits[0];
  const by = startedBy(e, startedItems(wi));
  return {
    found: true,
    number: fmt(n),
    type: e.type,
    folder: e.full,
    request: e.isDir ? path.join(e.full, 'request.md') : e.full,
    started: !!by,
    item: by,
  };
}

function numberOlder(wi, apply) {
  const started = startedItems(wi);
  const todo = [];
  const skipped = [];
  for (const e of inboxEntries(wi)) {
    if (INB_NAME.test(e.name)) continue;
    if (!e.isDir) {
      skipped.push({ type: e.type, name: e.name, why: 'an older flat file: tidy it into a folder first' });
      continue;
    }
    const req = path.join(e.full, 'request.md');
    const rs = lstat(req);
    if (!rs || !rs.isFile()) {
      skipped.push({ type: e.type, name: e.name, why: 'no request.md' });
      continue;
    }
    const by = startedBy(e, started);
    if (by) {
      skipped.push({ type: e.type, name: e.name, why: 'already started as ' + by + ' (its folder keeps its name)' });
      continue;
    }
    todo.push({ e, when: rs.birthtimeMs && rs.birthtimeMs > 0 ? rs.birthtimeMs : rs.mtimeMs });
  }
  todo.sort((a, b) => a.when - b.when || a.e.name.localeCompare(b.e.name));
  const nums = peek(wi, todo.length);
  const plan = todo.map((t, i) => ({
    type: t.e.type,
    from: t.e.name,
    to: fmt(nums[i]) + '-' + t.e.name,
    created: new Date(t.when).toISOString().slice(0, 16).replace('T', ' '),
    full: t.e.full,
  }));
  for (const p of plan) {
    if (lstat(path.join(path.dirname(p.full), p.to))) refuse('the target ' + p.type + '/' + p.to + ' already exists; nothing was changed');
  }
  if (apply && plan.length) {
    for (const p of plan) fs.renameSync(p.full, path.join(path.dirname(p.full), p.to));
    commit(wi, nums[nums.length - 1]);
  }
  return { applied: !!apply, plan: plan.map(({ full, ...rest }) => rest), skipped };
}

module.exports = { fmt, peek, commit, scanMax, resolve, numberOlder, Refuse };

if (require.main === module) {
  try {
    const argv = process.argv.slice(2);
    const [action, wiArg, third] = argv;
    if (!['next', 'resolve', 'number'].includes(action)) {
      process.stderr.write('usage: node inbox-number.js next|resolve|number <work-items folder> [INB015] [--count N] [--apply]\n');
      process.exit(2);
    }
    const wi = workItems(wiArg);
    if (action === 'next') {
      const i = argv.indexOf('--count');
      const count = i > -1 ? Number(argv[i + 1]) : 1;
      if (!Number.isInteger(count) || count < 1 || count > 200) refuse('--count must be a whole number from 1 to 200');
      const nums = peek(wi, count);
      commit(wi, nums[nums.length - 1]);
      process.stdout.write(nums.map(fmt).join('\n') + '\n');
    } else if (action === 'resolve') {
      process.stdout.write(JSON.stringify(resolve(wi, third)) + '\n');
    } else {
      process.stdout.write(JSON.stringify(numberOlder(wi, argv.includes('--apply'))) + '\n');
    }
  } catch (e) {
    if (e instanceof Refuse) {
      process.stderr.write('inbox-number: ' + e.message + '\n');
      process.exit(1);
    }
    process.stderr.write('inbox-number: unexpected error, nothing was changed (' + e.message + ')\n');
    process.exit(1);
  }
}
