'use strict';
// Tests for skills/workspace-guide/discussion-items.js (the table of proposed items, and the inbox requests made from it).
// Run:  node tests/items/discussion-items.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'discussion-items.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-disc-'));
const env = Object.assign({}, process.env, { ORCHESTRIFLY_REGISTRY: path.join(base, 'no-registry.json') });
delete env.CLAUDE_PROJECT_DIR;
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 600)));
}
const run = (...args) => {
  const r = spawnSync('node', [script, ...args], { encoding: 'utf8', env });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch (e) {
    json = null;
  }
  return { code: r.status, json, err: r.stderr, out: r.stdout };
};
const put = (f, t) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, t);
};
const get = (f) => fs.readFileSync(f, 'utf8');
const listAll = (dir) => {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(p);
    }
  })(dir);
  return out.sort();
};

// a workspace with one project; its work-items folder has the inbox type folders
const ws = path.join(base, 'ws');
const wi = path.join(ws, 'Orchestrifly', 'projects', 'Shop', 'work-items');
for (const t of ['CR', 'Bug', 'Defect', 'Query', 'AdHoc']) fs.mkdirSync(path.join(wi, '_inbox', t), { recursive: true });
put(path.join(ws, 'Orchestrifly', 'workspace.json'), JSON.stringify({ version: 1, projects: [{ name: 'Shop', folder: path.join(ws, 'Shop'), workItems: wi, codeFolders: [] }] }));

const HEAD = '| # | Type | Title | Scope | Order | Depends on |\n|---|---|---|---|---|---|\n';
const table = (rows) => HEAD + rows.join('\n') + '\n';
const GOOD_ROWS = [
  '| 1 | CR | Separate login service | A new service that answers login requests | 1 | - |',
  '| 2 | CR | Move the login screen | The screen calls the new service | 2 | 1 |',
  '| 3 | Decision only | Keep the database as it is | No change to the database | 3 | - |',
  '| 4 | Query | Check login load | Measure how many logins per minute the old code handles | 1 | - |',
];
const doc = (rows, extra) => '# Discussion\n\n## Context\nWe want a separate login service.\n\n## Decisions\n- 2026-10-28: the login moves to its own service.\n- 2026-10-28: the database stays.\n\n## Proposed items\n' + table(rows || GOOD_ROWS) + (extra || '');
// the numbered inbox folder (INB<nnn>-<title>) of a title in a type folder, or a path that does not exist
const findAll = (type, title) => {
  const d = path.join(wi, '_inbox', type);
  return fs.existsSync(d) ? fs.readdirSync(d).filter((x) => /^INB\d+-/.test(x) && x.slice(x.indexOf('-') + 1) === title).map((x) => path.join(d, x)) : [];
};
const find = (type, title) => findAll(type, title)[0] || path.join(wi, '_inbox', type, '(none) ' + title);
let n = 0;
const discussion = (text) => {
  n++;
  const f = path.join(ws, 'Orchestrifly', 'projects', 'Shop', 'work-items', '_items', 'Discussion', 'DIS00' + n + '-Move login', 'DISCUSSION.md');
  put(f, text);
  return f;
};

// ---- check
let f = discussion(doc());
let r = run('check', f);
check('check: a good table passes (3 items and 1 decision only)', r.code === 0 && r.json.ok === true && r.json.items === 3 && r.json.decisionOnly === 1, r.out + r.err);
const bad = (title, text, expected, args) => {
  const ff = discussion(text);
  const x = run('check', ff, ...(args || []));
  check('check finds: ' + title, x.code === 0 && x.json.ok === false && x.json.problems.some((p) => expected.test(p)), x.out + x.err);
};
bad('a section that is missing', '# D\n## Decisions\n- x\n', /"## Proposed items" is missing/);
bad('wrong columns', doc().replace('| # | Type | Title | Scope | Order | Depends on |', '| # | Kind | Name | Scope | Order | Depends on |'), /columns must be/);
bad('a type the project does not map', doc(['| 1 | Epic | A big thing | x | 1 | - |']), /is not one of/);
bad('numbers out of order', doc(['| 2 | CR | Some title | scope | 1 | - |']), /numbers must be 1, 2, 3/);
bad('a title with path characters', doc(['| 1 | CR | Fix ..\\..\\x | scope | 1 | - |']), /no path characters/);
bad('a title that is too long', doc(['| 1 | CR | ' + 'x'.repeat(81) + ' | scope | 1 | - |']), /3 to 80 characters/);
bad('an empty scope', doc(['| 1 | CR | A good title |  | 1 | - |']), /scope is empty/);
bad('a depends-on that points to a later item', doc(['| 1 | CR | First thing | scope | 1 | 2 |', '| 2 | CR | Second thing | scope | 2 | - |']), /earlier items by number/);
bad('a depends-on that points to itself', doc(['| 1 | CR | First thing | scope | 1 | 1 |']), /earlier items by number/);
bad('a pipe inside a cell (too many cells)', doc(['| 1 | CR | A good title | scope | with | pipe | 1 | - |']), /cells instead of 6/);
bad('a secret-looking line', doc(['| 1 | CR | A good title | password = hunter2hunter2 | 1 | - |']), /secret/);
bad('an absolute path', doc(['| 1 | CR | A good title | edit C:\\Users\\x\\code | 1 | - |']), /absolute path/);
bad('more than 12 items', doc(Array.from({ length: 13 }, (_, i) => '| ' + (i + 1) + ' | CR | Item number ' + (i + 1) + ' | scope | ' + (i + 1) + ' | - |')), /more than 12/);
bad('no decisions recorded for real items', doc().replace(/## Decisions[\s\S]*?## Proposed items/, '## Decisions\n\n## Proposed items'), /"## Decisions" is missing or empty/);
r = run('check', f, '--types', 'CR');
check('check: --types limits the allowed types (Query is then not allowed)', r.code === 0 && r.json.ok === false && r.json.problems.some((p) => /"Query" is not one of: CR/.test(p)), r.out + r.err);
r = run('check', path.join(base, 'notes.md'));
check('check: a file that is not named DISCUSSION.md is refused', r.code === 1 && /DISCUSSION\.md/.test(r.err), r.err);

// ---- create
f = discussion(doc());
const wsBefore = JSON.stringify(listAll(ws).map((x) => x + ':' + get(x).length));
r = run('create', f, path.join(ws, 'not-work-items'));
check('create: a folder that is not a work-items folder is refused', r.code === 1 && /work-items folder/.test(r.err), r.err);
const elsewhere = path.join(base, 'elsewhere', 'work-items');
fs.mkdirSync(path.join(elsewhere, '_inbox', 'CR'), { recursive: true });
r = run('create', f, elsewhere);
check('create: a work-items folder that is not registered in a workspace is refused and nothing is written', r.code === 1 && /no Orchestrifly workspace|not registered/.test(r.err) && listAll(path.join(elsewhere, '_inbox')).length === 0, r.err);
r = run('create', f, wi, '--only', '3');
check('create: a "Decision only" row cannot be created', r.code === 1 && /Decision only/.test(r.err) && JSON.stringify(listAll(ws).map((x) => x + ':' + get(x).length)) === wsBefore, r.err);
r = run('create', f, wi, '--only', '9');
check('create: an item that does not exist is refused', r.code === 1 && /item 9/.test(r.err), r.err);
r = run('create', f, wi, '--only', '1,2');
const made = listAll(path.join(wi, '_inbox')).map((x) => path.relative(wi, x).split(path.sep).join('/'));
check('create: only the chosen rows become inbox requests, in the right type folders, and nothing else is written', r.code === 0 && made.join() === '_inbox/CR/INB001-Separate login service/request.md,_inbox/CR/INB002-Move the login screen/request.md', r.out + r.err + made.join());
check('create: the requests are numbered INB001, INB002 in the order of the table and the counter is kept', JSON.parse(get(path.join(wi, '_counters.json'))).INB === 2, get(path.join(wi, '_counters.json')));
const req = get(path.join(wi, '_inbox', 'CR', 'INB002-Move the login screen', 'request.md'));
check('create: a request has the title as its first line, the source, the order, what it depends on, the scope and a copy of the decisions', /^# Move the login screen\n/.test(req) && /Source: Discussion DIS00\d+-Move login \(item 2 of 4\)/.test(req) && /Order: 2/.test(req) && /Depends on: item 1/.test(req) && /## What it should deliver\nThe screen calls the new service/.test(req) && /## Decisions from the discussion\n- 2026-10-28: the login moves/.test(req), req);
check('create: DISCUSSION.md gets one "## Created items" section listing the requests and the decision-only rows', /## Created items\n- 1\. CR: _inbox\/CR\/INB001-Separate login service\/request\.md\n- 2\. CR: _inbox\/CR\/INB002-Move the login screen\/request\.md\n- 3\. Decision only: Keep the database as it is \(no request created\)/.test(get(f)), get(f));
const after1 = JSON.stringify(listAll(wi).map((x) => x + ':' + get(x).length));
r = run('create', f, wi);
check('create: a second run is refused and nothing changes', r.code === 1 && /already has a "## Created items" section/.test(r.err) && JSON.stringify(listAll(wi).map((x) => x + ':' + get(x).length)) === after1, r.err);
// an existing request folder is never overwritten
const g = discussion(doc(['| 1 | CR | Separate login service | Another try | 1 | - |']));
r = run('create', g, wi);
check('create: a request with an earlier title gets its own new number and the earlier request is never overwritten', r.code === 0 && get(path.join(wi, '_inbox', 'CR', 'INB001-Separate login service', 'request.md')).includes('A new service that answers login requests') && findAll('CR', 'Separate login service').length === 2, r.out + r.err);
// a table that does not pass the check is never turned into requests
const notOk = discussion(doc(['| 1 | CR | First thing | scope | 1 | 2 |', '| 2 | CR | Second thing | scope | 2 | - |']));
const before = JSON.stringify(listAll(wi).map((x) => x + ':' + get(x).length));
r = run('create', notOk, wi);
check('create: a table that does not pass the check is refused and nothing is written', r.code === 1 && /did not pass the check/.test(r.err) && JSON.stringify(listAll(wi).map((x) => x + ':' + get(x).length)) === before, r.err);
// the folder of a type is made with its first request, spelled as in the list of types
fs.rmSync(path.join(wi, '_inbox', 'Query'), { recursive: true });
const h = discussion(doc(['| 1 | query | Check login load | measure it | 1 | - |']));
r = run('create', h, wi);
check('create: a missing _inbox/<Type> folder is made with the first request, with the usual spelling', r.code === 0 && fs.readdirSync(path.join(wi, '_inbox')).includes('Query') && !fs.readdirSync(path.join(wi, '_inbox')).includes('query') && /measure it/.test(get(path.join(find('Query', 'Check login load'), 'request.md'))), r.out + r.err);
r = run('create', discussion(doc(['| 1 | .. | Climb out | scope | 1 | - |'])), wi, '--types', '..');
check('create: a type that cannot be a folder name is refused', r.code === 1 && /cannot be a folder name/.test(r.err), r.err);
// Ad-Hoc goes to the AdHoc folder; two items with the same title are refused
const k = discussion(doc(['| 1 | Ad-Hoc | Fix the stuck orders | Find out whether this is an operation | 1 | - |']));
r = run('create', k, wi);
check('create: an Ad-Hoc row goes to the AdHoc folder', r.code === 0 && fs.existsSync(path.join(find('AdHoc', 'Fix the stuck orders'), 'request.md')), r.out + r.err);
const same = discussion(doc(['| 1 | CR | Same title | a | 1 | - |', '| 2 | Bug | Same title | b | 2 | - |']));
r = run('create', same, wi);
check('create: the same title in two different type folders is fine', r.code === 0 && findAll('CR', 'Same title').length === 1 && findAll('Bug', 'Same title').length === 1 && path.basename(find('CR', 'Same title')).slice(0, 6) !== path.basename(find('Bug', 'Same title')).slice(0, 6), r.out + r.err);
const same2 = discussion(doc(['| 1 | CR | Twin title | a | 1 | - |', '| 2 | CR | Twin title | b | 2 | - |']));
r = run('create', same2, wi);
check('create: the same title twice in one type folder gets two different numbers', r.code === 0 && findAll('CR', 'Twin title').length === 2, r.out + r.err);
// a design-only item is a CR whose title starts with "UI - " (the type Design is not used)
const ui = discussion(doc(['| 1 | CR | UI - Login screens | Mock-up of the login screens | 1 | - |', '| 2 | CR | Login screens | Build the screens | 2 | 1 |']));
r = run('create', ui, wi);
const readIf = (p) => (fs.existsSync(p) ? get(p) : '');
const uiReq = readIf(path.join(find('CR', 'UI - Login screens'), 'request.md'));
const devReq = readIf(path.join(find('CR', 'Login screens'), 'request.md'));
check('design: a CR whose title starts with "UI - " goes to the CR folder and its request says "Path: design"', r.code === 0 && /^# UI - Login screens\n/.test(uiReq) && /\nDepends on: nothing\nPath: design\n/.test(uiReq), uiReq + r.err);
check('design: the development CR has no Path line and says what it depends on', devReq !== '' && !/Path:/.test(devReq) && /Depends on: item 1\n\n## What it should deliver/.test(devReq), devReq);
check('design: no Design folder is created in the inbox', !fs.existsSync(path.join(wi, '_inbox', 'Design')), listAll(path.join(wi, '_inbox')).join());
const mid = discussion(doc(['| 1 | CR | Add UI - to the panel | Only the title contains UI - later | 1 | - |']));
r = run('create', mid, wi);
check('design: a title that only contains "UI - " later does not get the Path line', r.code === 0 && !/Path:/.test(readIf(path.join(find('CR', 'Add UI - to the panel'), 'request.md'))) && fs.existsSync(path.join(find('CR', 'Add UI - to the panel'), 'request.md')), r.out + r.err);
bad('the type Design is refused (write the type CR and start the title with "UI - ")', doc(['| 1 | Design | UI - Login screens | Mock-up | 1 | - |']), /the type "Design" is not used any more/);
bad('the type Design is refused even when the profile lists it', doc(['| 1 | Design | UI - Login screens | Mock-up | 1 | - |']), /the type "Design" is not used any more/, ['--types', 'CR,Design']);
// a title in another language keeps its letters
const hi = discussion(doc(['| 1 | CR | लॉगिन सेवा अलग करें | अलग सेवा | 1 | - |']));
r = run('create', hi, wi);
check('create: a title in another language keeps its letters in the folder name', r.code === 0 && fs.existsSync(path.join(find('CR', 'लॉगिन सेवा अलग करें'), 'request.md')), r.out + r.err);

// ---- links (junctions work on Windows without special rights)
const outside = path.join(base, 'outside');
fs.mkdirSync(outside, { recursive: true });
let linked = true;
fs.rmSync(path.join(wi, '_inbox', 'Defect'), { recursive: true, force: true });
try {
  fs.symlinkSync(outside, path.join(wi, '_inbox', 'Defect'), 'junction');
} catch (e) {
  linked = false;
}
if (linked) {
  const lk = discussion(doc(['| 1 | Defect | A defect title | scope | 1 | - |']));
  r = run('create', lk, wi);
  check('create: an _inbox/<Type> folder that is a link is refused and nothing is written outside', r.code === 1 && /is not a folder \(or is a link\)/.test(r.err) && fs.readdirSync(outside).length === 0, r.err);
} else console.log('SKIP link test (this system refused to create a link)');

// ---- the script itself
const src = get(script);
check('source: no network and no program is started', !/child_process|https?:\/\/|\bfetch\(|require\('net'\)|require\('http/.test(src));
check('source: it never deletes or renames; the requests are created with the "wx" flag; the only other write is DISCUSSION.md itself', !/unlinkSync|rmSync|renameSync|copyFile|appendFile/.test(src) && /flag: 'wx'/.test(src) && (src.match(/writeFileSync\(/g) || []).length === 2, String((src.match(/writeFileSync\(/g) || []).length));
r = run('frobnicate', f);
check('an unknown action is refused with the usage line', r.code === 1 && /usage/.test(r.err), r.err);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
