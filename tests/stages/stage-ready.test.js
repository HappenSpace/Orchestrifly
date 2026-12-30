'use strict';
// Tests for skills/workspace-guide/stage-ready.js.  Run:  node tests/stages/stage-ready.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'stage-ready.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-ready-'));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}

const QA = '## CEO Q&A and decision (written by the orchestrator)';
const hash = (t) => crypto.createHash('sha256').update(t.includes(QA) ? t.slice(0, t.indexOf(QA)) : t).digest('hex');
let n = 0;
// item(lane, path, rows): rows are [stage name, file, state, write the file? (true = approved with a hash)]
function item(lane, pathLine, rows) {
  const dir = path.join(base, 'item' + ++n);
  fs.mkdirSync(path.join(dir, 'source'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'source', 'request.md'), '# Request\n');
  const lines = rows.map(([name, file, state, write]) => {
    let h = '';
    if (write) {
      const text = '# ' + name + '\n\nbody\n\n' + QA + '\n| Question | Answer |\n';
      fs.writeFileSync(path.join(dir, file), text);
      h = hash(text);
    }
    return '| ' + name + ' | ' + file + ' | ' + state + ' | ' + (write ? '2026-12-23' : '') + ' | ' + h + ' |';
  });
  fs.writeFileSync(path.join(dir, 'STATUS.md'), ['# STATUS - X', '', '- Number: CR001   Type: CR   Lane: ' + lane, pathLine ? '- Path: ' + pathLine : '', '', '## Stages', '| Stage | File | State | Approved by CEO (date) | Hash |', '|---|---|---|---|---|', ...lines, '', '## Loop counters', '| Loop | Used | Cap |', '|---|---|---|', ''].join('\n'));
  return dir;
}

const cr = (overrides) => {
  const rows = [
    ['Request', 'source/request.md', 'approved', false],
    ['Requirement (BA)', '01-requirement.md', 'approved', true],
    ['Feasibility (TL, only big, unclear or from-scratch items)', '02a-feasibility.md', 'not needed (a short section in the spec)', false],
    ['Design and plan (TL)', '02-design-and-plan.md', 'approved', true],
    ['QA test design', '05-test-plan.md', 'not started', false],
    ['Development', '04-dev-handoff.md', 'not started', false],
    ['Build/test gate', '04a-build-gate.md', 'not started', false],
    ['Code review', '04b-code-review.md', 'not started', false],
    ['Security review', '04d-security-review.md', 'not started', false],
    ['QA execution', '06-test-report.md', 'not started', false],
    ['Release', '07-release-notes.md', 'not started', false],
  ];
  for (const [file, state, write] of overrides || []) {
    const r = rows.find((x) => x[1] === file);
    r[2] = state;
    r[3] = write;
  }
  return rows;
};

// build after an approved plan
let d = item('CR', 'full', cr());
let r = run(d, 'develop');
check('develop: an approved, unchanged design and plan is READY (exit 0)', r.status === 0 && /OK Design and plan/.test(r.stdout) && /READY for develop/.test(r.stdout), r.stdout + r.stderr);

// build without a plan
d = item('CR', 'full', cr([['02-design-and-plan.md', 'awaiting approval', false]]));
r = run(d, 'develop');
check('develop: a plan that is not approved is NOT READY and named (exit 1)', r.status === 1 && /MISSING Design and plan \(TL\) \(02-design-and-plan\.md\): awaiting approval/.test(r.stdout) && /NOT READY for develop/.test(r.stdout), r.stdout);

// build after the plan was changed after its approval
d = item('CR', 'full', cr());
fs.appendFileSync(path.join(d, '02-design-and-plan.md'), '');
fs.writeFileSync(path.join(d, '02-design-and-plan.md'), '# Design and plan (TL)\n\nchanged by hand\n');
r = run(d, 'develop');
check('develop: an approved plan changed after approval is CHANGED (exit 1)', r.status === 1 && /CHANGED 02-design-and-plan\.md/.test(r.stdout), r.stdout);

// the CEO-approved file still matches when only the Q&A section below the heading grew
d = item('CR', 'full', cr());
fs.appendFileSync(path.join(d, '02-design-and-plan.md'), '| another | answer |\n');
r = run(d, 'develop');
check('develop: rows added under the CEO Q&A heading do not count as a change', r.status === 0, r.stdout);

// an approved plan whose file is gone
d = item('CR', 'full', cr());
fs.unlinkSync(path.join(d, '02-design-and-plan.md'));
r = run(d, 'develop');
check('develop: an approved plan whose file is gone is GONE (exit 1)', r.status === 1 && /GONE 02-design-and-plan\.md/.test(r.stdout), r.stdout);

// a plan skipped by the CEO is a recorded decision
d = item('CR', 'full', cr([['02-design-and-plan.md', 'skipped by CEO (not chosen at the start)', false]]));
r = run(d, 'develop');
check('develop: a plan skipped by the CEO is SKIPPED and READY (a recorded decision)', r.status === 0 && /SKIPPED Design and plan \(TL\) \(skipped by CEO/.test(r.stdout), r.stdout);

// an older item with 02-technical-spec.md
d = item('CR', 'full', cr().map((x) => (x[1] === '02-design-and-plan.md' ? ['Technical spec (TL)', '02-technical-spec.md', 'approved', true] : x)));
r = run(d, 'develop');
check('develop: an older item with 02-technical-spec.md is read the same way', r.status === 0 && /OK Technical spec/.test(r.stdout), r.stdout);

// plan: the feasibility study counts only when it runs
d = item('CR', '', cr([['02-design-and-plan.md', 'not started', false]]));
r = run(d, 'design');
check('design: an approved requirement and "not needed" feasibility is READY', r.status === 0, r.stdout);
d = item('CR', '', cr([['02a-feasibility.md', 'awaiting approval', false]]));
r = run(d, 'design');
check('design: a feasibility study that runs but is not approved is NOT READY', r.status === 1 && /MISSING Feasibility/.test(r.stdout), r.stdout);

// build (the build and gates) needs the development and its handoff
d = item('CR', 'full', cr([['04-dev-handoff.md', 'approved', true]]));
r = run(d, 'build');
check('build: an approved development (handoff) is READY for the build and gates', r.status === 0 && /OK Development/.test(r.stdout) && /READY for build/.test(r.stdout), r.stdout);
d = item('CR', 'full', cr());
r = run(d, 'build');
check('build: without the development it is NOT READY', r.status === 1 && /MISSING Development/.test(r.stdout), r.stdout);

// a skipped handoff: the Development row names the progress log (seen in a real item)
d = item('CR', 'full', cr().map((x) => (x[1] === '04-dev-handoff.md' ? ['Development', '03a-progress-log.md', 'done 2026-12-17 (handoff skipped by CEO; the summary is in the progress log)', true] : x)));
r = run(d, 'build');
check('build: a Development row that names the progress log (handoff skipped) counts as done', r.status === 0 && /OK Development/.test(r.stdout), r.stdout);

// real layouts: Lane and Path on one line; a done row without a hash whose file was never written
d = item('CR', '', cr([['02-design-and-plan.md', 'approved', true]]));
fs.writeFileSync(path.join(d, 'STATUS.md'), fs.readFileSync(path.join(d, 'STATUS.md'), 'utf8').replace('Lane: CR', 'Lane: CR   Path: full (free skips chosen by CEO, 2026-12-23)'));
r = run(d, 'develop');
check('Lane and Path on one line ("Lane: CR   Path: full ..."): read as the CR lane', r.status === 0 && /READY for develop/.test(r.stdout), r.stdout + r.stderr);
d = item('Fix', '', [['Request', 'source/request.md', 'approved', false], ['Problem statement (TL)', '01-requirement.md', 'approved', true], ['Design and plan (TL)', '02-design-and-plan.md', 'skipped (express path)', false], ['Development', '04-dev-handoff.md', 'not started', false]]);
fs.writeFileSync(path.join(d, 'STATUS.md'), fs.readFileSync(path.join(d, 'STATUS.md'), 'utf8').replace('Lane: Fix', 'Lane: Fix   Path: express'));
r = run(d, 'develop');
check('Fix lane with "Path: express" on the Lane line: develop needs only the problem statement', r.status === 0 && /OK Problem statement/.test(r.stdout), r.stdout + r.stderr);
d = item('CR', 'full', cr([['04-dev-handoff.md', 'done (T1 to T7; handoff file skipped by the CEO)', false]]));
r = run(d, 'build');
check('a done Development row without a hash whose handoff file was never written is OK, not GONE', r.status === 0 && /OK Development \(done \(T1 to T7; handoff file skipped by the CEO\); no file\)/.test(r.stdout), r.stdout);

// real File cells with more than the name, an "accepted" state, a UI design item
d = item('CR', 'full', cr().map((x) => (x[1] === '01-requirement.md' ? ['Requirement', '01-requirement.md (parent CR001)', 'approved in CR001 (part 2)', false] : x)).map((x) => (x[1] === '02-design-and-plan.md' ? x : x)));
r = run(d, 'design');
check('a File cell "01-requirement.md (parent CR001)" is found', r.status === 0 && /OK Requirement \(approved in CR001/.test(r.stdout), r.stdout);
d = item('CR', 'full', cr([['04-dev-handoff.md', 'approved', true], ['04a-build-gate.md', 'accepted by CEO at close (PASS)', false]]));
r = run(d, 'review');
check('a gate row "accepted by CEO at close (PASS)" counts as done', r.status === 0 && /OK Build\/test gate/.test(r.stdout), r.stdout);
d = item('CR', 'full', cr().map((x) => (x[1] === '04-dev-handoff.md' ? ['Development', '03a-progress-log.md (04-dev-handoff.md skipped by CEO)', 'done (T1 to T7)', false] : x)));
r = run(d, 'build');
check('a Development cell "03a-progress-log.md (04-dev-handoff.md skipped by CEO)" is found and OK', r.status === 0 && /OK Development/.test(r.stdout), r.stdout);
d = item('CR', 'design', [['Request', 'source/request.md', 'approved', false]]);
r = run(d, 'develop');
check('a UI design item (Path: design) has its own stages: exit 2', r.status === 2 && /UI design \(Path: design\) has its own stages/.test(r.stderr), r.stderr);

// a broken row (the state written into the File cell, a cell missing) is named, never guessed
d = item('CR', 'full', cr());
fs.writeFileSync(path.join(d, 'STATUS.md'), fs.readFileSync(path.join(d, 'STATUS.md'), 'utf8').replace(/\| Development \| 04-dev-handoff\.md \| not started \|\s*\|\s*\|/, '| Development | 03a-progress-log.md done 2026-11-19 (T1 to T14) | |'));
r = run(d, 'build');
check('a row with fewer than 5 cells is UNREADABLE and NOT READY, with the row named', r.status === 1 && /UNREADABLE Development: its row in STATUS\.md has 3 of 5 cells/.test(r.stdout), r.stdout);

// the feasibility study on its own needs the approved requirement
d = item('CR', '', cr());
r = run(d, 'feasibility');
check('feasibility: an approved requirement is READY for the feasibility study alone', r.status === 0 && /OK Requirement/.test(r.stdout) && /READY for feasibility/.test(r.stdout), r.stdout);
d = item('CR', '', cr([['01-requirement.md', 'awaiting approval', false]]));
r = run(d, 'feasibility');
check('feasibility: without an approved requirement it is NOT READY', r.status === 1 && /MISSING Requirement/.test(r.stdout), r.stdout);
d = item('Fix', 'full', [['Request', 'source/request.md', 'approved', false], ['Problem statement (TL)', '01-requirement.md', 'approved', true]]);
r = run(d, 'feasibility');
check('feasibility: a Bug or Defect has no feasibility stage (exit 2)', r.status === 2, r.stderr);

// review needs the gate; test needs both reviews; express security row counts as done
d = item('CR', 'full', cr([['04-dev-handoff.md', 'approved', true]]));
r = run(d, 'review');
check('review: without a passed gate it is NOT READY', r.status === 1 && /MISSING Build\/test gate/.test(r.stdout), r.stdout);
d = item('CR', 'express', cr([['04-dev-handoff.md', 'approved', true], ['04a-build-gate.md', 'approved', true], ['04b-code-review.md', 'approved', true], ['04d-security-review.md', 'in the code review (express)', false]]));
r = run(d, 'test');
check('test: an Express item whose security check is "in the code review (express)" is READY', r.status === 0 && /SKIPPED Security review/.test(r.stdout), r.stdout);
d = item('CR', 'full', cr([['04-dev-handoff.md', 'approved', true], ['04a-build-gate.md', 'approved', true], ['04b-code-review.md', 'approved', true], ['04d-security-review.md', 'changes requested', false]]));
r = run(d, 'test');
check('test: a security review with changes requested is NOT READY', r.status === 1 && /MISSING Security review/.test(r.stdout), r.stdout);

// release: owed tests are a recorded decision
d = item('CR', 'full', cr([['04-dev-handoff.md', 'approved', true], ['04a-build-gate.md', 'approved', true], ['04b-code-review.md', 'approved', true], ['04d-security-review.md', 'approved', true], ['06-test-report.md', 'owed', false]]));
r = run(d, 'deploy');
check('deploy: owed tests and approved reviews are READY', r.status === 0 && /SKIPPED QA execution \(owed\)/.test(r.stdout), r.stdout);

// requirement needs the request file
d = item('CR', '', cr());
r = run(d, 'plan');
check('plan: a request in source/ is READY', r.status === 0 && /OK Request/.test(r.stdout), r.stdout);
fs.unlinkSync(path.join(d, 'source', 'request.md'));
r = run(d, 'plan');
check('plan: no request file is NOT READY', r.status === 1 && /MISSING Request/.test(r.stdout), r.stdout);

// a part item: the requirement is approved in the parent
d = item('CR', 'full', cr([['01-requirement.md', 'approved in CR005 (part 2)', false], ['02-design-and-plan.md', 'not started', false]]));
r = run(d, 'design');
check('design: a part item whose requirement is "approved in CR005 (part 2)" is READY', r.status === 0 && /OK Requirement \(BA\) \(approved in CR005/.test(r.stdout), r.stdout);

// Fix lane: Express builds from the approved problem statement with its fix note
const fixRows = [['Request', 'source/request.md', 'approved', false], ['Problem statement (TL)', '01-requirement.md', 'approved', true], ['Design and plan (TL)', '02-design-and-plan.md', 'skipped (express path)', false], ['Development', '04-dev-handoff.md', 'not started', false]];
d = item('Fix', 'express', fixRows);
r = run(d, 'develop');
check('Fix lane, Express: develop needs only the approved problem statement', r.status === 0 && /OK Problem statement/.test(r.stdout), r.stdout);
d = item('Fix', 'full', fixRows);
r = run(d, 'develop');
check('Fix lane, Full: develop needs the design and plan (here skipped, so recorded)', r.status === 0 && /SKIPPED Design and plan/.test(r.stdout), r.stdout);
r = run(d, 'feasibility');
check('Fix lane: an unknown stage word (feasibility is part of plan now) is refused (exit 2)', r.status === 2, r.stderr);

// Query lane: only the answer
d = item('Query', '', [['Request', 'source/request.md', 'approved', false], ['Answer (01-answer.md)', '01-answer.md', 'not started', false]]);
r = run(d, 'plan');
check('Query lane: the answer (plan) needs only the request', r.status === 0, r.stdout);
r = run(d, 'develop');
check('Query lane: there is no develop stage (exit 2)', r.status === 2, r.stderr);

// a lane with its own stages
for (const lane of ['Ad-Hoc', 'Discuss', 'PR review', 'Hacker', 'Test']) {
  d = item(lane, '', [['Request', 'source/request.md', 'approved', false]]);
  r = run(d, 'develop');
  check('the ' + lane + ' lane has its own stages: exit 2 and "open the item"', r.status === 2 && /has its own stages: open the item/.test(r.stderr), r.stderr);
}

// usage
r = run(base, 'build');
check('no STATUS.md: exit 2', r.status === 2 && /no STATUS\.md/.test(r.stderr), r.stderr);
r = run(d, 'release');
check('an unknown stage: exit 2 with the list of stages', r.status === 2 && /stages: plan, feasibility, design, develop, build, review, test, deploy/.test(r.stderr), r.stderr);

// ---- the shortcut test: one line says what it does now
{
  const T = (lane, p, rows) => (/^TEST: (\S+)$/m.exec(run(item(lane, p, rows), 'test').stdout) || [])[1];
  const R = ['Requirement (BA)', '01-requirement.md', 'approved', true];
  const D = ['Development', '04-dev-handoff.md', 'approved', true];
  const V = ['Code review', '04b-code-review.md', 'approved', true];
  const S = ['Security review', '04d-security-review.md', 'approved', true];
  const C = ['QA test design', '05-test-plan.md', 'approved', true];
  const E = (state, write) => ['QA execution', '06-test-report.md', state, write];
  check('test: no requirement', T('CR', '', [['Requirement (BA)', '01-requirement.md', 'not started', false]]) === 'needs-requirement');
  check('test: owed cases are written when somebody asks for the tests', T('CR', 'full', [R, D, V, S, ['QA test design', '05-test-plan.md', 'owed', false], E('owed', false)]) === 'write-cases');
  check('test: an older item without a record of the basis is not called changed', T('CR', 'full', [R, D, V, S, C, E('not started', false)]) === 'run-tests');
  check('test: the security review is still open', T('CR', 'full', [R, D, V, ['Security review', '04d-security-review.md', 'not started', false], C, E('not started', false)]) === 'review-first');
  check('test: a skipped security review does not hold it back', T('CR', 'full', [R, D, V, ['Security review', '04d-security-review.md', 'skipped by CEO (reason)', false], C, E('not started', false)]) === 'run-tests');
  check('test: the Express path has no separate cases', T('Fix', 'express', [R, D, V, ['Security review', '04d-security-review.md', 'in the code review (express)', false], ['QA test design', '05-test-plan.md', 'skipped (express path)', false], E('not started', false)]) === 'run-tests' && T('Fix', 'express', [R, ['Development', '04-dev-handoff.md', 'not started', false], E('not started', false)]) === 'wait-development');
  check('test: a passed test', T('CR', 'full', [R, D, V, S, C, E('approved', true)]) === 'passed');
  check('the other stages print no TEST line', !/TEST:/.test(run(item('CR', 'full', [R]), 'design').stdout));
}

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
