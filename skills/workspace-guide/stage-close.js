#!/usr/bin/env node
'use strict';
// One call instead of many at a stage close. No AI, the standard library only.
//   node stage-close.js verify <item folder>
//       Recomputes the SHA-256 of every approved stage file listed in the Stages table of STATUS.md and prints
//       OK / CHANGED / MISSING per file. A part of a split item has no 01-requirement.md of its own: the parent's file is
//       used, through parent.json. Exit 0: all OK. Exit 1: a file changed or is missing, or a hash could not be paired.
//   node stage-close.js hash <file>
//       Prints the hash that goes into STATUS.md (the text above the "CEO Q&A and decision" heading, or the whole file).
//   node stage-close.js check <item folder> <stage> [--file <stage file>] [--required <path> ...]
//       Runs the inputs check (only when --required is given), the ledger check (stages requirement, spec, test-plan,
//       plan, handoff, test-report, security) and the size check for the stage file, and prints one short result.
//       Stages: requirement, feasibility, spec, test-plan, plan, handoff, gate, review, security, test-report, release-notes, release-record.
//       Exit 0: everything passed. Exit 1: a gap (printed). Exit 2: wrong usage.
//   node stage-close.js record <item folder> <stage> --rows <n> [--approve] [--note <text>] [--file <stage file name>]
//       After a decision: copies the last <n> rows of the DECISIONS.md table (without the date) into the stage file's Q&A section;
//       with --approve it also writes the state, today's date and the hash into the row of that file in STATUS.md. Stages as for
//       check, plus request (never changed: it is an exact copy), answer and finding, and the Hacker lane's scope, outside,
//       attack-surface, foundations, findings (one file per module or batch: give --file; a file with no STATUS row gets one before the
//       Chains row), chains, assessment and retest. A wider DECISIONS row (with an Options cell) becomes "Question (options) |
//       Answer". It writes only these two files of the item.
//       Exit 0: done. Exit 1: something is missing (printed; nothing is changed). Exit 2: wrong usage.
// The hash is the same one the orchestrator computed by hand before, so approvals made earlier stay valid.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';
// The design and plan of the Team Lead is 02-design-and-plan.md; an item started before that name has 02-technical-spec.md.
const NEW_SPEC = '02-design-and-plan.md';
const nameOf = (folder, name) => (name === '02-technical-spec.md' && fs.existsSync(path.join(folder, NEW_SPEC)) ? NEW_SPEC : name);
const STAGE_FILES = {
  requirement: '01-requirement.md',
  feasibility: '02a-feasibility.md',
  spec: '02-technical-spec.md',
  'test-plan': '05-test-plan.md',
  plan: '03-implementation-plan.md',
  handoff: '04-dev-handoff.md',
  gate: '04a-build-gate.md',
  review: '04b-code-review.md',
  security: '04d-security-review.md',
  'test-report': '06-test-report.md',
  'release-notes': '07-release-notes.md',
  'release-record': '08-release-record.md',
};
const LEDGER_STAGES = ['requirement', 'spec', 'test-plan', 'plan', 'handoff', 'test-report', 'security'];

function usage() {
  console.error(
    'usage: node stage-close.js verify <item folder>\n' +
      '       node stage-close.js hash <file>\n' +
      '       node stage-close.js check <item folder> <stage> [--file <stage file>] [--required <path> ...]\n' +      '       node stage-close.js brief <item folder>\n' +
      '       node stage-close.js record <item folder> <stage> --rows <n> [--approve] [--note <text>] [--file <stage file name>]',
  );
  process.exit(2);
}

function hashOf(text) {
  const i = text.indexOf(QA_HEADING);
  return crypto.createHash('sha256').update(i < 0 ? text : text.slice(0, i)).digest('hex');
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    return null;
  }
}

// The cells of the rows of the "## Stages" table of STATUS.md.
function stageRows(statusText) {
  const rows = [];
  let inStages = false;
  for (const line of statusText.split(/\r?\n/)) {
    if (/^##\s/.test(line)) inStages = /^##\s+Stages\b/.test(line);
    if (!inStages || !line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (cells.length >= 5 && !/^-+$/.test(cells[0].replace(/\s/g, '')) && cells[0] !== 'Stage') rows.push(cells);
  }
  return rows;
}

function parentFolder(folder) {
  const text = readText(path.join(folder, 'parent.json'));
  if (text === null) return null;
  try {
    const info = JSON.parse(text);
    return info && typeof info.parent === 'string' ? info.parent : null;
  } catch (e) {
    return null;
  }
}

function verify(folder) {
  const statusText = readText(path.join(folder, 'STATUS.md'));
  if (statusText === null) {
    console.error('stage-close.js: cannot read ' + path.join(folder, 'STATUS.md'));
    process.exit(2);
  }
  const parent = parentFolder(folder);
  let bad = 0;
  let ok = 0;
  let skipped = 0;
  for (const cells of stageRows(statusText)) {
    // stage files such as 01-requirement.md, and the request copy in source/ (for example source/request.md)
    const files = cells[1].match(/\bsource\/[\w.-]+\.md\b|\b\d\d[a-z]?-[\w.-]+\.md\b/g) || [];
    const hashes = cells[cells.length - 1].match(/\b[0-9a-f]{64}\b/gi) || [];
    if (!hashes.length) {
      skipped++;
      continue;
    }
    const pairs = [];
    if (files.length === hashes.length) {
      // "07: <hash>; 08: <hash>" pairs by the number in front; otherwise by order.
      const hashCell = cells[cells.length - 1];
      files.forEach((f, i) => {
        const m = new RegExp('\\b' + f.slice(0, 2) + '\\s*:\\s*([0-9a-f]{64})', 'i').exec(hashCell);
        pairs.push([f, files.length > 1 && m ? m[1] : hashes[i]]);
      });
    } else {
      console.log('UNPAIRED ' + cells[0] + ': ' + files.length + ' file(s) but ' + hashes.length + ' hash(es) in STATUS.md');
      bad++;
      continue;
    }
    for (const [name, want] of pairs) {
      let file = path.join(folder, name);
      if (!fs.existsSync(file) && parent && name === STAGE_FILES.requirement) file = path.join(parent, name);
      const text = readText(file);
      if (text === null) {
        console.log('MISSING ' + name);
        bad++;
      } else if (hashOf(text).toLowerCase() !== want.toLowerCase()) {
        console.log('CHANGED ' + name + (file !== path.join(folder, name) ? ' (parent file)' : ''));
        bad++;
      } else {
        console.log('OK      ' + name);
        ok++;
      }
    }
  }
  if (bad) {
    console.log('GAP: ' + bad + ' approved file(s) changed, are missing or could not be checked; ' + ok + ' OK');
    process.exit(1);
  }
  console.log('PASS: ' + ok + ' approved file(s) unchanged' + (skipped ? ' (' + skipped + ' stage row(s) without a hash skipped)' : ''));
}

function runScript(script, args) {
  const r = spawnSync('node', [path.join(__dirname, script), ...args], { encoding: 'utf8' });
  const out = ((r.stdout || '') + (r.stderr || '')).trim();
  return { code: r.status === null ? 2 : r.status, out };
}

function check(args) {
  const [folder, stage, ...rest] = args;
  if (!folder || !STAGE_FILES[stage]) usage();
  let file = path.join(folder, nameOf(folder, STAGE_FILES[stage]));
  let override = null;
  const required = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--file' && rest[i + 1]) {
      override = rest[++i];
      file = override;
    } else if (rest[i] === '--required') {
      for (i++; i < rest.length && !rest[i].startsWith('--'); i++) required.push(rest[i]);
      i--;
    } else usage();
  }
  let failed = 0;
  const show = (label, r, okLine) => {
    console.log((r.code === 0 ? 'PASS ' : 'FAIL ') + label + (r.out ? ': ' + (r.code === 0 ? okLine || r.out : '\n  ' + r.out.split('\n').join('\n  ')) : ''));
    if (r.code !== 0) failed++;
  };
  if (required.length) show('inputs', runScript('inputs-check.js', [file, ...required]));
  else console.log('SKIP inputs: no required files were given');
  if (LEDGER_STAGES.includes(stage)) show('ledger', runScript('ledger.js', ['check', folder, stage, ...(override ? ['--file', override] : [])]));
  else console.log('SKIP ledger: no requirement check for this stage');
  const size = runScript('ledger.js', ['size', folder]);
  const line = size.out.split('\n').find((l) => l.includes(path.basename(file) + ' '));
  if (!line) console.log('SKIP size: ' + path.basename(file) + ' is not in the size list');
  else {
    const over = line.startsWith('OVER');
    console.log((over ? 'FAIL' : 'PASS') + ' size: ' + line.replace(/^(OVER|OK)\s+/, ''));
    if (over) failed++;
  }
  // rebuild the item brief (a small overview the agents read first); never changes the result of the checks
  const brief = runScript('brief.js', [folder]);
  console.log(brief.code === 0 ? 'INFO brief: updated (brief.md)' : 'INFO brief: not updated');
  if (failed) {
    console.log('GAP: ' + failed + ' check(s) failed');
    process.exit(1);
  }
  console.log('PASS: all checks passed');
}

// ---- record: one call instead of many edits after a decision
// The Hacker lane's stage files (skill hacker-lane); "findings" is one file per module, named with --file.
const HACKER_FILES = { scope: '00-scope.md', outside: '00b-outside-findings.md', 'attack-surface': '02-attack-surface.md', foundations: '02b-foundations.md', findings: '03-findings.md',
  chains: '04-chains-and-architecture.md', assessment: '05-assessment-report.md', retest: '07-retest-report.md' };
const RECORD_FILES = Object.assign({ request: 'source/request.md', answer: '01-answer.md', finding: '01-finding.md' }, HACKER_FILES, STAGE_FILES);
const tableCells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isDataRow = (line) => {
  if (!line.trim().startsWith('|')) return false;
  const c = tableCells(line);
  return !/^:?-+:?$/.test(c[0].replace(/\s/g, '')) && !/^(date|question)$/i.test(c[0]);
};
function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return { date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), time: p(d.getHours()) + ':' + p(d.getMinutes()) };
}

function record(args) {
  const [folder, stage, ...rest] = args;
  if (!folder || !RECORD_FILES[stage]) usage();
  let rows = null;
  let approve = false;
  let note = '';
  let name = RECORD_FILES[stage];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--rows' && /^\d{1,2}$/.test(rest[i + 1] || '')) rows = Number(rest[++i]);
    else if (rest[i] === '--approve') approve = true;
    else if (rest[i] === '--note' && rest[i + 1] !== undefined) note = rest[++i].replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    else if (rest[i] === '--file' && rest[i + 1]) name = rest[++i];
    else usage();
  }
  if (rows === null) usage();
  const fail = (m) => {
    console.log('GAP: ' + m + '; nothing was changed');
    process.exit(1);
  };
  name = nameOf(folder, name);
  const stageFile = path.join(folder, name);
  const statusFile = path.join(folder, 'STATUS.md');
  const stageText = readText(stageFile);
  const statusText = readText(statusFile);
  if (stageText === null) fail('cannot read ' + name);
  if (statusText === null) fail('cannot read STATUS.md');
  // the last <rows> rows of the DECISIONS.md table, without their date cell
  let picked = [];
  if (rows > 0) {
    const decisions = readText(path.join(folder, 'DECISIONS.md'));
    if (decisions === null) fail('cannot read DECISIONS.md');
    const data = decisions.split(/\r?\n/).filter(isDataRow);
    if (rows > data.length) fail('DECISIONS.md has only ' + data.length + ' row(s), not ' + rows);
    // always two cells under "| Question | Answer |": a wider row (Date | Question | Options | Answer) puts the
    // middle cells in brackets after the question
    picked = data.slice(-rows).map((l) => {
      const c = tableCells(l);
      const q = c.length >= 3 ? c.slice(1) : c;
      if (q.length <= 2) return '| ' + q.join(' | ') + ' |';
      const middle = q.slice(1, -1).filter(Boolean).join(' / ');
      return '| ' + q[0] + (middle ? ' (' + middle + ')' : '') + ' | ' + q[q.length - 1] + ' |';
    });
  }
  // the row of this file in the Stages table of STATUS.md
  const lines = statusText.split('\n');
  const base = path.basename(name);
  let inStages = false;
  let at = -1;
  lines.forEach((l, i) => {
    if (/^##\s/.test(l)) inStages = /^##\s+Stages\b/.test(l);
    if (inStages && at < 0 && l.trim().startsWith('|') && tableCells(l).length >= 5 && tableCells(l)[1].includes(base)) at = i;
  });
  // the Hacker lane: a module's findings file gets its own row (before the Chains row) the first time it is approved
  if (approve && at < 0 && stage === 'findings' && /^03-findings-[\w.-]+\.md$/.test(base)) {
    const rowsAt = [];
    inStages = false;
    lines.forEach((l, i) => {
      if (/^##\s/.test(l)) inStages = /^##\s+Stages\b/.test(l);
      if (inStages && l.trim().startsWith('|')) rowsAt.push(i);
    });
    if (rowsAt.length >= 2) {
      const chainsAt = rowsAt.find((i) => tableCells(lines[i])[1] && /04-chains/.test(tableCells(lines[i])[1]));
      const where = chainsAt !== undefined ? chainsAt : rowsAt[rowsAt.length - 1] + 1;
      const eol0 = lines[rowsAt[0]].endsWith('\r') ? '\r' : '';
      lines.splice(where, 0, '| Findings ' + base.replace(/^03-findings-|\.md$/g, '') + ' | ' + base + ' | done | | |' + eol0);
      at = where;
    }
  }
  if (approve && at < 0) fail('STATUS.md has no row for ' + name + ' in its Stages table');
  // 1. the questions and answers go into the stage file (the request stays an exact copy)
  let newText = stageText;
  if (picked.length && stage !== 'request') {
    const hasTable = newText.includes(QA_HEADING) && newText.trimEnd().split('\n').pop().trim().startsWith('|');
    newText = newText.replace(/\s*$/, '\n');
    if (!newText.includes(QA_HEADING)) newText += '\n' + QA_HEADING + '\n';
    if (!hasTable) newText += '\n| Question | Answer |\n|---|---|\n';
    newText += picked.join('\n') + '\n';
    fs.writeFileSync(stageFile, newText);
  }
  console.log('RECORDED ' + (stage === 'request' ? 0 : picked.length) + ' row(s) in ' + name);
  if (!approve) return;
  // 2. the state, the date and the hash go into the row of STATUS.md (the hash is written only there)
  const hash = hashOf(newText);
  const now = today();
  const eol = lines[at].endsWith('\r') ? '\r' : '';
  const c = tableCells(lines[at]);
  const last = c.length - 1;
  const files = c[1].match(/\bsource\/[\w.-]+\.md\b|\b\d\d[a-z]?-[\w.-]+\.md\b/g) || [];
  if (files.length > 1) {
    const pairs = new Map();
    for (const m of c[last].matchAll(/\b(\d\d[a-z]?)\s*:\s*([0-9a-f]{64})/gi)) pairs.set(m[1], m[2]);
    pairs.set(base.slice(0, 2), hash);
    c[last] = [...pairs].sort().map(([n, h]) => n + ': ' + h).join('; ');
  } else c[last] = hash;
  c[2] = (stage === 'request' ? 'confirmed by CEO' : 'approved') + (note ? ' (' + note + ')' : '');
  c[last - 1] = now.date;
  lines[at] = '| ' + c.join(' | ') + ' |' + eol;
  const li = lines.findIndex((l) => /^- Last updated:/.test(l));
  if (li >= 0) lines[li] = '- Last updated: ' + now.date + ' ' + now.time + (lines[li].endsWith('\r') ? '\r' : '');
  fs.writeFileSync(statusFile, lines.join('\n'));
  // what the test cases were written from, so that a later change of it is noticed (stage-ready.js, stage test)
  if (stage === 'test-plan') {
    const parent = parentFolder(folder);
    const basis = {};
    for (const [k, f] of [['requirement', STAGE_FILES.requirement], ['design', STAGE_FILES.spec]]) {
      let text = readText(path.join(folder, nameOf(folder, f)));
      if (text === null && parent && k === 'requirement') text = readText(path.join(parent, f));
      if (text !== null) basis[k] = hashOf(text);
    }
    fs.writeFileSync(path.join(folder, 'cases-basis.json'), JSON.stringify(basis) + '\n');
  }
  console.log('APPROVED ' + name + ' ' + now.date + ' ' + hash);
}

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'verify') {
    if (args.length !== 1) usage();
    return verify(args[0]);
  }
  if (cmd === 'hash') {
    if (args.length !== 1) usage();
    const text = readText(args[0]);
    if (text === null) {
      console.error('stage-close.js: cannot read ' + args[0]);
      process.exit(2);
    }
    console.log(hashOf(text));
    return;
  }  if (cmd === 'check') return check(args);
  if (cmd === 'record') return record(args);
  if (cmd === 'brief') {
    if (args.length !== 1) usage();
    const r = runScript('brief.js', [args[0]]);
    console.log(r.out);
    process.exit(r.code === 0 ? 0 : 1);
  }
  usage();
}

main();
