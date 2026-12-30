'use strict';
// Tests for skills/workspace-guide/stage-close.js.  Run:  node tests/stages/stage-close.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'stage-close.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-stageclose-'));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}

const QA = '## CEO Q&A and decision (written by the orchestrator)\n';
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const aboveQa = (t) => (t.indexOf(QA) < 0 ? t : t.slice(0, t.indexOf(QA)));

function item(name, files) {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), t);
  return dir;
}
const statusWith = (rows) =>
  '# STATUS - CR001\n\n- Current stage: x\n\n## Stages\n| Stage | File | State | Approved by CEO (date) | Hash |\n|---|---|---|---|---|\n' + rows.join('\n') + '\n\n## Loop counters\n| Loop | Used | Cap |\n|---|---|---|\n| a | 0 | 3 |\n';

// ---- hash
const text = '# Requirement\n- R1. One.\n' + QA + '- Q: later text\n';
const f = path.join(base, 'h.md');
fs.writeFileSync(f, text);
let r = run('hash', f);
check('hash is the SHA-256 of the text above the Q&A heading', r.status === 0 && r.stdout.trim() === sha(aboveQa(text)), r.stdout + r.stderr);
// the command the orchestrator typed by hand before
const old = spawnSync('node', ['-e', "const fs=require('fs'),c=require('crypto');const t=fs.readFileSync(process.argv[1],'utf8');const m='## CEO Q&A and decision (written by the orchestrator)';const i=t.indexOf(m);console.log(c.createHash('sha256').update(i<0?t:t.slice(0,i)).digest('hex'))", f], { encoding: 'utf8' });
check('hash equals the old hand-typed command (earlier approvals stay valid)', r.stdout.trim() === old.stdout.trim(), r.stdout + old.stdout);
fs.writeFileSync(f, '# no heading\n');
r = run('hash', f);
check('without the heading the whole file is hashed', r.stdout.trim() === sha('# no heading\n'), r.stdout);
r = run('hash', path.join(base, 'nope.md'));
check('hash of an unreadable file: exit 2', r.status === 2, r.stdout + r.stderr);

// ---- verify
const reqT = '# Requirement\n- R1. One.\n' + QA + 'approved text\n';
const specT = '# Spec\nR1\n';
const notesT = '# Notes\n';
const recordT = '# Record\n';
let dir = item('v-ok', {
  '01-requirement.md': reqT,
  '02-technical-spec.md': specT,
  '07-release-notes.md': notesT,
  '08-release-record.md': recordT,
});
fs.writeFileSync(
  path.join(dir, 'STATUS.md'),
  statusWith([
    '| Requirement (BA) | 01-requirement.md | approved | 2026-10-16 (re-approved) | ' + sha(aboveQa(reqT)) + ' |',
    '| Technical spec (TL) | 02-technical-spec.md | approved | 2026-10-16 | ' + sha(specT) + ' |',
    '| QA test design | 05-test-plan.md | not started | | |',
    '| Release | 07-release-notes.md, 08-release-record.md | approved | 2026-10-17 | 07: ' + sha(notesT) + '; 08: ' + sha(recordT) + ' |',
  ]),
);
r = run('verify', dir);
check('verify passes when every approved file is unchanged', r.status === 0 && /PASS: 4 approved file\(s\) unchanged \(1 stage row/.test(r.stdout), r.stdout + r.stderr);
check('verify lists every file as OK, including the two release files', (r.stdout.match(/^OK /gm) || []).length === 4 && /OK\s+08-release-record.md/.test(r.stdout), r.stdout);

fs.appendFileSync(path.join(dir, '01-requirement.md'), 'more text below the Q&A\n');
r = run('verify', dir);
check('text added below the Q&A heading does not change the hash', r.status === 0, r.stdout);

fs.writeFileSync(path.join(dir, '02-technical-spec.md'), '# Spec\nR1 changed\n');
r = run('verify', dir);
check('a changed approved file: exit 1 and it is named', r.status === 1 && /CHANGED 02-technical-spec.md/.test(r.stdout) && /OK\s+01-requirement.md/.test(r.stdout), r.stdout);

fs.rmSync(path.join(dir, '08-release-record.md'));
r = run('verify', dir);
check('a missing approved file: exit 1 and it is named', r.status === 1 && /MISSING 08-release-record.md/.test(r.stdout), r.stdout);

dir = item('v-unpaired', { '07-release-notes.md': notesT, '08-release-record.md': recordT });
fs.writeFileSync(path.join(dir, 'STATUS.md'), statusWith(['| Release | 07-release-notes.md, 08-release-record.md | approved | 2026-10-17 | ' + sha(notesT) + ' |']));
r = run('verify', dir);
check('two files with one hash cannot be paired: exit 1', r.status === 1 && /UNPAIRED/.test(r.stdout), r.stdout);

// a part of a split item: no own requirement file, the parent's is used
const parent = item('v-parent', { '01-requirement.md': reqT });
dir = item('v-part', { 'parent.json': JSON.stringify({ parent, part: 1 }) });
fs.writeFileSync(path.join(dir, 'STATUS.md'), statusWith(['| Requirement (BA) | 01-requirement.md (approved in CR001, part 1) | approved | 2026-10-17 | ' + sha(aboveQa(reqT)) + ' |']));
r = run('verify', dir);
check('a part item checks the parent requirement file', r.status === 0 && /OK\s+01-requirement.md/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(parent, '01-requirement.md'), '# Requirement changed\n');
r = run('verify', dir);
check('a changed parent requirement is reported for the part item', r.status === 1 && /CHANGED 01-requirement.md \(parent file\)/.test(r.stdout), r.stdout);

dir = item('v-nostatus', {});
r = run('verify', dir);
check('no STATUS.md: exit 2', r.status === 2, r.stdout + r.stderr);

// uses only the Stages table
dir = item('v-other-table', { '01-requirement.md': reqT });
fs.writeFileSync(
  path.join(dir, 'STATUS.md'),
  statusWith(['| Requirement (BA) | 01-requirement.md | approved | 2026-10-16 | ' + sha(aboveQa(reqT)) + ' |']) +
    '\n## Approved exceptions (do_not_touch)\n| File | Task | Approved | Status |\n|---|---|---|---|\n| 02-technical-spec.md | t | d | active ' + sha('x') + ' |\n',
);
r = run('verify', dir);
check('rows outside the Stages table are ignored', r.status === 0 && /PASS: 1 approved/.test(r.stdout), r.stdout);

// the request copy in source/ (new items have no 00-raw-item.md): the Request row is checked like any approved file
const requestT = '# Export invoices\nPlease add a CSV export.\n';
dir = item('v-request', { '01-requirement.md': reqT });
fs.mkdirSync(path.join(dir, 'source'), { recursive: true });
fs.writeFileSync(path.join(dir, 'source', 'request.md'), requestT);
fs.writeFileSync(
  path.join(dir, 'STATUS.md'),
  statusWith([
    '| Request | source/request.md | confirmed | 2026-10-21 | ' + sha(requestT) + ' |',
    '| Requirement (BA) | 01-requirement.md | approved | 2026-10-21 | ' + sha(aboveQa(reqT)) + ' |',
  ]),
);
r = run('verify', dir);
check('the Request row (source/request.md) is verified like a stage file', r.status === 0 && /OK\s+source\/request.md/.test(r.stdout) && /PASS: 2 approved/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, 'source', 'request.md'), requestT + 'someone edited the request\n');
r = run('verify', dir);
check('a changed request copy is reported', r.status === 1 && /CHANGED source\/request.md/.test(r.stdout), r.stdout);
fs.rmSync(path.join(dir, 'source', 'request.md'));
r = run('verify', dir);
check('a missing request copy is reported', r.status === 1 && /MISSING source\/request.md/.test(r.stdout), r.stdout);

// non-English text is hashed like any other (UTF-8)
const gujaratiT = '# આવશ્યકતા\nવપરાશકર્તા ખાતું બનાવી શકે.\n' + QA + 'મંજૂર\n';
const gf = path.join(base, 'gu.md');
fs.writeFileSync(gf, gujaratiT);
r = run('hash', gf);
check('language: a Gujarati file is hashed correctly (text above the Q&A heading, UTF-8)', r.status === 0 && r.stdout.trim() === sha(aboveQa(gujaratiT)), r.stdout + r.stderr);

// ---- check
const rules = path.join(base, 'RULES.md');
const goodReq =
  '# Requirement\n\n## 5. Detailed functional requirements\n- R1. One.\n- R2. Two.\n\n## Raw coverage\n| ID | Statement | Covered by | Status |\n|---|---|---|---|\n| S1 | "One" | R1 | covered |\n| S2 | "Two" | R2 | covered |\n';
const specOk = '# Spec\n- Inputs read: 01-requirement.md, ' + rules + '\nTraceability: R1 R2\n';
dir = item('c-ok', { '01-requirement.md': goodReq, '02-technical-spec.md': specOk });
r = run('check', dir, 'spec', '--required', rules);
check('check passes: inputs, ledger and size', r.status === 0 && /PASS inputs/.test(r.stdout) && /PASS ledger/.test(r.stdout) && /PASS size: 02-technical-spec.md/.test(r.stdout) && /PASS: all checks passed/.test(r.stdout), r.stdout + r.stderr);

r = run('check', dir, 'spec');
check('without --required the inputs check is skipped, not failed', r.status === 0 && /SKIP inputs/.test(r.stdout), r.stdout);

r = run('check', dir, 'spec', '--required', rules, path.join(base, 'MISSING-SKILL.md'));
check('a missing required file fails the inputs check and is named', r.status === 1 && /FAIL inputs/.test(r.stdout) && /MISSING-SKILL\.md/.test(r.stdout), r.stdout);

dir = item('c-gap', { '01-requirement.md': goodReq, '02-technical-spec.md': '# Spec\n- Inputs read: x\nR1 only\n' });
r = run('check', dir, 'spec');
check('a ledger gap fails and is named', r.status === 1 && /FAIL ledger/.test(r.stdout) && /R2: missing/.test(r.stdout) && /GAP: 1 check/.test(r.stdout), r.stdout);

dir = item('c-big', { '01-requirement.md': goodReq, '02-technical-spec.md': '# Spec\n- Inputs read: x\nR1 R2\n' + 'x'.repeat(60 * 1024) + '\n' });
r = run('check', dir, 'spec');
check('a file more than 50% over its guide fails the size line', r.status === 1 && /FAIL size: 02-technical-spec.md/.test(r.stdout) && /PASS ledger/.test(r.stdout), r.stdout);

dir = item('c-gate', { '01-requirement.md': goodReq, '04a-build-gate.md': '# Gate\n- Inputs read: x\nok\n' });
r = run('check', dir, 'gate');
check('a stage without a ledger check skips it and still checks the size', r.status === 0 && /SKIP ledger/.test(r.stdout) && /PASS size: 04a-build-gate.md/.test(r.stdout), r.stdout + r.stderr);

dir = item('c-sec', {
  '01-requirement.md': goodReq,
  '02-technical-spec.md': '# Spec\nR1 R2\n| SEC1 | anonymous caller | login required | TAC5 |\n| SEC2 | tampered input | server checks | TAC6 |\n',
  '04d-security-review.md': '# Security review\n- Inputs read: x\nSEC1 verified\n',
});
r = run('check', dir, 'security');
check('the security stage runs the ledger check and names the missing SEC#', r.status === 1 && /FAIL ledger/.test(r.stdout) && /SEC2: missing in 04d-security-review.md/.test(r.stdout) && /PASS size: 04d-security-review.md/.test(r.stdout), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, '04d-security-review.md'), '# Security review\n- Inputs read: x\nSEC1 verified\nSEC2 verified\n');
r = run('check', dir, 'security');
check('the security stage passes when every SEC# is named', r.status === 0 && /PASS ledger/.test(r.stdout), r.stdout + r.stderr);

// feasibility study (02a): inputs and size are checked, there is no ledger check
dir = item('c-feas', { '01-requirement.md': goodReq, '02a-feasibility.md': '# Feasibility\n- Inputs read: x\nVerdict: GO WITH CONDITIONS\n' });
r = run('check', dir, 'feasibility');
check('the feasibility stage runs the inputs and size checks and skips the ledger', r.status === 0 && /SKIP ledger/.test(r.stdout) && /PASS size: 02a-feasibility.md/.test(r.stdout), r.stdout + r.stderr);
dir = item('c-feas-big', { '01-requirement.md': goodReq, '02a-feasibility.md': '# Feasibility\n- Inputs read: x\n' + 'x'.repeat(10 * 1024) + '\n' });
r = run('check', dir, 'feasibility');
check('a feasibility study more than 50% over its 6 KB guide fails the size line', r.status === 1 && /FAIL size: 02a-feasibility.md/.test(r.stdout), r.stdout);

const plan = path.join(base, 'plan-draft.md');
fs.writeFileSync(plan, '# Plan\n- Inputs read: x\nR1 R2\n');
dir = item('c-file', { '01-requirement.md': goodReq });
r = run('check', dir, 'plan', '--file', plan);
check('--file checks a file outside the item folder (size skipped)', r.status === 0 && /PASS ledger/.test(r.stdout) && /SKIP size/.test(r.stdout), r.stdout + r.stderr);

r = run('check', dir, 'nonsense');
check('check with an unknown stage: exit 2', r.status === 2, r.stdout + r.stderr);
r = run();
check('no arguments: usage and exit 2', r.status === 2 && /usage/.test(r.stderr), r.stdout + r.stderr);
r = run('check', dir, 'spec', '--bogus');
check('an unknown option: exit 2', r.status === 2, r.stdout + r.stderr);

// ---- record: the questions and answers, the hash and the STATUS row in one call
{
  const DEC = '# DECISIONS - CR001\n\n| Date | Question | Answer / decision |\n|---|---|---|\n| 2026-11-01 | Which item | CR001 |\n| 2026-11-02 | Q1. Keep the limit at 50? (Yes / No) | Yes |\n| 2026-11-02 | Approval popup (full spec) | Approved (Yes) |\n';
  const specText = '# Spec\n- R1. One.\n';
  const mk = (name, extra) => item(name, Object.assign({ '02-technical-spec.md': specText, 'DECISIONS.md': DEC, 'STATUS.md': statusWith(['| Technical spec (TL) | 02-technical-spec.md | awaiting approval | | |', '| Release | 07-release-notes.md, 08-release-record.md | not started | | |']) }, extra || {}));
  const rd = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
  const specRow = (d) => rd(d, 'STATUS.md').split('\n').find((l) => l.includes('02-technical-spec.md'));

  let d = mk('rec1');
  r = run('record', d, 'spec', '--rows', '2', '--approve', '--note', 'round 1 | 12 tasks');
  let spec = rd(d, '02-technical-spec.md');
  check('record --approve: exit 0 and both lines printed', r.status === 0 && /RECORDED 2 row\(s\) in 02-technical-spec\.md/.test(r.stdout) && /APPROVED 02-technical-spec\.md \d{4}-\d\d-\d\d [0-9a-f]{64}/.test(r.stdout), r.stdout + r.stderr);
  check('record copies the last rows of DECISIONS.md under the Q&A heading, without the date', spec.startsWith(specText) && spec.includes(QA + '\n| Question | Answer |\n|---|---|\n| Q1. Keep the limit at 50? (Yes / No) | Yes |\n| Approval popup (full spec) | Approved (Yes) |\n') && !spec.includes('Which item') && !spec.includes('2026-11-02'), spec);
  check('record --approve writes the state, the date and the hash into the row of STATUS.md', new RegExp('^\\| Technical spec \\(TL\\) \\| 02-technical-spec\\.md \\| approved \\(round 1 12 tasks\\) \\| \\d{4}-\\d\\d-\\d\\d \\| ' + sha(specText + '\n') + ' \\|$').test(specRow(d)), specRow(d));
  check('record --approve leaves the other rows of STATUS.md alone', /\| Release \| 07-release-notes\.md, 08-release-record\.md \| not started \| \| \|/.test(rd(d, 'STATUS.md')), rd(d, 'STATUS.md'));
  fs.writeFileSync(path.join(d, 'STATUS.md'), rd(d, 'STATUS.md').replace('- Current stage: x', '- Current stage: x\n- Last updated: 2020-01-01 00:00'));
  run('record', d, 'spec', '--rows', '0', '--approve');
  check('record --approve refreshes the "Last updated" line', /^- Last updated: \d{4}-\d\d-\d\d \d\d:\d\d$/m.test(rd(d, 'STATUS.md')) && !rd(d, 'STATUS.md').includes('2020-01-01'), rd(d, 'STATUS.md'));
  r = run('verify', d);
  check('verify passes right after record --approve', r.status === 0 && /OK\s+02-technical-spec\.md/.test(r.stdout), r.stdout + r.stderr);

  const rowBefore = specRow(d);
  r = run('record', d, 'spec', '--rows', '1');
  spec = rd(d, '02-technical-spec.md');
  check('a second record appends rows and does not repeat the heading or the table header', r.status === 0 && spec.split(QA).length === 2 && spec.split('| Question | Answer |').length === 2 && spec.trimEnd().endsWith('| Approval popup (full spec) | Approved (Yes) |\n| Approval popup (full spec) | Approved (Yes) |'), spec);
  check('record without --approve leaves STATUS.md as it was, and the hash still fits', specRow(d) === rowBefore && run('verify', d).status === 0, specRow(d));

  d = mk('rec2');
  r = run('record', d, 'spec', '--rows', '9', '--approve');
  check('more rows than DECISIONS.md has: exit 1 and nothing is changed', r.status === 1 && /only 3 row/.test(r.stdout) && rd(d, '02-technical-spec.md') === specText && /awaiting approval/.test(specRow(d)), r.stdout + r.stderr);
  d = item('rec3', { '02-technical-spec.md': specText, 'DECISIONS.md': DEC, 'STATUS.md': statusWith(['| QA test design | 05-test-plan.md | not started | | |']) });
  r = run('record', d, 'spec', '--rows', '1', '--approve');
  check('no row for the file in STATUS.md: exit 1 and the stage file is not touched', r.status === 1 && /no row for 02-technical-spec\.md/.test(r.stdout) && rd(d, '02-technical-spec.md') === specText, r.stdout + r.stderr);

  d = item('rec4', { 'DECISIONS.md': DEC, 'STATUS.md': statusWith(['| Request | source/request.md | not started | | |']) });
  fs.mkdirSync(path.join(d, 'source'));
  fs.writeFileSync(path.join(d, 'source', 'request.md'), '# Title\nThe request.\n');
  r = run('record', d, 'request', '--rows', '1', '--approve');
  check('the request stays an exact copy; its row says "confirmed by CEO" with the hash of the whole file', r.status === 0 && rd(d, path.join('source', 'request.md')) === '# Title\nThe request.\n' && rd(d, 'STATUS.md').includes('| Request | source/request.md | confirmed by CEO | ') && rd(d, 'STATUS.md').includes(sha('# Title\nThe request.\n')) && run('verify', d).status === 0, r.stdout + r.stderr + rd(d, 'STATUS.md'));

  d = mk('rec5', { '07-release-notes.md': '# Notes\n', '08-release-record.md': '# Record\n' });
  run('record', d, 'release-notes', '--rows', '0', '--approve');
  r = run('record', d, 'release-record', '--rows', '0', '--approve');
  check('a row with two files keeps one hash for each ("07: <hash>; 08: <hash>") and verify accepts it', r.status === 0 && rd(d, 'STATUS.md').includes('07: ' + sha('# Notes\n') + '; 08: ' + sha('# Record\n')) && /OK\s+07-release-notes\.md/.test(run('verify', d).stdout) && /OK\s+08-release-record\.md/.test(run('verify', d).stdout), rd(d, 'STATUS.md') + run('verify', d).stdout);

  d = item('rec6', { '02-technical-spec.md': specText + '\n' + QA + '- Q: an older free-text answer\n', 'DECISIONS.md': DEC, 'STATUS.md': statusWith(['| Technical spec (TL) | 02-technical-spec.md | awaiting approval | | |']) });
  r = run('record', d, 'spec', '--rows', '1', '--approve');
  check('an older Q&A section without a table gets the table header before the new rows; the hash is still the text above the heading', r.status === 0 && rd(d, '02-technical-spec.md').includes('- Q: an older free-text answer\n\n| Question | Answer |\n|---|---|\n| Approval popup (full spec) | Approved (Yes) |\n') && specRow(d).includes(sha(specText + '\n')), rd(d, '02-technical-spec.md') + specRow(d));

  // the Hacker lane: one findings file per module (named with --file), the scope and the report
  const findT = '# Findings - Account\n| Row | Verdict | Note |\n|---|---|---|\n| EP1 | V1 | x |\n';
  d = item('rec-pen', { '00-scope.md': '# Scope\n', '03-findings-account.md': findT, '05-assessment-report.md': '# Report\n', 'DECISIONS.md': DEC,
    'STATUS.md': statusWith(['| Scope | 00-scope.md | awaiting approval | | |', '| Module Account | 03-findings-account.md | awaiting approval | | |', '| Report | 05-assessment-report.md | not started | | |']) });
  const okScope = run('record', d, 'scope', '--rows', '0', '--approve');
  const okFind = run('record', d, 'findings', '--file', '03-findings-account.md', '--rows', '1', '--approve');
  const okRep = run('record', d, 'assessment', '--rows', '0', '--approve');
  const v = run('verify', d);
  check('Hacker lane: scope, a module findings file (--file) and the report are recorded, approved and verified', okScope.status === 0 && okFind.status === 0 && okRep.status === 0 && /OK\s+00-scope\.md/.test(v.stdout) && /OK\s+03-findings-account\.md/.test(v.stdout) && /OK\s+05-assessment-report\.md/.test(v.stdout) && v.status === 0 && rd(d, '03-findings-account.md').startsWith(findT) && rd(d, '03-findings-account.md').includes(QA), okScope.stdout + okFind.stdout + okRep.stdout + v.stdout);

  // live run 2026-12-22: a batch file with no STATUS row gets one (before Chains); a 4-column DECISIONS row stays 2 cells
  const DEC4 = '# DECISIONS - PEN001\n\n| Date | Question | Options | Answer |\n|---|---|---|---|\n| 2026-12-22 | Incident? | No / Yes | No |\n| 2026-12-22 | Decision: findings | | auto-approved (Auto mode) |\n';
  d = item('rec-pen2', { '03-findings-report-batch2.md': findT, 'DECISIONS.md': DEC4, '04-chains-and-architecture.md': '# Chains\n',
    'STATUS.md': statusWith(['| Attack surface | 02-attack-surface.md | approved | | |', '| Chains and architecture | 04-chains-and-architecture.md | not started | | |']) });
  r = run('record', d, 'findings', '--file', '03-findings-report-batch2.md', '--rows', '2', '--approve');
  const st = rd(d, 'STATUS.md');
  check('Hacker lane: a findings file with no STATUS row gets its own row before Chains, approved with its hash, and verify passes', r.status === 0 && /\| Findings report-batch2 \| 03-findings-report-batch2\.md \| approved \| \d{4}-\d\d-\d\d \| [0-9a-f]{64} \|\n\| Chains and architecture/.test(st) && /OK\s+03-findings-report-batch2\.md/.test(run('verify', d).stdout), r.stdout + st);
  check('a 4-column DECISIONS row is written as 2 cells: the options in brackets after the question', rd(d, '03-findings-report-batch2.md').includes('| Question | Answer |\n|---|---|\n| Incident? (No / Yes) | No |\n| Decision: findings | auto-approved (Auto mode) |\n'), rd(d, '03-findings-report-batch2.md'));

  r = run('record', d, 'spec');
  check('record without --rows: usage and exit 2', r.status === 2, r.stdout + r.stderr);
  r = run('record', d, 'nonsense', '--rows', '1');
  check('record with an unknown stage: exit 2', r.status === 2, r.stdout + r.stderr);
}

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
