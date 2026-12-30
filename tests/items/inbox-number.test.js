'use strict';
// Tests for inbox-number.js (INB001, INB002, ...). Run:  node tests/items/inbox-number.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(root, 'skills', 'workspace-guide', 'inbox-number.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-inb-'));

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 500)));
}
const run = (...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
};
const put = (f, t) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, t);
};
const get = (f) => fs.readFileSync(f, 'utf8');
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const names = (d) => (fs.existsSync(d) ? fs.readdirSync(d).sort() : []);

function fresh(tag) {
  const wi = path.join(base, tag, 'work-items');
  for (const t of ['CR', 'Bug', 'Query']) fs.mkdirSync(path.join(wi, '_inbox', t), { recursive: true });
  fs.mkdirSync(path.join(wi, '_items', 'CR'), { recursive: true });
  return wi;
}

// ---- next
let wi = fresh('a');
put(path.join(wi, '_counters.json'), '{ "CR": 4, "BUG": 1, "INB": 0 }\n');
let r = run('next', wi);
check('next: the first number is INB001 and the counter is kept, other counters unchanged', r.code === 0 && r.out.trim() === 'INB001' && /"INB": 1/.test(get(path.join(wi, '_counters.json'))) && /"CR": 4/.test(get(path.join(wi, '_counters.json'))), r.out + r.err);
r = run('next', wi, '--count', '3');
check('next --count 3 gives three numbers in order', r.code === 0 && r.out.trim().split('\n').join() === 'INB002,INB003,INB004', r.out + r.err);
fs.mkdirSync(path.join(wi, '_inbox', 'CR', 'INB010-Manual one'));
r = run('next', wi);
check('next: the highest number found in the inbox wins when it is higher than the counter', r.out.trim() === 'INB011', r.out + r.err);
check('next: numbers are shared by all types (the sequence shows the order of arrival)', run('next', wi).out.trim() === 'INB012', '');

wi = fresh('b');
r = run('next', wi);
check('next: a missing _counters.json is created with only the INB counter', r.code === 0 && r.out.trim() === 'INB001' && get(path.join(wi, '_counters.json')).trim() === '{ "INB": 1 }', r.out + r.err);

wi = fresh('c');
put(path.join(wi, '_counters.json'), 'not json');
r = run('next', wi);
check('next: a _counters.json that is not JSON is refused and left alone', r.code === 1 && /cannot be read as JSON/.test(r.err) && get(path.join(wi, '_counters.json')) === 'not json', r.err);

r = run('next', path.join(base, 'a'));
check('next: a folder that is not named work-items is refused', r.code === 1 && /work-items/.test(r.err), r.err);
fs.mkdirSync(path.join(base, 'd', 'work-items'), { recursive: true });
r = run('next', path.join(base, 'd', 'work-items'));
check('next: a work-items folder without _inbox is refused', r.code === 1 && /_inbox/.test(r.err), r.err);
check('usage: an unknown action exits with 2', run('bogus', wi).code === 2, '');
check('next: a count of 0 is refused', run('next', wi, '--count', '0').code === 1, '');

// ---- resolve
wi = fresh('e');
const reqText = '# Sign-up\n\nThe user words.\n';
put(path.join(wi, '_inbox', 'CR', 'INB015-Sign-up', 'request.md'), reqText);
r = run('resolve', wi, 'INB015');
let j = r.out ? JSON.parse(r.out) : {};
check('resolve: finds the request folder, its type and says it has not started', r.code === 0 && j.found && j.type === 'CR' && j.started === false && j.item === null && /INB015-Sign-up/.test(j.folder) && /request\.md$/.test(j.request), r.out + r.err);
check('resolve: "15" and "015" mean INB015', JSON.parse(run('resolve', wi, '15').out).found && JSON.parse(run('resolve', wi, '015').out).found, '');
r = run('resolve', wi, 'INB099');
check('resolve: a number that does not exist says found false', r.code === 0 && JSON.parse(r.out).found === false, r.out + r.err);
check('resolve: text that is not a number is refused', run('resolve', wi, 'CR015').code === 1, '');
put(path.join(wi, '_items', 'CR', 'CR014-Sign-up', 'STATUS.md'), '# STATUS\n- Source file: INB015-Sign-up (inbox folder), SHA-256 ' + sha(reqText) + '\n');
j = JSON.parse(run('resolve', wi, 'INB015').out);
check('resolve: an item that recorded the request (hash or INB number) is named, so INB015 shows as started as CR014', j.started === true && j.item === 'CR014', JSON.stringify(j));
put(path.join(wi, '_inbox', 'Bug', 'INB015-Other', 'request.md'), 'x');
r = run('resolve', wi, 'INB015');
check('resolve: the same number twice is refused', r.code === 1 && /more than once/.test(r.err), r.err);

// ---- number (older requests)
wi = fresh('f');
for (const t of ['Gamma', 'Alpha', 'Beta']) {
  put(path.join(wi, '_inbox', 'CR', t, 'request.md'), '# ' + t + '\n\nwords of ' + t + '\n');
  sleep(40);
}
put(path.join(wi, '_inbox', 'CR', 'Started one', 'request.md'), '# Started one\n');
put(path.join(wi, '_items', 'CR', 'CR001-Started one', 'STATUS.md'), '# STATUS\n- Source file: request.md (inbox folder "Started one")\n');
put(path.join(wi, '_inbox', 'CR', 'flat.md'), '# flat\n');
fs.mkdirSync(path.join(wi, '_inbox', 'CR', 'No request here'));
put(path.join(wi, '_inbox', 'Bug', 'Lone bug', 'request.md'), '# Lone bug\n');
const before = JSON.stringify([names(path.join(wi, '_inbox', 'CR')), names(path.join(wi, '_inbox', 'Bug'))]);
r = run('number', wi);
j = r.out ? JSON.parse(r.out) : {};
check('number: a dry run lists the numbers in the order of creation and changes nothing', r.code === 0 && j.applied === false && j.plan.map((p) => p.to).join('|') === 'INB001-Gamma|INB002-Alpha|INB003-Beta|INB004-Lone bug' && JSON.stringify([names(path.join(wi, '_inbox', 'CR')), names(path.join(wi, '_inbox', 'Bug'))]) === before && !fs.existsSync(path.join(wi, '_counters.json')), r.out + r.err);
check('number: a started request, an older flat file and a folder without request.md are skipped with the reason', ['Started one', 'flat.md', 'No request here'].every((n) => j.skipped.some((s) => s.name === n)) && j.skipped.find((s) => s.name === 'Started one').why.includes('CR001'), JSON.stringify(j.skipped));
r = run('number', wi, '--apply');
j = r.out ? JSON.parse(r.out) : {};
check('number --apply renames only the not started folders and keeps the counter', r.code === 0 && j.applied === true && names(path.join(wi, '_inbox', 'CR')).join('|') === 'INB001-Gamma|INB002-Alpha|INB003-Beta|No request here|Started one|flat.md' && names(path.join(wi, '_inbox', 'Bug')).join('|') === 'INB004-Lone bug' && /"INB": 4/.test(get(path.join(wi, '_counters.json'))), r.out + r.err + names(path.join(wi, '_inbox', 'CR')).join('|'));
check('number --apply: the request text is untouched', get(path.join(wi, '_inbox', 'CR', 'INB002-Alpha', 'request.md')) === '# Alpha\n\nwords of Alpha\n', '');
check('number: a second run finds nothing to number', JSON.parse(run('number', wi, '--apply').out).plan.length === 0, '');
check('number: the started item folder under _items is untouched', names(path.join(wi, '_items', 'CR')).join() === 'CR001-Started one', '');
put(path.join(wi, '_inbox', 'CR', 'Delta', 'request.md'), '# Delta\n');
check('number: new numbers continue after the highest one', JSON.parse(run('number', wi).out).plan[0].to === 'INB005-Delta', '');

// ---- source
const src = get(script);
check('source: no network and no program is started', !/child_process|https?:\/\/|\bfetch\(|require\('net'\)|require\('http/.test(src));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
try {
  fs.rmSync(base, { recursive: true, force: true });
} catch (e) {
  // leave the folder if it cannot be removed
}
process.exit(failed ? 1 : 0);
