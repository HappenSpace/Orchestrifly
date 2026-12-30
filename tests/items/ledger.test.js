'use strict';
// Tests for skills/workspace-guide/ledger.js.  Run:  node tests/items/ledger.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'ledger.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-ledger-'));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}

const QA = '## CEO Q&A and decision (written by the orchestrator)\n';
const goodTable = [
  '| ID | Statement | Covered by | Status |',
  '|---|---|---|---|',
  '| S1 | "People must be able to sign up" | R1, R2 | covered |',
  '| S2 | "The page should look modern" | R3-R4 | Covered |',
  '| S3 | "Add a mobile app" | - | out of scope, confirmed by CEO |',
  '| S4 | "Login comes later" | - | part 2 |',
].join('\n');

function item(name, files) {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), t);
  return dir;
}
const req = (table, extra) =>
  '# Requirement\n\n## 5. Detailed functional requirements\n- R1. [part 1] Signup form.\n- R2. [part 1] Signup API.\n### Look\n- R3. [part 2] Modern look.\n- R4. [part 2] Light and dark.\n\n## Raw coverage\n' +
  table + '\n\n## Open questions\n- (none)\n' + (extra || '') + QA + '- Q: mentions R9 here only.\n';

let dir = item('ok', {
  '01-requirement.md': req(goodTable),
  '02-technical-spec.md': 'Traceability: R1 R2 R3-R4\n',
  '03-implementation-plan.md': 'T1 covers R1, R2; T2 covers R3, R4\n',
  '05-test-plan.md': 'TC1 R1; TC2 R2; TC3 R3; TC4 R4\n',
  '04-dev-handoff.md': 'R1 R2 R3 R4\n',
  '06-test-report.md': 'R1 pass R2 pass R3 not run R4 not run\n',
});
let r = run('check', dir, 'requirement');
check('requirement stage passes with a good table', r.status === 0, r.stdout + r.stderr);
for (const [stage, label] of [['spec', 'spec (with a range R3-R4)'], ['plan', 'plan'], ['test-plan', 'test plan'], ['handoff', 'handoff'], ['test-report', 'test report']]) {
  r = run('check', dir, stage);
  check(label + ' stage passes when every R# appears', r.status === 0, r.stdout + r.stderr);
}

dir = item('missing', { '01-requirement.md': req(goodTable), '02-technical-spec.md': 'R1 R2 R4 and CR003 and CR001 R9\n' });
r = run('check', dir, 'spec');
check('a missing R# fails with exit 1', r.status === 1, r.stdout + r.stderr);
check('the missing R# is named and the others are not', /GAP: R3: missing in 02-technical-spec.md/.test(r.stdout) && !/R1:|R2:|R4:/.test(r.stdout), r.stdout);

dir = item('word', { '01-requirement.md': req(goodTable), '02-technical-spec.md': 'R1 R2 R4 CR3 CR003\n' });
r = run('check', dir, 'spec');
check('CR3 / CR003 do not count as R3', r.status === 1 && /R3: missing/.test(r.stdout), r.stdout);

dir = item('qa', { '01-requirement.md': req(goodTable), '02-technical-spec.md': 'R1 R2 R4\n' + QA + 'R3 only in the Q&A section\n' });
r = run('check', dir, 'spec');
check('only the text above the Q&A section counts', r.status === 1 && /R3: missing/.test(r.stdout), r.stdout);

const custom = path.join(base, 'plan-draft.md');
fs.writeFileSync(custom, 'R1 R2 R3 R4\n');
dir = item('override', { '01-requirement.md': req(goodTable) });
r = run('check', dir, 'plan', '--file', custom);
check('--file replaces the default file of the stage', r.status === 0, r.stdout + r.stderr);

// round files: a plan addendum or a fix handoff is checked together with the main file and the other round files
const roundItem = (name, files) => item(name, Object.assign({ '01-requirement.md': req(goodTable) }, files));
const roundCheck = (d, stage, file) => run('check', d, stage, '--file', path.join(d, file));
dir = roundItem('round-ok', { '03-implementation-plan.md': 'T1 R1 R2 R3 R4\n', '03b-plan-addendum-1.md': 'T-A1 changes the README only\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: a plan addendum that repeats no R# passes when the main plan names every R#', r.status === 0 && /with the main file and its round files/.test(r.stdout), r.stdout + r.stderr);
dir = roundItem('round-gap', { '03-implementation-plan.md': 'T1 R1 R2 R4\n', '03b-plan-addendum-1.md': 'T-A1 changes the README only\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: a requirement that neither the main plan nor any addendum names is still a gap', r.status === 1 && /GAP: R3: missing in 03b-plan-addendum-1\.md with the main file and its round files/.test(r.stdout) && !/R1:|R2:|R4:/.test(r.stdout), r.stdout);
dir = roundItem('round-closes', { '03-implementation-plan.md': 'T1 R1 R2 R4\n', '03b-plan-addendum-1.md': 'T-A1 covers R3\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: an addendum that names the missing R3 closes the gap', r.status === 0, r.stdout + r.stderr);
dir = roundItem('round-two', { '03-implementation-plan.md': 'T1 R1 R2 R4\n', '03b-plan-addendum-1.md': 'T-A1 covers R3\n', '03b-plan-addendum-2.md': 'T-B1 changes a name\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-2.md');
check('round: the other round files count too (addendum 2 passes because addendum 1 names R3)', r.status === 0, r.stdout + r.stderr);
dir = roundItem('round-handoff', { '04-dev-handoff.md': 'R1 R2 R3 R4\n', '04c-dev-handoff-fix-1.md': 'Fix: renamed a class\n' });
r = roundCheck(dir, 'handoff', '04c-dev-handoff-fix-1.md');
check('round: a fix handoff that repeats no R# passes when the main handoff names every R#', r.status === 0, r.stdout + r.stderr);
dir = roundItem('round-handoff-gap', { '04-dev-handoff.md': 'R1 R2 R3\n', '04c-dev-handoff-fix-1.md': 'Fix: renamed a class\n' });
r = roundCheck(dir, 'handoff', '04c-dev-handoff-fix-1.md');
check('round: a fix handoff is a gap when no handoff file names R4', r.status === 1 && /GAP: R4: missing in 04c-dev-handoff-fix-1\.md with the main file and its round files/.test(r.stdout), r.stdout);
dir = roundItem('round-qa', { '03-implementation-plan.md': 'T1 R1 R2 R4\n' + QA + 'R3 only in the Q&A section\n', '03b-plan-addendum-1.md': 'T-A1 covers R3\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: the Q&A cut applies to each file on its own (the addendum text after the main file Q&A line still counts)', r.status === 0, r.stdout + r.stderr);
dir = roundItem('round-qa-gap', { '03-implementation-plan.md': 'T1 R1 R2 R4\n' + QA + 'R3 below the Q&A line\n', '03b-plan-addendum-1.md': 'nothing here\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: text below the Q&A line of the main file does not count', r.status === 1 && /R3: missing/.test(r.stdout), r.stdout);
dir = roundItem('round-alone', { '03-implementation-plan.md': 'T1 R1 R2 R3 R4\n', '03b-plan-notes.md': 'nothing here\n' });
r = roundCheck(dir, 'plan', '03b-plan-notes.md');
check('round: a file with another name is checked alone, as before', r.status === 1 && /R1: missing in 03b-plan-notes\.md/.test(r.stdout) && !/with the main file/.test(r.stdout), r.stdout);
dir = roundItem('round-sec', { '02-technical-spec.md': '- SEC1. Rate limit the login.\n', '03-implementation-plan.md': 'T1 R1 R2 R3 R4 SEC1\n', '03b-plan-addendum-1.md': 'T-A1 README only\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: a security requirement SEC1 named in the main plan is enough for the addendum', r.status === 0, r.stdout + r.stderr);
dir = roundItem('round-sec-gap', { '02-technical-spec.md': '- SEC1. Rate limit the login.\n', '03-implementation-plan.md': 'T1 R1 R2 R3 R4\n', '03b-plan-addendum-1.md': 'T-A1 README only\n' });
r = roundCheck(dir, 'plan', '03b-plan-addendum-1.md');
check('round: SEC1 named nowhere is a gap', r.status === 1 && /SEC1: missing in 03b-plan-addendum-1\.md with the main file/.test(r.stdout), r.stdout);

// the Task list of a spec (Light path, or the planner was skipped) must name every SEC#, PERF#, A11Y# and PRIV#
const specWith = (tasks) => '# Spec\nTraceability: R1 R2 R3 R4\n\n## Security requirements\n- SEC1. Rate limit the login.\n- SEC2. Hash the passwords.\n\n## Performance\n- PERF1. Login answers in 1 s.\n\n' + tasks;
dir = item('tl-ok', { '01-requirement.md': req(goodTable), '02-technical-spec.md': specWith('## Task list\n| T1 | build | R1 R2 SEC1 PERF1 |\n| T2 | hash | R3 R4 SEC2 |\n') });
r = run('check', dir, 'spec');
check('task list: a spec whose Task list names every SEC# and PERF# passes', r.status === 0 && /appears in the Task list/.test(r.stdout), r.stdout + r.stderr);
dir = item('tl-gap', { '01-requirement.md': req(goodTable), '02-technical-spec.md': specWith('## Task list\n| T1 | build | R1 R2 R3 R4 SEC1 PERF1 |\n') });
r = run('check', dir, 'spec');
check('task list: a SEC# that the Task list does not name is a gap', r.status === 1 && /GAP: SEC2: missing in the Task list of 02-technical-spec\.md/.test(r.stdout) && !/SEC1:|PERF1:/.test(r.stdout), r.stdout);
dir = item('tl-none', { '01-requirement.md': req(goodTable), '02-technical-spec.md': specWith('') });
r = run('check', dir, 'spec');
check('task list: a spec without a Task list is checked as before (no SEC# or PERF# is demanded)', r.status === 0 && !/Task list/.test(r.stdout), r.stdout + r.stderr);
dir = item('tl-next', { '01-requirement.md': req(goodTable), '02-technical-spec.md': specWith('## Task list\n| T1 | build | R1 R2 R3 R4 SEC1 |\n\n## Notes\nSEC2 and PERF1 are only named here.\n') });
r = run('check', dir, 'spec');
check('task list: an ID named only after the next heading does not count', r.status === 1 && /SEC2: missing in the Task list/.test(r.stdout) && /PERF1: missing in the Task list/.test(r.stdout), r.stdout);
dir = item('tl-numbered', { '01-requirement.md': req(goodTable), '02-technical-spec.md': specWith('### 7. Task list\n| T1 | all | R1 R2 R3 R4 SEC1 SEC2 PERF1 |\n') });
r = run('check', dir, 'spec');
check('task list: a numbered heading "7. Task list" is found', r.status === 0 && /appears in the Task list/.test(r.stdout), r.stdout + r.stderr);
dir = item('tl-priv', { '01-requirement.md': req(goodTable), '02-technical-spec.md': specWith('## Task list\n| T1 | all | R1 R2 R3 R4 SEC1 SEC2 PERF1 |\n').replace('## Performance', '## Data protection\n- PRIV1. Keep emails private.\n\n## Performance') });
r = run('check', dir, 'spec');
check('task list: a PRIV# that the Task list does not name is a gap', r.status === 1 && /PRIV1: missing in the Task list/.test(r.stdout), r.stdout);

const bad = (name, row, expect) => {
  const d = item(name, { '01-requirement.md': req(goodTable + '\n' + row) });
  const out = run('check', d, 'requirement');
  check(name, out.status === 1 && expect.test(out.stdout), out.stdout + out.stderr);
};
bad('out of scope without the CEO confirmation fails', '| S5 | "Ten languages" | - | out of scope |', /S5: out of scope without/);
bad('an open question row fails', '| S5 | "Which database?" | - | question |', /S5: open question/);
bad('covered by an unknown R# fails', '| S5 | "Reports" | R7 | covered |', /S5: covered by R7, which does not exist/);
bad('covered without any R# fails', '| S5 | "Reports" | - | covered |', /S5: marked covered but lists no R#/);
bad('an invalid status fails', '| S5 | "Reports" | R1 | done |', /S5: invalid status "done"/);

dir = item('notable', { '01-requirement.md': '# Requirement\n- R1. Something.\n' });
r = run('check', dir, 'requirement');
check('no Raw coverage table fails', r.status === 1 && /no "Raw coverage" table/.test(r.stdout), r.stdout);

dir = item('noR', { '01-requirement.md': '# Requirement\nNo numbered requirements.\n', '02-technical-spec.md': 'text\n' });
r = run('check', dir, 'spec');
check('no R# in the requirement fails', r.status === 1 && /no requirements/.test(r.stdout), r.stdout);

const tableReq = '# Requirement\n| ID | Text |\n|---|---|\n| R1 | One |\n| R2 | Two |\n';
dir = item('tablereq', { '01-requirement.md': tableReq, '02-technical-spec.md': 'R1 R2\n' });
r = run('check', dir, 'spec');
check('R# defined in a table are found', r.status === 0, r.stdout + r.stderr);

// split
const partReq = path.join(dir, '..', 'splitreq.md');
fs.writeFileSync(partReq, req(goodTable));
const part1 = path.join(base, 'part1.md');
const part2 = path.join(base, 'part2.md');
fs.writeFileSync(part1, 'Part 1 of 2\nS1: People must be able to sign up\nS2: The page should look modern\n');
fs.writeFileSync(part2, 'Part 2 of 2; comes after part 1\nS4: "Login comes later"\n');
r = run('split', partReq, part1, part2);
check('split check passes when every part statement is in its file', r.status === 0, r.stdout + r.stderr);

fs.writeFileSync(part2, 'Part 2 of 2\nS4: something else entirely\n');
r = run('split', partReq, part1, part2);
check('split check fails when the statement text is missing', r.status === 1 && /S4: not found in the file of part 2/.test(r.stdout), r.stdout);

fs.writeFileSync(part2, 'Part 2 of 2\nLogin comes later (no label)\n');
r = run('split', partReq, part1, part2);
check('split check fails when the S# label is missing', r.status === 1 && /S4: not found/.test(r.stdout), r.stdout);

r = run('split', partReq, part1);
check('split check fails when a part file is not given', r.status === 1 && /part 2 was not given|file of part 2/.test(r.stdout), r.stdout);

const noParts = path.join(base, 'noparts.md');
fs.writeFileSync(noParts, req('| S1 | "x" | R1 | covered |'));
r = run('split', noParts, part1);
check('split check without any "part N" row fails', r.status === 1 && /no row with the status/.test(r.stdout), r.stdout);

// a split item and its parts (a part has parent.json instead of its own 01-requirement.md)
const splitReq = (extraR) =>
  '# Requirement\n\n## 4. Detailed functional requirements\n- R1 [part 1] Signup form.\n- R2 [part 1] Signup API.\n- R3 [part 2] Login form.\n- R4 [part 2] Logout.\n' +
  (extraR || '') + '\n## Raw coverage\n| ID | Statement | Covered by | Status |\n|---|---|---|---|\n| S1 | "Signup" | - | part 1 |\n| S2 | "Login" | - | part 2 |\n\n## Open questions\n- (none)\n' + QA + '- Q: x\n';
dir = item('split-ok', { '01-requirement.md': splitReq() });
r = run('check', dir, 'requirement');
check('a split item with every requirement labelled passes', r.status === 0, r.stdout + r.stderr);
dir = item('split-unlabelled', { '01-requirement.md': splitReq('- R5 A requirement without a part label.\n') });
r = run('check', dir, 'requirement');
check('a split item with an unlabelled requirement fails', r.status === 1 && /R5: no \[part N\] label/.test(r.stdout), r.stdout);

const parentDir = item('parent', { '01-requirement.md': splitReq() });
const child = (name, part, files) => item(name, Object.assign({ 'parent.json': JSON.stringify({ parent: parentDir, part }) }, files));
dir = child('child1', 1, { '02-technical-spec.md': 'Covers R1 and R2 only.\n' });
r = run('check', dir, 'spec');
check('a part passes when its own requirements appear (the other part is not demanded)', r.status === 0 && /part 1/.test(r.stdout), r.stdout + r.stderr);
dir = child('child2', 2, { '02-technical-spec.md': 'Covers R3 only.\n' });
r = run('check', dir, 'spec');
check('a part names its missing requirement and not the other part\'s', r.status === 1 && /R4: missing/.test(r.stdout) && !/R1:|R2:|R3:/.test(r.stdout), r.stdout);
dir = child('child3', 1, {});
r = run('check', dir, 'requirement');
check('the requirement stage of a part passes when it has labelled requirements', r.status === 0 && /part 1 has 2 requirement/.test(r.stdout), r.stdout + r.stderr);
dir = child('child4', 7, { '02-technical-spec.md': 'x\n' });
r = run('check', dir, 'spec');
check('a part with no labelled requirement is a gap', r.status === 1 && /no requirement is labelled \[part 7\]/.test(r.stdout), r.stdout);
dir = item('child5', { 'parent.json': JSON.stringify({ parent: path.join(base, 'no-such-parent'), part: 1 }), '02-technical-spec.md': 'R1\n' });
r = run('check', dir, 'spec');
check('a missing parent folder: exit 2', r.status === 2, r.stdout + r.stderr);
dir = item('child6', { 'parent.json': '{ not json', '02-technical-spec.md': 'R1\n' });
r = run('check', dir, 'spec');
check('an invalid parent.json: exit 2', r.status === 2, r.stdout + r.stderr);
dir = item('child7', { 'parent.json': JSON.stringify({ parent: parentDir }), '02-technical-spec.md': 'R1\n' });
r = run('check', dir, 'spec');
check('a parent.json without a part number: exit 2', r.status === 2, r.stdout + r.stderr);
dir = item('own-wins', { 'parent.json': JSON.stringify({ parent: parentDir, part: 2 }), '01-requirement.md': req(goodTable), '02-technical-spec.md': 'R1 R2 R3-R4\n' });
r = run('check', dir, 'spec');
check('an item with its own 01-requirement.md ignores parent.json (old behaviour is unchanged)', r.status === 0, r.stdout + r.stderr);

// size guide: a flat KB per stage file (spec 35, test plan 35, plan 30, handoff 8, ...); flagged when more than 50% over
const kbText = (kb) => 'x'.repeat(Math.round(kb * 1024)) + '\n';
// the spec guide is 35 KB, so a spec is flagged above 52.5 KB
dir = item('size-ok', { '02-technical-spec.md': kbText(34) });
r = run('size', dir);
check('size: a file within its guide is OK (exit 0)', r.status === 0 && /^OK\s+02-technical-spec\.md/m.test(r.stdout) && /PASS/.test(r.stdout), r.stdout + r.stderr);
dir = item('size-warn-but-ok', { '02-technical-spec.md': kbText(50) });
r = run('size', dir);
check('size: a file up to 50% over the guide is still OK', r.status === 0 && /^OK\s+02-technical-spec\.md/m.test(r.stdout), r.stdout + r.stderr);
dir = item('size-over', { '02-technical-spec.md': kbText(55) });
r = run('size', dir);
check('size: a file more than 50% over the guide is flagged (exit 1)', r.status === 1 && /^OVER\s+02-technical-spec\.md/m.test(r.stdout) && /\+5\d%/.test(r.stdout) && /GAP: 1 stage file/.test(r.stdout), r.stdout + r.stderr);
dir = item('size-two', { '02-technical-spec.md': kbText(36), '03-implementation-plan.md': kbText(46) });
r = run('size', dir);
check('size: only the file that is too big is flagged (plan 46 KB against 30 KB)', r.status === 1 && /^OVER\s+03-implementation-plan\.md/m.test(r.stdout) && /^OK\s+02-technical-spec\.md/m.test(r.stdout), r.stdout + r.stderr);
dir = item('size-qa', { '05-test-plan.md': kbText(2) + QA + kbText(500) });
r = run('size', dir);
check('size: only the text above the Q&A section counts', r.status === 0 && /^OK\s+05-test-plan\.md/m.test(r.stdout), r.stdout + r.stderr);
for (const [stage, kb] of [['requirement', 25], ['feasibility', 6], ['spec', 35], ['test-plan', 35], ['plan', 30], ['handoff', 8], ['gate', 6], ['review', 12], ['test-report', 25], ['release-notes', 14], ['release-record', 14]]) {
  r = run('size', dir, '--guide', stage);
  check('size --guide ' + stage + ' prints ' + kb, r.status === 0 && r.stdout.trim() === String(kb), r.stdout + r.stderr);
}
r = run('size', dir, '--guide', 'nonsense');
check('size --guide with an unknown stage: exit 2', r.status === 2, r.stdout + r.stderr);
r = run('size', path.join(base, 'no-such-folder'));
check('size: an unreadable folder: exit 2', r.status === 2, r.stdout + r.stderr);
dir = child('size-part', 1, { '02-technical-spec.md': kbText(34) });
r = run('size', dir);
check('size: works for a part item that has no requirement file of its own', r.status === 0 && /^OK\s+02-technical-spec\.md/m.test(r.stdout), r.stdout + r.stderr);
dir = item('size-none', {});
r = run('size', dir);
check('size: an item without stage files yet passes', r.status === 0 && /PASS/.test(r.stdout), r.stdout + r.stderr);
r = run('size', dir, '--bogus');
check('size: an unknown option: exit 2', r.status === 2, r.stdout + r.stderr);

r = run();
check('no arguments: usage and exit 2', r.status === 2 && /usage/.test(r.stderr), r.stdout + r.stderr);
r = run('check', dir, 'nonsense');
check('an unknown stage: exit 2', r.status === 2, r.stdout + r.stderr);
r = run('check', path.join(base, 'does-not-exist'), 'requirement');
check('an unreadable requirement file: exit 2', r.status === 2, r.stdout + r.stderr);
r = run('check', dir, 'spec', '--file');
check('--file without a path: exit 2', r.status === 2, r.stdout + r.stderr);

// security requirements SEC#: defined in the spec, must be named in the test plan, the plan, the test report and the security review
const secSpec = '# Spec\nTraceability: R1 R2 R3-R4\n\n## Security requirements\n| ID | Threat | Control | Check |\n|---|---|---|---|\n| SEC1 | anonymous caller | login required | TAC5 |\n| SEC2 | tampered input | server-side checks | TAC6 |\n- SEC3. Secrets never logged.\n' + QA + 'SEC9 only in the Q&A section\n';
dir = item('sec-ok', {
  '01-requirement.md': req(goodTable),
  '02-technical-spec.md': secSpec,
  '05-test-plan.md': 'TC1 R1; TC2 R2; TC3 R3; TC4 R4; SEC1 attack case; SEC2 attack case; SEC3 log check\n',
  '04d-security-review.md': 'SEC1 verified; SEC2 verified; SEC3 verified\n',
});
r = run('check', dir, 'test-plan');
check('sec: a test plan that names every SEC# passes', r.status === 0 && /every security requirement \(3\) appears/.test(r.stdout), r.stdout + r.stderr);
r = run('check', dir, 'security');
check('sec: the security review stage passes without an R# check', r.status === 0 && !/every requirement/.test(r.stdout) && /every security requirement \(3\)/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, '05-test-plan.md'), 'TC1 R1; TC2 R2; TC3 R3; TC4 R4; SEC1 attack case\n');
r = run('check', dir, 'test-plan');
check('sec: a missing SEC# fails and is named (SEC2 and SEC3, not SEC1)', r.status === 1 && /SEC2: missing in 05-test-plan.md/.test(r.stdout) && /SEC3: missing/.test(r.stdout) && !/SEC1:/.test(r.stdout), r.stdout);
check('sec: SEC9 in the spec Q&A section is not required', !/SEC9/.test(r.stdout), r.stdout);
fs.writeFileSync(path.join(dir, '04d-security-review.md'), 'SEC1 verified\n' + QA + 'SEC2 SEC3 only in the Q&A section\n');
r = run('check', dir, 'security');
check('sec: only the text above the Q&A section of the security review counts', r.status === 1 && /SEC2: missing in 04d-security-review.md/.test(r.stdout), r.stdout);
r = run('check', dir, 'spec');
check('sec: the spec stage itself has no SEC# check', r.status === 0, r.stdout + r.stderr);
dir = item('sec-none', { '01-requirement.md': req(goodTable), '02-technical-spec.md': 'R1 R2 R3 R4\n', '05-test-plan.md': 'R1 R2 R3 R4\n', '04d-security-review.md': 'nothing\n' });
r = run('check', dir, 'test-plan');
check('sec: a spec without SEC# adds no gap', r.status === 0 && !/security requirement/.test(r.stdout), r.stdout + r.stderr);
r = run('check', dir, 'security');
check('sec: security stage with no SEC# in the spec passes and says so', r.status === 0 && /no security requirement SEC# is defined/.test(r.stdout), r.stdout + r.stderr);
dir = item('sec-nospec', { '01-requirement.md': req(goodTable), '05-test-plan.md': 'R1 R2 R3 R4\n' });
r = run('check', dir, 'test-plan');
check('sec: no spec file in the folder adds no gap', r.status === 0, r.stdout + r.stderr);
dir = item('sec-part', { 'parent.json': JSON.stringify({ parent: item('sec-parent', { '01-requirement.md': req(goodTable) }), part: 1 }), '02-technical-spec.md': secSpec, '05-test-plan.md': 'R1 R2 SEC1 SEC2 SEC3\n' });
r = run('check', dir, 'test-plan');
check('sec: a part item checks R# of its part and its own SEC#', r.status === 0 && /of part 1 appears and every security requirement \(3\)/.test(r.stdout), r.stdout + r.stderr);
r = run('size', dir, '--guide', 'security');
check('size --guide security prints 12', r.status === 0 && r.stdout.trim() === '12', r.stdout + r.stderr);

// non-English text: only the English markers matter (R1, S1, SEC1, the table rows and the status words)
const hindiReq =
  '# आवश्यकता\n\n## 5. विस्तृत आवश्यकताएँ\n- R1. उपयोगकर्ता अपना खाता बना सके।\n- R2. पासवर्ड कम से कम 8 अक्षर का हो।\n\n## Raw coverage\n| ID | Statement | Covered by | Status |\n|---|---|---|---|\n| S1 | "उपयोगकर्ता साइन अप कर सके" | R1 | covered |\n| S2 | "पासवर्ड मज़बूत हो" | R2 | covered |\n';
const gujaratiSpec = '# ટેકનિકલ સ્પેક\nટ્રેસેબિલિટી: R1 અને R2\n\n| ID | ખતરો | નિયંત્રણ |\n|---|---|---|\n| SEC1 | અનધિકૃત ઍક્સેસ | લૉગિન જરૂરી |\n';
dir = item('lang-hi', { '01-requirement.md': hindiReq, '02-technical-spec.md': gujaratiSpec, '05-test-plan.md': 'TC1 R1 पास; TC2 R2 पास; SEC1 सुरक्षा परीक्षण\n' });
r = run('check', dir, 'requirement');
check('language: a Hindi requirement with English markers passes the requirement check', r.status === 0, r.stdout + r.stderr);
r = run('check', dir, 'spec');
check('language: a Gujarati spec that names R1 and R2 passes', r.status === 0, r.stdout + r.stderr);
r = run('check', dir, 'test-plan');
check('language: a Hindi test plan naming R1, R2 and SEC1 passes with the SEC# proof', r.status === 0 && /every security requirement \(1\) appears/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, '05-test-plan.md'), 'TC1 R1 पास; SEC1 सुरक्षा परीक्षण\n');
r = run('check', dir, 'test-plan');
check('language: a missing R2 in a Hindi file is still found and named', r.status === 1 && /R2: missing in 05-test-plan.md/.test(r.stdout), r.stdout);
fs.writeFileSync(path.join(dir, '01-requirement.md'), hindiReq.replace('| S2 | "पासवर्ड मज़बूत हो" | R2 | covered |', '| S2 | "पासवर्ड मज़बूत हो" | R9 | covered |'));
r = run('check', dir, 'requirement');
check('language: a bad coverage row in a Hindi requirement is still caught (R9 does not exist)', r.status === 1 && /S2: covered by R9, which does not exist/.test(r.stdout), r.stdout);

// performance PERF# and accessibility A11Y# requirements: same rule as SEC# (test plan, plan, test report; not the security review)
const nfrSpec = '# Spec\nR1 R2 R3-R4\n\n## Performance and accessibility requirements\n| ID | What | Target |\n|---|---|---|\n| PERF1 | list of 10000 rows | under 1 s |\n| PERF2 | export | under 5 s |\n| A11Y1 | form errors | tied to the field |\n- A11Y2. Keyboard use of the dialog.\n' + QA + 'PERF9 only in the Q&A section\n';
dir = item('nfr-ok', { '01-requirement.md': req(goodTable), '02-technical-spec.md': nfrSpec, '05-test-plan.md': 'R1 R2 R3 R4 PERF1 PERF2 A11Y1 A11Y2\n', '04d-security-review.md': 'nothing about performance\n' });
r = run('check', dir, 'test-plan');
check('nfr: a test plan that names every PERF# and A11Y# passes', r.status === 0 && /every performance requirement \(2\) appears/.test(r.stdout) && /every accessibility requirement \(2\) appears/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, '05-test-plan.md'), 'R1 R2 R3 R4 PERF1 A11Y1\n');
r = run('check', dir, 'test-plan');
check('nfr: a missing PERF# and a missing A11Y# fail and are named', r.status === 1 && /PERF2: missing in 05-test-plan.md/.test(r.stdout) && /A11Y2: missing in 05-test-plan.md/.test(r.stdout) && !/PERF1:|A11Y1:/.test(r.stdout), r.stdout);
check('nfr: PERF9 in the spec Q&A section is not required', !/PERF9/.test(r.stdout), r.stdout);
r = run('check', dir, 'security');
check('nfr: the security review does not need PERF# or A11Y#', r.status === 0 || !/PERF|A11Y/.test(r.stdout), r.stdout);
dir = item('nfr-report', { '01-requirement.md': req(goodTable), '02-technical-spec.md': nfrSpec, '06-test-report.md': 'R1 R2 R3 R4 PERF1 PERF2 A11Y1\n' });
r = run('check', dir, 'test-report');
check('nfr: the test report must also name every A11Y#', r.status === 1 && /A11Y2: missing in 06-test-report.md/.test(r.stdout), r.stdout);
dir = item('nfr-plan', { '01-requirement.md': req(goodTable), '02-technical-spec.md': nfrSpec, '03-implementation-plan.md': 'T1 R1 R2 R3 R4 PERF1 PERF2 A11Y1 A11Y2\n' });
r = run('check', dir, 'plan');
check('nfr: the plan stage passes when every ID is named', r.status === 0, r.stdout + r.stderr);
dir = item('nfr-spec', { '01-requirement.md': req(goodTable), '02-technical-spec.md': nfrSpec });
r = run('check', dir, 'spec');
check('nfr: the spec stage itself has no PERF#/A11Y# check', r.status === 0, r.stdout + r.stderr);

// data protection PRIV#: like SEC# it must appear in the test plan, the plan, the test report and the security review
const privSpec = '# Spec\nR1 R2 R3-R4\n\n## Data protection and compliance requirements\n| ID | Data | Check |\n|---|---|---|\n| PRIV1 | email address | audit entry holds no email |\n| PRIV2 | export | CSV deleted after 24 h |\n' + QA + 'PRIV9 only in the Q&A section\n';
dir = item('priv-ok', { '01-requirement.md': req(goodTable), '02-technical-spec.md': privSpec, '05-test-plan.md': 'R1 R2 R3 R4 PRIV1 PRIV2\n', '04d-security-review.md': 'PRIV1 verified, PRIV2 to confirm with the compliance owner\n' });
r = run('check', dir, 'test-plan');
check('priv: a test plan that names every PRIV# passes', r.status === 0 && /every data protection requirement \(2\) appears/.test(r.stdout), r.stdout + r.stderr);
r = run('check', dir, 'security');
check('priv: the security review that names every PRIV# passes', r.status === 0 && /every data protection requirement \(2\)/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, '04d-security-review.md'), 'PRIV1 verified\n');
r = run('check', dir, 'security');
check('priv: a PRIV# missing in the security review fails and is named', r.status === 1 && /PRIV2: missing in 04d-security-review.md/.test(r.stdout) && !/PRIV9/.test(r.stdout), r.stdout);
fs.writeFileSync(path.join(dir, '05-test-plan.md'), 'R1 R2 R3 R4 PRIV1\n');
r = run('check', dir, 'test-plan');
check('priv: a PRIV# missing in the test plan fails and is named', r.status === 1 && /PRIV2: missing in 05-test-plan.md/.test(r.stdout), r.stdout);
dir = item('priv-none', { '01-requirement.md': req(goodTable), '02-technical-spec.md': 'R1 R2 R3 R4\nPrivacy: none, no personal data (evidence).\n', '05-test-plan.md': 'R1 R2 R3 R4\n' });
r = run('check', dir, 'test-plan');
check('priv: a spec without PRIV# adds no gap', r.status === 0 && !/data protection/.test(r.stdout), r.stdout + r.stderr);

// batch of Bug / Defect fixes: batch.json in the lead item, requirements labelled with the member number
const batchTable = '| ID | Statement | Covered by | Status |\n|---|---|---|---|\n| S1 | "Signup shows 500" | R1 | covered |\n| S2 | "Login loses the name" | R2 | covered |\n| S3 | "Nothing else may break" | R3 | covered |\n';
const batchReq = (r1, r2) =>
  '# Problem statement\n\n## Requirements\n- R1 ' + r1 + '. After the fix, signup answers 400.\n- R2 ' + r2 + '. After the fix, login keeps the name.\n- R3. Existing signup and login tests still pass.\n\n## Raw coverage\n' + batchTable;
dir = item('batch-ok', { '01-requirement.md': batchReq('[BUG003]', '[BUG004]'), 'batch.json': JSON.stringify({ members: ['BUG003', 'BUG004'] }) });
r = run('check', dir, 'requirement');
check('batch: every member has a labelled requirement', r.status === 0 && /every batch member \(2\)/.test(r.stdout), r.stdout + r.stderr);
dir = item('batch-miss', { '01-requirement.md': batchReq('[BUG003]', '[BUG003]'), 'batch.json': JSON.stringify({ members: ['BUG003', 'BUG004'] }) });
r = run('check', dir, 'requirement');
check('batch: a member with no labelled requirement fails and is named', r.status === 1 && /BUG004: no requirement is labelled \[BUG004\]/.test(r.stdout) && !/BUG003:/.test(r.stdout), r.stdout);
dir = item('batch-extra', { '01-requirement.md': batchReq('[BUG003]', '[DEF009]'), 'batch.json': JSON.stringify({ members: ['BUG003'] }) });
r = run('check', dir, 'requirement');
check('batch: a label of a non-member fails', r.status === 1 && /\[DEF009\] is labelled on a requirement but is not a member/.test(r.stdout), r.stdout);
dir = item('batch-none', { '01-requirement.md': batchReq('', '') });
r = run('check', dir, 'requirement');
check('no batch.json: the requirement check is the normal one', r.status === 0 && !/batch member/.test(r.stdout), r.stdout + r.stderr);
dir = item('batch-badjson', { '01-requirement.md': batchReq('[BUG003]', '[BUG004]'), 'batch.json': '{ not json' });
r = run('check', dir, 'requirement');
check('batch: invalid batch.json: exit 2', r.status === 2, r.stdout + r.stderr);
dir = item('batch-badmembers', { '01-requirement.md': batchReq('[BUG003]', '[BUG004]'), 'batch.json': JSON.stringify({ members: ['bug3'] }) });
r = run('check', dir, 'requirement');
check('batch: a member that is not an item number: exit 2', r.status === 2, r.stdout + r.stderr);
dir = item('batch-later', { '01-requirement.md': batchReq('[BUG003]', '[BUG004]'), 'batch.json': JSON.stringify({ members: ['BUG003', 'BUG004'] }), '04-dev-handoff.md': 'R1 R2 R3\n' });
r = run('check', dir, 'handoff');
check('batch: the later stages check R# as usual', r.status === 0, r.stdout + r.stderr);
dir = item('batch-labelinline', { '01-requirement.md': batchReq('', '[BUG004]') .replace('- R3.', '- R3 mentions [BUG003] in text only.'), 'batch.json': JSON.stringify({ members: ['BUG003', 'BUG004'] }) });
r = run('check', dir, 'requirement');
check('batch: a label on a requirement line counts, so R3 labelled [BUG003] covers that member', r.status === 0, r.stdout);

// the design and plan (02-design-and-plan.md) is the spec of a new item; it always carries the Task list
dir = item('dp-ok', { '01-requirement.md': req(goodTable), '02-design-and-plan.md': specWith('## Task list\n| T1 | build | R1 R2 SEC1 PERF1 |\n| T2 | hash | R3 R4 SEC2 |\n') });
r = run('check', dir, 'spec');
check('design and plan: the new file name is checked as the spec', r.status === 0 && /appears in the Task list/.test(r.stdout) && /02-design-and-plan\.md/.test(r.stdout), r.stdout + r.stderr);
dir = item('dp-gap', { '01-requirement.md': req(goodTable), '02-design-and-plan.md': specWith('## Task list\n| T1 | build | R1 R2 R3 R4 SEC1 PERF1 |\n') });
r = run('check', dir, 'spec');
check('design and plan: a SEC# missing in its Task list is a gap', r.status === 1 && /GAP: SEC2: missing in the Task list of 02-design-and-plan\.md/.test(r.stdout), r.stdout);
dir = item('dp-notasks', { '01-requirement.md': req(goodTable), '02-design-and-plan.md': specWith('') });
r = run('check', dir, 'spec');
check('design and plan: without a Task list it fails (there is no separate plan)', r.status === 1 && /"Task list" section is missing in 02-design-and-plan\.md/.test(r.stdout), r.stdout + r.stderr);
dir = item('dp-both', { '01-requirement.md': req(goodTable), '02-technical-spec.md': 'old', '02-design-and-plan.md': specWith('## Task list\n| T1 | build | R1 R2 R3 R4 SEC1 SEC2 PERF1 |\n') });
r = run('check', dir, 'spec');
check('design and plan: when both names exist the new one is used', r.status === 0, r.stdout + r.stderr);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
