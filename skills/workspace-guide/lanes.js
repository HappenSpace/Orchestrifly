#!/usr/bin/env node
'use strict';
// My lanes: a way of working that the user names and saves, made only from the stages that exist. No AI, no network.
//   node lanes.js list   <work-items folder>
//   node lanes.js get    <work-items folder> <name or prefix>
//   node lanes.js check  <work-items folder> --name <text> --prefix <ABC> --kind change|problem|question --stages <plan,design,...>
//   node lanes.js save   <the same as check> [--replace]     --replace changes a saved lane with the same name (its prefix stays)
//   node lanes.js remove <work-items folder> <name or prefix>   only the saved lane; its items and folders stay
// Stages: plan, design, develop, build, review, test, deploy. kind: change starts with the requirement (runs like a CR),
// problem with the problem statement (like a Bug), question with the answer (like a Query; plan only).
// They are saved in <work-items>/my-lanes.json. Prints one JSON line. "warnings" say what is lost without a stage; "rows" say
// how the stages that are not in the lane are written in STATUS.md.
// Exit 0: done. Exit 1: refused (the message says why; nothing was changed). Exit 2: wrong usage.

const fs = require('fs');
const path = require('path');

const STAGES = ['plan', 'design', 'develop', 'build', 'review', 'test', 'deploy'];
const KINDS = { change: 'CR', problem: 'Fix', question: 'Query' };
// the types, prefixes and shortcut words of the plugin itself
const TAKEN_PREFIX = ['CR', 'BUG', 'DEF', 'QRY', 'ADH', 'DIS', 'PEN', 'TST', 'PRR', 'DSN', 'INB'];
const TAKEN_NAME = ['cr', 'bug', 'defect', 'query', 'adhoc', 'ad-hoc', 'ui', 'discussion', 'security', 'test', 'prreview', 'design', 'requirement', 'lane', 'review', 'handover', 'help', 'incident', 'architect', 'understand', 'followups', 'discuss', 'plan', 'develop', 'build', 'deploy', 'feasibility'];
const LOST = {
  build: 'nothing runs the build and the existing tests for you',
  review: 'no independent check of the code and no security check',
  test: 'the tests of the new code are owed',
};

const stop = (code, m) => {
  process.stderr.write('lanes: ' + m + '\n');
  process.exit(code);
};
const refuse = (m) => stop(1, m);
const lstat = (p) => {
  try {
    return fs.lstatSync(p);
  } catch (e) {
    return null;
  }
};
const isDir = (p) => {
  const s = lstat(p);
  return !!s && s.isDirectory() && !s.isSymbolicLink();
};
const low = (s) => String(s).toLowerCase();

const [action, wiArg, ...rest] = process.argv.slice(2);
if (!['list', 'get', 'check', 'save', 'remove'].includes(action) || !wiArg) stop(2, 'usage: lanes.js list|get|check|save|remove <work-items folder> ... (see the top of the script)');
const wi = path.resolve(wiArg);
if (!isDir(wi) || path.basename(wi) !== 'work-items') refuse('the work-items folder of a project is needed');
const file = path.join(wi, 'my-lanes.json');

function load() {
  const s = lstat(file);
  if (!s) return [];
  if (!s.isFile() || s.isSymbolicLink()) refuse('my-lanes.json is not a plain file; nothing was changed');
  try {
    const o = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (o && Array.isArray(o.lanes)) return o.lanes.filter((l) => l && typeof l === 'object');
  } catch (e) {
    // refused below
  }
  return refuse('my-lanes.json cannot be read; nothing was changed');
}
function save(lanes) {
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, lanes }, null, 2) + '\n', { flag: 'wx' });
  fs.renameSync(tmp, file);
}

// the types and prefixes of the project's own profile
function profileTypes() {
  const f = path.join(wi, '..', 'profile', 'project-profile.md');
  const s = lstat(f);
  if (!s || !s.isFile()) return [];
  return [...fs.readFileSync(f, 'utf8').matchAll(/^- ([^|\r\n]+?)\s*\|\s*prefix\s+([A-Za-z]+)/gm)].map((m) => ({ name: m[1], prefix: m[2].toUpperCase() }));
}

// Is this a lane that can work? Returns the lane with its warnings, or refuses. Also used for what was saved, because the file
// can be edited by hand.
function lane(o) {
  const name = String(o.name || '').replace(/\s+/g, ' ').trim();
  const prefix = String(o.prefix || '').trim().toUpperCase();
  const asked = (Array.isArray(o.stages) ? o.stages : String(o.stages || '').split(',')).map((s) => low(s).trim()).filter(Boolean);
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{1,39}$/u.test(name) || /[ -]$/.test(name)) refuse('the name must have 2 to 40 letters, digits, spaces or hyphens');
  if (TAKEN_NAME.includes(low(name)) || /^[a-z]+\d+$/i.test(name)) refuse('"' + name + '" is a word the plugin uses already; choose another name');
  if (!/^[A-Z]{2,6}$/.test(prefix)) refuse('the prefix must have 2 to 6 letters, for example SUP');
  if (!KINDS[o.kind]) refuse('the kind must be change, problem or question');
  const wrong = asked.filter((s) => !STAGES.includes(s));
  if (wrong.length) refuse('there is no stage "' + wrong[0] + '"; the stages are ' + STAGES.join(', '));
  const stages = STAGES.filter((s) => asked.includes(s));
  const has = (s) => stages.includes(s);
  if (!has('plan')) refuse('every lane starts with plan: the other stages work from it');
  if (o.kind === 'question' && stages.length > 1) refuse('a question ends with its answer; for more stages choose the kind change or problem');
  if (has('develop') && o.kind === 'change' && !has('design')) refuse('development needs the design and plan; add design');
  for (const s of ['build', 'review', 'deploy']) if (has(s) && !has('develop')) refuse(s + ' needs the development; add develop');
  const warnings = [];
  if (has('develop')) {
    for (const s of ['build', 'review', 'test']) if (!has(s)) warnings.push(s + ': ' + LOST[s]);
    if (!has('design')) warnings.push('design: only a small fix fits this lane; for a bigger one the plugin asks');
  } else if (has('test')) warnings.push('test: only the test cases are written; there is nothing to run them on');
  // without development nothing is marked as skipped, so that somebody can go on with the item later
  const last = Math.max(...stages.map((s) => STAGES.indexOf(s)));
  const out = STAGES.filter((s) => !has(s));
  const skipped = has('develop') ? out.filter((s) => s !== 'test' && STAGES.indexOf(s) < last) : [];
  const owed = has('develop') && !has('test');
  return { name, prefix, kind: o.kind, stages, runsLike: KINDS[o.kind], folder: name, warnings, rows: { skipped, owed: owed ? ['test'] : [], notStarted: out.filter((s) => !skipped.includes(s) && !(owed && s === 'test')) } };
}
const find = (lanes, q) => lanes.find((l) => low(l.name) === low(q)) || lanes.find((l) => low(l.prefix) === low(q));
const print = (o) => process.stdout.write(JSON.stringify(o) + '\n');

if (action === 'list') print({ lanes: load().map(lane) });
else if (action === 'get' || action === 'remove') {
  const lanes = load();
  const l = find(lanes, rest.join(' ').trim());
  if (!l) refuse('there is no saved lane "' + rest.join(' ').slice(0, 60) + '"');
  if (action === 'get') print(lane(l));
  else {
    save(lanes.filter((x) => x !== l));
    print({ removed: l.name });
  }
} else {
  const o = {};
  let replace = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--replace' && action === 'save') replace = true;
    else if (/^--(name|prefix|kind|stages)$/.test(rest[i]) && rest[i + 1] !== undefined) {
      const k = rest[i].slice(2);
      o[k] = rest[++i];
    } else stop(2, 'unknown or empty option: ' + rest[i]);
  }
  const l = lane(o);
  const lanes = load();
  const old = lanes.find((x) => low(x.name) === low(l.name));
  if (old && !replace) refuse('a lane with this name is saved already' + (action === 'save' ? ' (--replace changes it)' : ''));
  if (old && low(old.prefix) !== low(l.prefix)) refuse('the prefix of a saved lane stays: ' + old.prefix);
  const others = lanes.filter((x) => x !== old);
  const types = profileTypes();
  if (TAKEN_PREFIX.includes(l.prefix) || types.some((t) => t.prefix === l.prefix) || others.some((x) => low(x.prefix) === low(l.prefix))) refuse('the prefix ' + l.prefix + ' is used already; choose another one');
  if (types.some((t) => low(t.name) === low(l.name))) refuse('"' + l.name + '" is a type of this project already; choose another name');
  if (!old) {
    // numbers or a folder from an earlier lane or type would be mixed up with the new ones
    for (const d of ['_items', '_inbox']) {
      if (!isDir(path.join(wi, d))) continue;
      for (const t of fs.readdirSync(path.join(wi, d))) {
        if (low(t) === low(l.name)) refuse('the folder ' + d + '/' + t + ' exists already; choose another name');
        if (d === '_items' && isDir(path.join(wi, d, t)) && fs.readdirSync(path.join(wi, d, t)).some((i) => new RegExp('^' + l.prefix + '\\d').test(i))) refuse('items with the prefix ' + l.prefix + ' exist already; choose another one');
      }
    }
  }
  if (action === 'save') save(others.concat([{ name: old ? old.name : l.name, prefix: l.prefix, kind: l.kind, stages: l.stages }]));
  print(Object.assign({ saved: action === 'save' }, l));
}
