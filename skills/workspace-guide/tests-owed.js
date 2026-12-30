'use strict';
// The "tests owed" list of a project: <work-items>/TESTS_OWED.md. Only this script writes the file.
// An item whose automated tests were not written inside the item is added here; a Test item (TST) that
// writes them closes the row. Nothing else is read or written.
//
//   node tests-owed.js add   "<item folder>"                      add (or refresh) the row of that item
//   node tests-owed.js list  "<work-items folder>"                JSON: the open rows
//   node tests-owed.js count "<work-items folder>"                "<n> items owe tests" and "propose: yes|no" (yes from 3)
//   node tests-owed.js close "<work-items folder>" <ID>... --by <TST id>   mark rows as covered
//
// The item folder is <work-items>/_items/<Type>/<Prefix><nnn>-<Title>. The requirement numbers (R1, R2, ...)
// are read from 01-requirement.md of the item; when the file is missing the row says "see the request".
// Exit codes: 0 done, 1 wrong call or a missing folder, 2 an ID to close is not an open row (nothing is changed).

const fs = require('fs');
const path = require('path');

const FILE = 'TESTS_OWED.md';
const PROPOSE_FROM = 3;
const HEAD = [
  '# Tests owed',
  '',
  'Items whose automated tests are not written yet. Written by the plugin (tests-owed.js); do not edit by hand.',
  'A Test item (TST) writes the tests and closes the rows.',
  '',
  '| Item | Title | Requirements without an automated test | Owed since | Covered by |',
  '|---|---|---|---|---|',
];

function fail(code, msg) {
  console.error(msg);
  process.exit(code);
}
const today = () => new Date().toISOString().slice(0, 10);
const cell = (t) => String(t).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

function load(wi) {
  const f = path.join(wi, FILE);
  if (!fs.existsSync(f)) return [];
  const rows = [];
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\|\s*([A-Z]+\d+)\s*\|(.*)\|(.*)\|(.*)\|(.*)\|\s*$/);
    if (m) rows.push({ id: m[1], title: m[2].trim(), reqs: m[3].trim(), since: m[4].trim(), by: m[5].trim() });
  }
  return rows;
}
function save(wi, rows) {
  const lines = HEAD.concat(rows.map((r) => `| ${r.id} | ${r.title} | ${r.reqs} | ${r.since} | ${r.by} |`));
  const f = path.join(wi, FILE);
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, lines.join('\n') + '\n');
  fs.renameSync(tmp, f);
}
const open = (rows) => rows.filter((r) => r.by === '-' || r.by === '');
function needDir(d, what) {
  if (!d || !fs.existsSync(d) || !fs.statSync(d).isDirectory()) fail(1, `tests-owed: ${what} not found: ${d || '(missing)'}`);
  return path.resolve(d);
}
function report(rows) {
  const n = open(rows).length;
  console.log(`${n} item${n === 1 ? '' : 's'} owe tests`);
  console.log(`propose: ${n >= PROPOSE_FROM ? 'yes' : 'no'}`);
}

const [action, first, ...rest] = process.argv.slice(2);

if (action === 'add') {
  const item = needDir(first, 'item folder');
  const wi = path.resolve(item, '..', '..', '..');
  if (path.basename(path.resolve(item, '..', '..')) !== '_items') fail(1, 'tests-owed: not an item folder (expected <work-items>/_items/<Type>/<item>): ' + item);
  const name = path.basename(item);
  const m = name.match(/^([A-Z]+\d+)-(.*)$/);
  if (!m) fail(1, 'tests-owed: the folder name has no item number: ' + name);
  let reqs = 'see the request';
  const reqFile = path.join(item, '01-requirement.md');
  if (fs.existsSync(reqFile)) {
    const ids = [...new Set(fs.readFileSync(reqFile, 'utf8').match(/\bR\d+\b/g) || [])];
    ids.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    if (ids.length) reqs = ids.join(', ');
  }
  const rows = load(wi);
  const old = rows.find((r) => r.id === m[1]);
  if (old) {
    old.title = cell(m[2]);
    old.reqs = reqs;
    if (old.by !== '-' && old.by !== '') {
      old.by = '-';
      old.since = today();
    }
  } else rows.push({ id: m[1], title: cell(m[2]), reqs, since: today(), by: '-' });
  save(wi, rows);
  console.log(`${old ? 'updated' : 'added'}: ${m[1]} (${reqs})`);
  report(rows);
} else if (action === 'list' || action === 'count') {
  const rows = load(needDir(first, 'work-items folder'));
  if (action === 'list') console.log(JSON.stringify(open(rows), null, 2));
  else report(rows);
} else if (action === 'close') {
  const wi = needDir(first, 'work-items folder');
  const byAt = rest.indexOf('--by');
  const by = byAt >= 0 ? rest[byAt + 1] : '';
  const ids = rest.filter((a, i) => byAt < 0 || (i !== byAt && i !== byAt + 1));
  if (!by || !/^[A-Z]+\d+$/.test(by) || !ids.length) fail(1, 'tests-owed: use  close "<work-items folder>" <ID>... --by <TST id>');
  const rows = load(wi);
  const missing = ids.filter((id) => !open(rows).some((r) => r.id === id));
  if (missing.length) fail(2, 'tests-owed: not an open row, nothing changed: ' + missing.join(', '));
  for (const r of rows) if (ids.includes(r.id)) r.by = `${by} (${today()})`;
  save(wi, rows);
  console.log('covered by ' + by + ': ' + ids.join(', '));
  report(rows);
} else {
  fail(1, 'tests-owed: use add | list | count | close (see the top of this file)');
}
