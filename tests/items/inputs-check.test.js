'use strict';
// Tests for skills/workspace-guide/inputs-check.js.  Run:  node tests/items/inputs-check.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'inputs-check.js');
const dir = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-inputs-'));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}

const rules = 'C:\\Work\\Api\\.Orchestrifly\\rules.md';
const skillA = 'C:\\Work\\Api\\.claude\\skills\\data-access\\SKILL.md';
const skillB = 'C:\\Work\\Api\\.claude\\skills\\errors\\SKILL.md';

function stageFile(name, inputsLine, body) {
  const file = path.join(dir, name);
  fs.writeFileSync(
    file,
    '# Requirement - CR001-Demo\n\n- Stage: Requirement\n- Written by: business-analyst\n- Date: 2026-10-15\n' +
      inputsLine + '\n- Status: draft\n\n## 1. Summary\n' + (body || 'text\n'));
  return file;
}

let f = stageFile('all.md', '- Inputs read: 00-raw-item.md, ' + rules + ', ' + skillA + ', ' + skillB);
let r = run(f, rules, skillA, skillB);
check('all required paths listed: exit 0', r.status === 0, r.stdout + r.stderr);
check('PASS message is printed', /^PASS/.test(r.stdout), r.stdout);

f = stageFile('missing.md', '- Inputs read: 00-raw-item.md, ' + rules + ', ' + skillA);
r = run(f, rules, skillA, skillB);
check('one missing path: exit 1', r.status === 1, r.stdout + r.stderr);
check('the missing path is named', r.stdout.includes('MISSING: ' + skillB) && !r.stdout.includes(skillA), r.stdout);

f = stageFile('slashes.md', '- Inputs read: ' + rules.replace(/\\/g, '/').toUpperCase() + ', ' + skillA.toLowerCase());
r = run(f, rules, skillA);
check('letter case and slash style do not matter', r.status === 0, r.stdout + r.stderr);

f = stageFile('body.md', '- Inputs read: 00-raw-item.md', 'I also read ' + skillA + ' somewhere in the body.\n');
r = run(f, skillA);
check('a path only in the body counts as missing', r.status === 1, r.stdout + r.stderr);

f = stageFile('multiline.md', '- Inputs read:\n  - ' + rules + '\n  - ' + skillA);
r = run(f, rules, skillA);
check('a list over several lines is read', r.status === 0, r.stdout + r.stderr);

f = stageFile('afterstatus.md', '- Inputs read: 00-raw-item.md', '');
fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('- Status: draft', '- Status: ' + skillA));
r = run(f, skillA);
check('a path in another header line does not count', r.status === 1, r.stdout + r.stderr);

const noEntry = path.join(dir, 'noentry.md');
fs.writeFileSync(noEntry, '# Title\n\n- Stage: x\n\n## 1. Summary\nInputs read: ' + skillA + '\n');
r = run(noEntry, skillA);
check('no "Inputs read" entry in the header: exit 2', r.status === 2, r.stdout + r.stderr);

f = stageFile('empty.md', '- Inputs read: Required reading: none');
r = run(f);
check('an empty required list passes', r.status === 0, r.stdout + r.stderr);

const listFile = path.join(dir, 'list.txt');
fs.writeFileSync(listFile, rules + '\n\n' + skillA + '\n');
f = stageFile('list.md', '- Inputs read: ' + rules + ', ' + skillA);
r = run(f, '@' + listFile);
check('a @list file of required paths works', r.status === 0, r.stdout + r.stderr);

r = run(path.join(dir, 'does-not-exist.md'), rules);
check('an unreadable stage file: exit 2', r.status === 2, r.stdout + r.stderr);

r = run();
check('no arguments: usage and exit 2', r.status === 2 && /usage/.test(r.stderr), r.stdout + r.stderr);

fs.rmSync(dir, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
