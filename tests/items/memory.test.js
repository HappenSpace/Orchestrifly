'use strict';
// Tests for skills/workspace-guide/brief.js (the item brief) and related.js (the related-items lookup), and for the
// brief being rebuilt by stage-close.js check.  Run:  node tests/items/memory.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const guide = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-memory-'));
const node = (script, ...args) => spawnSync('node', [path.join(guide, script), ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 400)));
}
const QA = '## CEO Q&A and decision (written by the orchestrator)\n';
function put(dir, files) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, t] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), t);
  }
  return dir;
}
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');

// ---------------------------------------------------------------- brief
const status = [
  '# STATUS - CR007-Export Invoices',
  '',
  '- Project: Demo',
  '- Number: CR007   Type: CR   Lane: CR',
  '- Source file (local-file items): export.md | SHA-256 abc',
  '- Title: Export invoices',
  '- Current stage: QA',
  '- State: in progress',
  '',
  '## Stages',
  '| Stage | File | State | Approved by CEO (date) | Hash |',
  '|---|---|---|---|---|',
  '| Request | source/request.md | confirmed | 2026-10-20 | aaa |',
  '| Requirement (BA) | 01-requirement.md | approved | 2026-10-20 | bbb |',
  '| Technical spec (TL) | 02-technical-spec.md | approved | 2026-10-21 | ccc |',
  '| QA test design | 05-test-plan.md | not started | | |',
  '',
  '## Open questions',
  '- Which date format? - asked 2026-10-20 - answered 2026-10-20',
  '',
  '## Decisions and deviations',
  '- 2026-10-21 DEVIATION D1: the export is limited to 10000 rows (CEO yes).',
  '- 2026-10-21 The file name is invoices-<date>.csv.',
  '',
  '## Outward actions',
  '- Commit: not asked',
].join('\n');
const longBody = ('UNIQUE-BODY-SENTENCE this is a long paragraph of the spec that must never be copied into the brief. ').repeat(120);
const spec = [
  '# Technical spec',
  '## 1. Approach and why',
  longBody,
  '## 2. Security requirements',
  '| ID | Threat | Control |',
  '|---|---|---|',
  '| SEC1 | anonymous download | login required |',
  '| PRIV1 | invoice data | audit entry without data |',
  '## 3. Technical acceptance criteria',
  '- TAC1 (R1) Given a logged-in user, when GET /export, then a CSV is returned.',
  '- TAC2 (R2) Given 10001 rows, when exporting, then the answer is 413.',
  '## 4. Task list',
  '### T1 Add the export endpoint',
  '### T2 Add the button',
  '## 9. Notes',
  QA,
  '- TAC9 (R9) only below the Q&A heading',
].join('\n');
const requirement = [
  '# Requirement',
  '## 1. Summary and business goal',
  'People must be able to download their invoices as a CSV file.',
  '## 2. Requirements',
  '- R1. The user can export all invoices of a month as CSV.',
  '| R2 | R2 | The export is limited to 10000 rows. |',
  '- R3 to R4 were not changed in this revision.',
  '## 3. Acceptance criteria',
  '- AC1 (R1) Given invoices, when the user exports, then a CSV downloads.',
].join('\n');
const testPlan = '# Test plan\n' + [1, 2, 3, 4, 5].map((n) => '| TC' + n + ' | functional | R1 | steps | expected |').join('\n') + '\n';
const review = '# Review\n## Verdict: CHANGES REQUIRED\n| ID | Severity | What |\n|---|---|---|\n| F1 | MAJOR | src/Export.cs line 10 | missing check |\n| F2 | NIT | src/A.cs | naming |\n';
const handoff = '# Handoff\n## 3. What changed\ntext\n## 4. Files, per code folder\n### D:\\code\\api (3 new files, 2 modified)\n- a.cs\n### D:\\code\\web (1 new file)\n- b.ts\n## 5. Tests\nall pass\n';
const dir = put(path.join(base, 'CR007-Export Invoices'), {
  'STATUS.md': status,
  '01-requirement.md': requirement,
  '02-technical-spec.md': spec + '\n' + 'x'.repeat(9000),
  '05-test-plan.md': testPlan,
  '04b-code-review.md': review,
  '04-dev-handoff.md': handoff,
});

let r = node('brief.js', dir);
const brief = fs.existsSync(path.join(dir, 'brief.md')) ? read(dir, 'brief.md') : '';
check('brief: writes brief.md in the item folder and exits 0', r.status === 0 && brief.length > 0, r.stdout + r.stderr);
check('brief: copies the status header and the stages that have started (not the ones not started)', /Number: CR007/.test(brief) && /State: in progress/.test(brief) && /Requirement \(BA\) \(01-requirement.md\): approved/.test(brief) && !/QA test design/.test(brief), brief.slice(0, 600));
check('brief: copies the decisions and the open questions of STATUS.md', /DEVIATION D1/.test(brief) && /Which date format/.test(brief), brief);
check('brief: lists R#, AC#, TAC#, SEC#, PRIV# and tasks T#', /### Requirements R# \(2\)/.test(brief) && /R1\. The user can export/.test(brief) && /AC1 \(R1\)/.test(brief) && /TAC1 \(R1\)/.test(brief) && /SEC1 \|/.test(brief) && /PRIV1 \|/.test(brief) && /T1 Add the export endpoint/.test(brief), brief);
check('brief: the duplicated ID of a table row is removed and "R3 to R4 were not changed" is not taken as a requirement', /- R2 \| The export is limited/.test(brief) && !/R3 to R4/.test(brief), brief);
check('brief: a TAC defined only below the Q&A heading is not listed', !/TAC9/.test(brief) && /### TAC# \(technical acceptance criteria\) \(2\)/.test(brief), brief);
check('brief: counts the test cases, lists the findings and the changed-file sub-headings', /5 test cases \(TC1 to TC5\)/.test(brief) && /F1 MAJOR/.test(brief) && /F2 NIT/.test(brief) && /D:\\code\\api \(3 new files, 2 modified\)/.test(brief) && /D:\\code\\web/.test(brief), brief);
check('brief: shows the verdict line of a review', /Verdict: CHANGES REQUIRED/.test(brief), brief);
check('brief: never copies body text of the spec', !/UNIQUE-BODY-SENTENCE/.test(brief), brief.slice(0, 300));
check('brief: "where to read more" gives section line numbers for a big spec', /02-technical-spec.md \(\d+ KB\): .*1\. Approach and why@2/.test(brief), brief.split('\n').filter((l) => /02-technical/.test(l)).join('|'));
check('brief: is small compared with the files (under 4 KB here)', brief.length < 4000, brief.length);

// rebuilt, not appended
r = node('brief.js', dir);
check('brief: running it again rebuilds the same file (nothing is appended)', r.status === 0 && read(dir, 'brief.md') === brief, '');

// a part of a split item uses the parent's requirement lines labelled [part N]
const parent = put(path.join(base, 'CR010-Parent'), { '01-requirement.md': '# Req\n- R1 [part 1]. Signup form.\n- R2 [part 2]. Login form.\n- R3 [part 2]. Logout.\n' });
const part = put(path.join(base, 'CR012-Login part'), { 'STATUS.md': '# STATUS\n- Number: CR012\n', 'parent.json': JSON.stringify({ parent, part: 2 }) });
r = node('brief.js', part);
const partBrief = read(part, 'brief.md');
check('brief: a part item lists only its own [part N] requirements from the parent', r.status === 0 && /Login form/.test(partBrief) && /Logout/.test(partBrief) && !/Signup form/.test(partBrief) && /\[part 2\]/.test(partBrief), partBrief);

// big lists are capped and the file stays small
const many = put(path.join(base, 'CR020-Many'), { 'STATUS.md': '# STATUS\n- Number: CR020\n', '01-requirement.md': '# Req\n' + Array.from({ length: 200 }, (_, i) => '- R' + (i + 1) + '. Requirement number ' + (i + 1) + ' with a fairly long sentence so that the line is wide enough to count.').join('\n') });
r = node('brief.js', many);
const manyBrief = read(many, 'brief.md');
check('brief: 200 requirements are capped with "(+N more: see the file)" and the brief stays under 14 KB', /Requirements R# \(200\)/.test(manyBrief) && /\(\+170 more: see the file\)/.test(manyBrief) && manyBrief.length < 14000, manyBrief.length);

// missing files, other languages, usage
const onlyStatus = put(path.join(base, 'CR030-Only status'), { 'STATUS.md': '# STATUS\n- Number: CR030\n- State: in progress\n' });
r = node('brief.js', onlyStatus);
check('brief: an item with only STATUS.md still gets a brief (missing files are left out), exit 0', r.status === 0 && /Number: CR030/.test(read(onlyStatus, 'brief.md')), r.stdout + r.stderr);
const hindi = put(path.join(base, 'CR031-Hindi'), { 'STATUS.md': '# STATUS\n- Number: CR031\n', '01-requirement.md': '# आवश्यकता\n## 1. सारांश\nउपयोगकर्ता खाता बना सके।\n- R1. उपयोगकर्ता अपना खाता बना सके।\n' });
r = node('brief.js', hindi);
check('brief: Hindi lines are copied unchanged', r.status === 0 && /R1\. उपयोगकर्ता अपना खाता बना सके।/.test(read(hindi, 'brief.md')) && /Summary: उपयोगकर्ता खाता बना सके।/.test(read(hindi, 'brief.md')), read(hindi, 'brief.md'));
const outFile = path.join(base, 'elsewhere', 'b.md');
r = node('brief.js', dir, '--out', outFile);
check('brief: --out writes to another file', r.status === 0 && fs.existsSync(outFile), r.stdout + r.stderr);
r = node('brief.js', path.join(base, 'does-not-exist'));
check('brief: a missing folder: exit 1', r.status === 1, r.stderr);
r = node('brief.js');
check('brief: no arguments: usage and exit 1', r.status === 1 && /usage/.test(r.stderr), r.stderr);

// stage-close rebuilds the brief after the checks and has a brief command
const closeDir = put(path.join(base, 'CR040-Close'), {
  'STATUS.md': '# STATUS\n- Number: CR040\n- State: in progress\n',
  '01-requirement.md': '# Req\n## Raw coverage\n| ID | Statement | Covered by | Status |\n|---|---|---|---|\n| S1 | "one" | R1 | covered |\n\n- R1. One thing.\n',
  '02-technical-spec.md': '# Spec\n- Inputs read: x\nR1\n',
});
r = spawnSync('node', [path.join(guide, 'stage-close.js'), 'check', closeDir, 'spec'], { encoding: 'utf8' });
check('stage-close check rebuilds brief.md and says so, without changing the result', r.status === 0 && /INFO brief: updated/.test(r.stdout) && fs.existsSync(path.join(closeDir, 'brief.md')) && /PASS: all checks passed/.test(r.stdout), r.stdout + r.stderr);
fs.rmSync(path.join(closeDir, 'brief.md'));
fs.writeFileSync(path.join(closeDir, '02-technical-spec.md'), '# Spec\n- Inputs read: x\nnothing\n');
r = spawnSync('node', [path.join(guide, 'stage-close.js'), 'check', closeDir, 'spec'], { encoding: 'utf8' });
check('stage-close check rebuilds the brief even when a check fails (the exit code stays 1)', r.status === 1 && /FAIL ledger/.test(r.stdout) && fs.existsSync(path.join(closeDir, 'brief.md')), r.stdout + r.stderr);
fs.rmSync(path.join(closeDir, 'brief.md'));
r = spawnSync('node', [path.join(guide, 'stage-close.js'), 'brief', closeDir], { encoding: 'utf8' });
check('stage-close brief builds the brief', r.status === 0 && fs.existsSync(path.join(closeDir, 'brief.md')), r.stdout + r.stderr);

// ---------------------------------------------------------------- related
const wi = path.join(base, 'work-items');
const mk = (type, name, title, body, state) =>
  put(path.join(wi, '_items', type, name), { 'STATUS.md': '# STATUS\n- State: ' + (state || 'done') + '\n', '01-requirement.md': '# ' + title + '\n## 1. Summary\n' + body + QA + 'zebra giraffe only below the Q&A heading\n' });
mk('CR', 'CR001-Export invoices to CSV', 'Export invoices', 'Finance wants to download the invoices of a month as a CSV file with one row per invoice.');
mk('CR', 'CR002-Login page', 'Login page', 'Users sign in with email and password; wrong passwords show one message.');
mk('Bug', 'BUG001-Crash when the CSV has a comma', 'CSV crash', 'The invoice export fails when a customer name contains a comma.', 'stopped');
mk('CR', 'CR003-Hindi खाता', 'खाता', 'उपयोगकर्ता अपना खाता बना सके और पासवर्ड बदल सके।');
put(path.join(wi, '_items', 'CR', 'CR004-Part two'), { 'STATUS.md': '# STATUS\n- State: paused\n', 'source/request.md': '# Part 2\nThe reporting dashboard shows monthly revenue charts for finance.' });
const reqFile = path.join(base, 'req1.md');
fs.writeFileSync(reqFile, '# Export of invoices\nPlease add a CSV export of the invoices so finance can download them.\n');
r = node('related.js', wi, reqFile);
const lines = r.stdout.trim().split('\n');
check('related: the best match for a CSV export request is the export item, then the CSV bug', r.status === 0 && /^CR001 \| Export invoices to CSV \| score \d\.\d\d \| state: done \| terms: .*(csv|invoices)/.test(lines[0]) && /^BUG001 /.test(lines[1] || ''), r.stdout + r.stderr);
check('related: it shows the matching terms and the item folder', /terms: .*,/.test(lines[0]) && lines[0].endsWith(path.join(wi, '_items', 'CR', 'CR001-Export invoices to CSV')), lines[0]);
check('related: the login item is not listed for a CSV request', !/CR002/.test(r.stdout), r.stdout);
fs.writeFileSync(reqFile, '# Print labels\nAdd a printer driver for the warehouse label printer.\n');
r = node('related.js', wi, reqFile);
check('related: an unrelated request gives "none"', r.status === 0 && r.stdout.trim() === 'none', r.stdout);
fs.writeFileSync(reqFile, '# Export of invoices\nPlease add a CSV export of the invoices so finance can download them.\n');
r = node('related.js', wi, reqFile, '--exclude', path.join(wi, '_items', 'CR', 'CR001-Export invoices to CSV'));
check('related: --exclude leaves out the item itself', r.status === 0 && !/CR001/.test(r.stdout) && /BUG001/.test(r.stdout), r.stdout);
r = node('related.js', wi, reqFile, '--top', '1');
check('related: --top 1 prints one line', r.stdout.trim().split('\n').length === 1, r.stdout);
fs.writeFileSync(reqFile, '# खाता\nउपयोगकर्ता का खाता और पासवर्ड बदलना।\n');
r = node('related.js', wi, reqFile);
check('related: Hindi words match a Hindi item', r.status === 0 && /^CR003 /.test(r.stdout), r.stdout);
fs.writeFileSync(reqFile, 'The reporting dashboard with monthly revenue charts for finance.\n');
r = node('related.js', wi, reqFile);
check('related: an item with only source/request.md (a part) is found too', /CR004/.test(r.stdout), r.stdout);
fs.writeFileSync(reqFile, 'zebra giraffe\n');
r = node('related.js', wi, reqFile);
check('related: text below the Q&A heading is not used', !/CR002|CR001/.test(r.stdout), r.stdout);
const emptyWi = path.join(base, 'empty-wi');
fs.mkdirSync(emptyWi, { recursive: true });
r = node('related.js', emptyWi, reqFile);
check('related: no earlier items gives "none"', r.status === 0 && r.stdout.trim() === 'none', r.stdout + r.stderr);
r = node('related.js', wi, path.join(base, 'no-such-request.md'));
check('related: a missing request file: exit 1', r.status === 1, r.stderr);
r = node('related.js');
check('related: no arguments: usage and exit 1', r.status === 1 && /usage/.test(r.stderr), r.stderr);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
