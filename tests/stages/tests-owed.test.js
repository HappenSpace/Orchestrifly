'use strict';
// Tests for tests-owed.js (the "tests owed" list). Run:  node tests/stages/tests-owed.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(root, 'skills', 'workspace-guide', 'tests-owed.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-owed-'));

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
const wi = path.join(base, 'work-items');
const owed = path.join(wi, 'TESTS_OWED.md');
function item(type, name, requirement) {
  const d = path.join(wi, '_items', type, name);
  fs.mkdirSync(d, { recursive: true });
  if (requirement !== undefined) fs.writeFileSync(path.join(d, '01-requirement.md'), requirement);
  return d;
}
const get = () => fs.readFileSync(owed, 'utf8');

const cr1 = item('CR', 'CR001-Export Invoices', '# Requirement\n- R1 export\n- R2 filter\n- R10 paging\n- R2 again\n');
const cr2 = item('CR', 'CR002-Members  and   Roles', '- R1 a\r\n- R3 b\r\n');
const bug = item('Bug', 'BUG007-Wrong total');
const cr4 = item('CR', 'CR004-Audit', '- R1 x\n');

let r = run('count', wi);
check('count without a file: 0 items, no proposal', r.code === 0 && /^0 items owe tests/m.test(r.out) && /propose: no/.test(r.out) && !fs.existsSync(owed), r.out + r.err);

r = run('add', cr1);
check('add writes the row with the requirement numbers in order, each once', r.code === 0 && /added: CR001 \(R1, R2, R10\)/.test(r.out) && /\| CR001 \| Export Invoices \| R1, R2, R10 \| \d{4}-\d\d-\d\d \| - \|/.test(get()), r.out + r.err);
check('the file starts with the heading and the table header', /^# Tests owed\n/.test(get()) && /\| Item \| Title \| Requirements without an automated test \| Owed since \| Covered by \|/.test(get()), get());

r = run('add', cr1);
check('add again updates the row and does not add a second one', r.code === 0 && /updated: CR001/.test(r.out) && (get().match(/\| CR001 \|/g) || []).length === 1, get());

r = run('add', cr2);
check('spaces in the title are tidied', r.code === 0 && /\| CR002 \| Members and Roles \| R1, R3 \|/.test(get()), get());

r = run('add', bug);
check('an item without a requirement file says "see the request"; 3 items propose a Test item', r.code === 0 && /\| BUG007 \| Wrong total \| see the request \|/.test(get()) && /3 items owe tests/.test(r.out) && /propose: yes/.test(r.out), r.out + get());

r = run('list', wi);
let rows = [];
try {
  rows = JSON.parse(r.out);
} catch (e) {
  rows = [];
}
check('list returns the open rows as JSON', r.code === 0 && rows.length === 3 && rows[0].id === 'CR001' && rows[2].id === 'BUG007', r.out);

const before = get();
r = run('close', wi, 'CR001', 'CR009', '--by', 'TST001');
check('close with an unknown ID changes nothing and exits 2', r.code === 2 && /CR009/.test(r.err) && get() === before, r.out + r.err);

r = run('close', wi, 'CR001', 'BUG007', '--by', 'TST001');
check('close marks the rows as covered and keeps them in the file', r.code === 0 && /\| CR001 \|.*\| TST001 \(\d{4}-\d\d-\d\d\) \|/.test(get()) && /\| BUG007 \|.*\| TST001 \(/.test(get()) && /1 item owe tests/.test(r.out) && /propose: no/.test(r.out), r.out + get());

r = run('close', wi, 'CR001', '--by', 'TST002');
check('a covered row cannot be closed twice', r.code === 2 && /\| CR001 \|.*TST001/.test(get()), r.out + r.err);

r = run('add', cr1);
check('adding a covered item again opens it again (new work after the Test item)', r.code === 0 && /\| CR001 \|.*\| - \|/.test(get()) && /2 items owe tests/.test(r.out), r.out + get());

r = run('close', wi, 'CR002');
check('close without --by is refused', r.code === 1 && /\| CR002 \|.*\| - \|/.test(get()), r.out + r.err);

r = run('add', path.join(wi, '_items'));
check('add refuses a folder that is not an item folder', r.code === 1, r.out + r.err);
r = run('add', path.join(wi, 'nothing-here'));
check('add refuses a missing folder', r.code === 1, r.out + r.err);
r = run('frobnicate', wi);
check('an unknown action is refused', r.code === 1, r.out + r.err);

r = run('add', cr4);
const only = fs.readdirSync(wi).sort().join(',');
check('the script writes only TESTS_OWED.md in the work-items folder', only === 'TESTS_OWED.md,_items' && fs.readdirSync(cr4).join(',') === '01-requirement.md', only);

fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
