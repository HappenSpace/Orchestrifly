'use strict';
// Tests for popup-plan.js (copies a stage file into the popup plan file). Run:  node tests/items/popup-plan.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(root, 'skills', 'workspace-guide', 'popup-plan.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-popup-'));
const plans = path.join(base, 'plans');
fs.mkdirSync(plans);

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 400)));
}
function run(file) {
  return spawnSync(process.execPath, [script, 'assemble', file], { encoding: 'utf8' });
}

const stage = path.join(base, '02-technical-spec.md');
const body = '# Spec\n\n## Requirements\n- R1 one\n- R2 two\n\nLast line.\n\n\n';
fs.writeFileSync(stage, body);

const head = '# Step 2 of 11: Technical spec - CR001 Test\n\n> **READ THIS FIRST.**\n\n1. line one\n\n---\n';
const plan = path.join(plans, 'plan-a.md');
fs.writeFileSync(plan, head + '{{STAGE FILE: ' + stage + '}}\n');
let r = run(plan);
let out = fs.readFileSync(plan, 'utf8');
check('assemble copies the whole stage file after the line ---', r.status === 0 && out.startsWith(head) && out.includes('- R2 two') && out.includes('Last line.') && !out.includes('{{STAGE FILE'), r.stderr + out);
check('the header, box and four lines are kept unchanged', out.startsWith(head), out);

const plan2 = path.join(plans, 'plan-b.md');
fs.writeFileSync(plan2, head + '{{STAGE FILE: ' + path.join(base, 'missing.md') + '}}\n');
r = run(plan2);
check('a missing stage file is refused and the plan file stays as written', r.status === 1 && /does not exist/.test(r.stderr) && fs.readFileSync(plan2, 'utf8').includes('{{STAGE FILE'), r.stderr);

const txt = path.join(base, 'secret.txt');
fs.writeFileSync(txt, 'x');
const plan3 = path.join(plans, 'plan-c.md');
fs.writeFileSync(plan3, head + '{{STAGE FILE: ' + txt + '}}\n');
r = run(plan3);
check('a stage file that is not a .md file is refused', r.status === 1 && /\.md/.test(r.stderr), r.stderr);

const plan4 = path.join(base, 'not-in-plans.md');
fs.writeFileSync(plan4, head + '{{STAGE FILE: ' + stage + '}}\n');
r = run(plan4);
check('a plan file outside a "plans" folder is refused', r.status === 1 && /plans/.test(r.stderr), r.stderr);

const plan5 = path.join(plans, 'plan-e.md');
fs.writeFileSync(plan5, head + 'no marker here\n');
r = run(plan5);
check('a plan file without the marker line is refused', r.status === 1 && /No line/.test(r.stderr), r.stderr);

r = run('relative/plan.md');
check('a relative plan path is refused', r.status === 1, r.stderr);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
try {
  fs.rmSync(base, { recursive: true, force: true });
} catch (e) {
  // leave the folder if it cannot be removed
}
process.exit(failed ? 1 : 0);
