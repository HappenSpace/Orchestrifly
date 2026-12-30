'use strict';
// Tests for skills/workspace-guide/tech-check.js.  Run:  node tests/setup/tech-check.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'tech-check.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-tech-'));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 400)));
}

const keys = run('--keys').stdout.trim().split('\n');
const header = '| Key | Area | Decision | Why (one line) | Alternatives considered | Decided (date) | Status | Version |\n|---|---|---|---|---|---|---|---|\n';
const row = (k, o) => {
  o = o || {};
  return '| ' + k + ' | ' + k + ' area | ' + (o.decision === undefined ? 'Something' : o.decision) + ' | ' + (o.why === undefined ? 'a reason' : o.why) + ' | other | 2026-10-23 | ' + (o.status || 'decided') + ' | ' + (o.version || 'UNVERIFIED') + ' |\n';
};
const file = (name, text) => {
  const f = path.join(base, name);
  fs.writeFileSync(f, text);
  return f;
};
const full = (over) => header + keys.map((k) => (over && over[k] !== undefined ? over[k] : row(k))).join('');

check('--keys prints 21 distinct area keys including kind, frontend, database and nfr', keys.length === 21 && new Set(keys).size === 21 && ['kind', 'frontend', 'database', 'nfr', 'dataaccess', 'a11y'].every((k) => keys.includes(k)), keys.join(','));

let r = run(file('ok.md', '# TECH_DECISIONS - Demo\n\n' + full()));
check('a complete file passes and says how many versions are still UNVERIFIED', r.status === 0 && /PASS: all 21 areas are settled \(21 decided, 0 not needed\); 21 version\(s\) still UNVERIFIED/.test(r.stdout), r.stdout + r.stderr);

r = run(file('missing.md', full({ database: '', styling: '' })));
check('a missing row is a gap and is named', r.status === 1 && /GAP: database: no row/.test(r.stdout) && /GAP: styling: no row/.test(r.stdout) && !/GAP: frontend/.test(r.stdout), r.stdout);

r = run(file('proposed.md', full({ auth: row('auth', { status: 'proposed' }) })));
check('a "proposed" row (not confirmed by the user) is a gap', r.status === 1 && /GAP: auth: Status is "proposed"/.test(r.stdout), r.stdout);

r = run(file('emptydec.md', full({ hosting: row('hosting', { decision: '-' }) })));
check('an empty Decision is a gap', r.status === 1 && /GAP: hosting: the Decision is empty/.test(r.stdout), r.stdout);

r = run(file('notneeded.md', full({ frontend: row('frontend', { status: 'not needed', decision: 'No screens', why: 'API only' }) })));
check('"not needed" with a reason is fine and is counted', r.status === 0 && /20 decided, 1 not needed/.test(r.stdout), r.stdout);
r = run(file('notneeded2.md', full({ frontend: row('frontend', { status: 'not needed', decision: 'No screens', why: '' }) })));
check('"not needed" without a reason is a gap', r.status === 1 && /GAP: frontend: "not needed" needs a reason/.test(r.stdout), r.stdout);

r = run(file('dup.md', full() + row('kind')));
check('a key that appears twice is a gap', r.status === 1 && /GAP: kind: the key appears more than once/.test(r.stdout), r.stdout);

r = run(file('verified.md', full({ backend: row('backend', { version: '.NET 10.0.1 (checked with dotnet --version)' }) })));
check('a verified version is not counted as UNVERIFIED', r.status === 0 && /20 version\(s\) still UNVERIFIED/.test(r.stdout), r.stdout);

// column order and case do not matter; extra rows and extra text are ignored
const reordered = '| Status | Decision | Key | Why |\n|---|---|---|---|\n' + keys.map((k) => '| Decided | Choice for ' + k + ' | `' + k.toUpperCase() + '` | because |').join('\n') + '\n\nExtra notes | with a pipe\n| custom | a row for something else | x | y |\n';
r = run(file('reordered.md', reordered));
check('the columns are found by their names (any order), keys are case-insensitive and backticks are ignored', r.status === 0 && /all 21 areas are settled/.test(r.stdout), r.stdout);

r = run(file('noqa.md', full() + '\n' + '## CEO Q&A and decision (written by the orchestrator)\n' + '| Key | Decision | Status |\n|---|---|---|\n| kind | x | decided |\n'));
check('text below the Q&A heading is ignored', r.status === 0, r.stdout);

r = run(file('notable.md', '# TECH_DECISIONS\nnothing here\n'));
check('a file without the table is a gap, not a crash', r.status === 1 && /no table with the columns Key, Decision and Status/.test(r.stdout), r.stdout + r.stderr);

// other languages in the free-text columns
const hi = header + keys.map((k) => '| ' + k + ' | ' + k + ' | वेब ऐप (React) | सरल और लोकप्रिय | अन्य | 2026-10-23 | decided | UNVERIFIED |').join('\n') + '\n';
r = run(file('hindi.md', hi));
check('Hindi text in the Decision and Why columns passes (only the key and status words are English)', r.status === 0, r.stdout + r.stderr);

r = run();
check('no arguments: usage and exit 2', r.status === 2 && /usage/.test(r.stderr), r.stderr);
r = run(path.join(base, 'does-not-exist.md'));
check('an unreadable file: exit 2', r.status === 2, r.stderr);
r = run('--bogus');
check('an unknown option: exit 2', r.status === 2, r.stderr);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
