'use strict';
// Tests for gate.js (the build and test gate as a script) and release-record.js. Run:  node tests/stages/gate.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const gate = path.join(root, 'skills', 'workspace-guide', 'gate.js');
const record = path.join(root, 'skills', 'workspace-guide', 'release-record.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-gate-'));

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 700)));
}
const run = (script, ...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
};
const put = (f, t) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, t);
};
const fwd = (p) => p.replace(/\\/g, '/');

// a code folder with small scripts that stand in for the build, the tests and the lint
const api = path.join(base, 'api');
put(path.join(api, 'ok.js'), "console.log('built fine'); console.log('password=hunter2 in the output');\n");
put(path.join(api, 'bad.js'), "console.error('3 tests failed'); process.exit(2);\n");
put(path.join(api, 'slow.js'), 'setTimeout(() => {}, 20000);\n');
put(path.join(api, 'mark.js'), "require('fs').appendFileSync('runs.txt', process.argv[2] + '\\n');\n");
const web = path.join(base, 'web');
put(path.join(web, 'ok.js'), "console.log('web ok');\n");

function setup(tag, apiLines, withWeb) {
  const item = path.join(base, tag, 'CR001-Demo');
  fs.mkdirSync(item, { recursive: true });
  const profile = path.join(base, tag, 'project-profile.md');
  let text = 'project: Demo\n\ncode_folder: api\n  path: ' + fwd(api) + '\n  role: backend\n' + apiLines.map((l) => '  ' + l + '\n').join('');
  if (withWeb) text += '\ncode_folder: web\n  path: ' + fwd(web) + '\n  build: node ok.js\n  test: NOT CONFIGURED\n';
  text += '\nworkflow: something else\n  build: node never.js\n';
  put(profile, text);
  return { item, profile };
}
const reportOf = (item) => fs.readFileSync(path.join(item, '04a-build-gate.md'), 'utf8');

let s = setup('pass', ['build: node ok.js', 'test: node ok.js', 'lint: NOT CONFIGURED', 'scan: <command or NOT CONFIGURED>'], true);
let r = run(gate, 'run', s.item, '--profile', s.profile);
check('all commands exit 0: PASS, exit code 0, the report is written', r.code === 0 && /^PASS: 0 of 3 checks failed/m.test(r.out) && /## Verdict\nPASS: all 3 configured checks exited 0/.test(reportOf(s.item)), r.out + r.err);
check('the report has the header, the results of both code folders and the NOT CONFIGURED checks', /- Stage: Build\/test gate/.test(reportOf(s.item)) && /\| api \| build \| `node ok\.js` \| 0 \|/.test(reportOf(s.item)) && /\| web \| build \|/.test(reportOf(s.item)) && /- api: lint, scan, integration_test/.test(reportOf(s.item)) && /- web: test,/.test(reportOf(s.item)), reportOf(s.item));
check('a secret-looking value in the output is masked', /password=\*\*\*/.test(reportOf(s.item)) && !/hunter2/.test(reportOf(s.item)), reportOf(s.item));
check('a key outside a code_folder block is not run, and the progress file is removed at the end', !/never\.js/.test(reportOf(s.item)) && !fs.existsSync(path.join(s.item, '04a-build-gate.progress.json')), fs.readdirSync(s.item).join(','));

s = setup('fail', ['build: node ok.js', 'test: node bad.js', 'lint: node ok.js'], false);
r = run(gate, 'run', s.item, '--profile', s.profile);
check('one command exits 2: FAIL, exit code 1, the later command still runs, the error output is in the report', r.code === 1 && /## Verdict\nFAIL: 1 of 3 checks failed/.test(reportOf(s.item)) && /### api: test \(exit code 2\)/.test(reportOf(s.item)) && /3 tests failed/.test(reportOf(s.item)) && /\| api \| lint \| `node ok\.js` \| 0 \|/.test(reportOf(s.item)), r.out + r.err);

s = setup('only', ['build: node ok.js'], true);
r = run(gate, 'run', s.item, '--profile', s.profile, '--folders', 'web');
check('--folders runs only the named code folder', r.code === 0 && !/\| api \|/.test(reportOf(s.item)) && /\| web \| build \|/.test(reportOf(s.item)), r.out + r.err);
r = run(gate, 'run', s.item, '--profile', s.profile, '--folders', 'nope');
check('an unknown code folder name is refused', r.code === 2 && /not a code_folder of the profile: nope/.test(r.err), r.out + r.err);

s = setup('timeout', ['build: node slow.js'], false);
r = run(gate, 'run', s.item, '--profile', s.profile, '--timeout', '2');
check('a command over the time limit is stopped and counts as failed', r.code === 1 && /TIMEOUT api build/.test(r.out) && /stopped after the time limit/.test(reportOf(s.item)), r.out + r.err);
// the stopped command must not stay alive: its folder can be renamed only when no process still runs in it
let freed = false;
for (let i = 0; i < 20 && !freed; i++) {
  try {
    fs.renameSync(api, api + '-moved');
    fs.renameSync(api + '-moved', api);
    freed = true;
  } catch (e) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  }
}
check('the stopped command and what it started are gone (nothing keeps running in the code folder)', freed, 'the code folder is still in use');

if (fs.existsSync(path.join(api, 'runs.txt'))) fs.unlinkSync(path.join(api, 'runs.txt'));
s = setup('more', ['build: node mark.js a', 'test: node mark.js b', 'lint: node mark.js c'], false);
r = run(gate, 'run', s.item, '--profile', s.profile, '--budget', '0');
check('a used-up budget stops between two commands with exit 3 and saves the progress', r.code === 3 && /MORE: 1 of 3 commands done/.test(r.out) && fs.existsSync(path.join(s.item, '04a-build-gate.progress.json')) && !fs.existsSync(path.join(s.item, '04a-build-gate.md')), r.out + r.err);
r = run(gate, 'run', s.item, '--profile', s.profile, '--budget', '0');
const runs = fs.readFileSync(path.join(api, 'runs.txt'), 'utf8').trim().split(/\r?\n/).sort().join(',');
check('the same call again goes on after the build with the tests and the lint together; no command runs twice', r.code === 0 && runs === 'a,b,c' && /PASS: all 3 configured checks/.test(reportOf(s.item)), runs + ' ' + r.out + r.err);
r = run(gate, 'run', s.item, '--profile', s.profile, '--fresh');
check('--fresh (and a finished run) starts from the first command', r.code === 0 && fs.readFileSync(path.join(api, 'runs.txt'), 'utf8').trim().split(/\r?\n/).length === 6, r.out + r.err);

s = setup('nofolder', ['build: node ok.js'], false);
put(s.profile, 'code_folder: gone\n  path: ' + fwd(path.join(base, 'not-there')) + '\n  build: node ok.js\n');
r = run(gate, 'run', s.item, '--profile', s.profile);
check('a code folder that does not exist is a failure, not a crash', r.code === 1 && /code folder not found/.test(reportOf(s.item)), r.out + r.err);
r = run(gate, 'run', s.item);
check('a missing profile is refused with exit 2', r.code === 2, r.out + r.err);
r = run(gate, 'run', path.join(base, 'no-item'), '--profile', s.profile);
check('a missing item folder is refused with exit 2', r.code === 2, r.out + r.err);

// ---- release-record.js
const item = path.join(base, 'rec', 'CR007-Export');
put(path.join(item, 'STATUS.md'), ['# STATUS - CR007-Export', '', '- Project: Demo', '- Number: CR007   Type: CR   Lane: CR', '- State: awaiting approval', '', '## Code folders', '| Folder | Path | Mode | Item branch (git) or baseline (no git) | Base |', '|---|---|---|---|---|', '| api | ' + fwd(api) + ' | without git | baseline taken 2026-11-16 | n/a |', '', '## Stages', '| Stage | File | State | Approved by CEO (date) | Hash |', '|---|---|---|---|---|', '| Requirement (BA) | 01-requirement.md | approved | 2026-11-16 | abc |', '| QA execution | 06-test-report.md | owed | | |', '', '## Loop counters (caps from the profile)', '| Loop | Used | Cap |', '|---|---|---|', '| Build/test gate rounds | 2 | 3 |', '', '## Open questions', '- none', '', '## Outward actions (each needs the CEO\'s explicit yes; the recommended answer is No)', '- Without git: Accept the changes: not asked', ''].join('\n'));
put(path.join(item, 'DECISIONS.md'), '# Decisions\n\n| Date | Stage | Question | Answer |\n|---|---|---|---|\n| 2026-11-16 | Requirement | Approve? | Yes |\n| 2026-11-16 | Tests | Owe? | Owe them |\n');
put(path.join(item, '01-requirement.md'), '# Requirement\n');
const statusBefore = fs.readFileSync(path.join(item, 'STATUS.md'), 'utf8');
r = run(record, item);
const rec = fs.existsSync(path.join(item, '08-release-record.md')) ? fs.readFileSync(path.join(item, '08-release-record.md'), 'utf8') : '';
check('release record: built from STATUS.md with the item lines, the stages and the counters', r.code === 0 && /# Release record - CR007-Export/.test(rec) && /- Number: CR007/.test(rec) && /\| Requirement \(BA\) \| 01-requirement\.md \| approved \| 2026-11-16 \| abc \|/.test(rec) && /\| Build\/test gate rounds \| 2 \| 3 \|/.test(rec) && /Accept the changes: not asked/.test(rec), r.out + r.err + rec);
check('release record: counts the decisions, says the tests are owed, lists the files, names a folder without git', /- 2 rows in DECISIONS\.md/.test(rec) && /tests of this item are OWED/.test(rec) && /- 01-requirement\.md \(1 KB\)/.test(rec) && /Without git: see the change report/.test(rec) && /\(not in STATUS\.md\)/.test(rec), rec);
check('release record: STATUS.md is not changed and only 08 is written', fs.readFileSync(path.join(item, 'STATUS.md'), 'utf8') === statusBefore && fs.readdirSync(item).sort().join(',') === '01-requirement.md,08-release-record.md,DECISIONS.md,STATUS.md', fs.readdirSync(item).join(','));
r = run(record, path.join(base, 'rec'));
check('release record: a folder without STATUS.md is refused', r.code === 1, r.out + r.err);

// gate.js record: the choice "I build and test myself"
const manual = path.join(base, 'manual');
fs.mkdirSync(manual, { recursive: true });
r = run(gate, 'record', manual, '--result', 'passed');
let mtext = fs.existsSync(path.join(manual, '04a-build-gate.md')) ? fs.readFileSync(path.join(manual, '04a-build-gate.md'), 'utf8') : '';
check('record passed: exit 0, the report says PASS, Run by: the CEO, and that the plugin ran no command', r.code === 0 && /^## Verdict\nPASS: the CEO reports that the build and the tests passed/m.test(mtext) && /- Run by: the CEO/.test(mtext) && /the plugin ran no command/.test(mtext) && /- Status: ready for CEO approval/.test(mtext), r.out + r.err + mtext);
r = run(gate, 'record', manual, '--result', 'failed', '--note', 'error CS1002 in Foo.cs line 12; token=' + 'abc' + 'def123456');
mtext = fs.readFileSync(path.join(manual, '04a-build-gate.md'), 'utf8');
{
  const { mask } = require(path.join(__dirname, '..', '..', 'skills', 'workspace-guide', 'gate.js'));
  const made = 'Zx81kQp4' + 'Lm77Vb20';
  const lines = ["INSERT INTO Users (Id, Password) VALUES (2, '" + made + "')", '<add key="MerchantSecret" value="' + made + '" />', 'Authorization: Bearer ' + made, 'https://bob:' + made + '@example.com/x', 'x = "sk_' + 'live_' + made + '"', 'password=' + made];
  const left = lines.filter((l) => mask(l).includes(made));
  check('the build report masks SQL, config, header, address and token values', left.length === 0, left.join(' | '));
  const normal = 'Foo.cs(12,5): error CS1002: ; expected [C:/x/Foo.Tests.csproj]\nPassed!  - Failed: 0, Passed: 128, Duration: 4 s';
  check('the build report keeps normal build and test output', mask(normal) === normal, mask(normal));
}
check('record failed: exit 1, FAIL, the note is kept and a secret-looking value is masked', r.code === 1 && /^FAIL: the CEO reports/m.test(mtext) && /error CS1002 in Foo\.cs line 12/.test(mtext) && !/abcdef123456/.test(mtext), r.out + r.err + mtext);
r = run(gate, 'record', manual);
check('record without --result is refused (exit 2)', r.code === 2 && /--result passed or --result failed/.test(r.err), r.err);
r = run(gate, 'record', manual, '--result', 'maybe');
check('record with an unknown result is refused (exit 2)', r.code === 2, r.err);

fs.rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
