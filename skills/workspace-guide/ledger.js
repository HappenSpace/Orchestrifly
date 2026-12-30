#!/usr/bin/env node
'use strict';
// Proves that no requirement is lost between the raw item and the end of an item (see the business-analyst agent and
// the work-item command). No AI is involved; it only compares numbers.
//
//   node ledger.js check <item folder> <stage> [--file <path>]
//       stage: requirement | spec | test-plan | plan | handoff | test-report
//       requirement: every row S1, S2 ... of the "Raw coverage" table in 01-requirement.md has a valid status
//                    (covered by existing R# numbers / out of scope, confirmed by CEO / part N); open questions are gaps.
//       other stages: every requirement R# defined in 01-requirement.md appears in that stage's file.
//       --file replaces the default file of the stage (for example the plan before it is saved as 03).
//       A round file (03b-plan-addendum-<n>.md for the plan stage, 04c-dev-handoff-fix-<n>.md for the handoff stage) is
//       checked together with the main file and the other round files of that stage, so a small file does not have to
//       repeat every requirement; a requirement named in none of them is still a gap.
//       stage spec: when the spec has a "Task list" section (the Light path, or the planner was skipped), every SEC#, PERF#,
//       A11Y# and PRIV# defined in that spec must also appear in that section, because no plan or test plan will name them.
//   node ledger.js split <01-requirement.md> <part 1 file> <part 2 file> ...
//       every row with status "part N" must be found (its S# label and the start of its text) in the part N file.
//
//   node ledger.js size <item folder> [--guide <stage>]
//       without --guide: compares the size of each stage file with its flat size guide (KB per stage, the same for
//       every item) and flags a file that is more than 50% over; with --guide <stage>: prints the guide in KB for
//       that stage (requirement, spec, test-plan, plan, handoff, gate, review, test-report, release-notes,
//       release-record). The agent gets the guide before it writes; the check only catches gross overshoot. The
//       numbers are a first estimate (medians of four finished items, reduced by about 25%), to be tuned after runs.
// check <item folder> <stage> also requires every performance requirement PERF# and accessibility requirement A11Y#
// defined in 02-technical-spec.md to appear in the test plan, the plan and the test report (same rules as SEC# below).
// check <item folder> <stage> also requires every security requirement SEC# defined in 02-technical-spec.md (a table row or a
// line starting "SEC3") to appear in the test plan, the plan, the test report and the security review (stage "security",
// which has no R# check). A spec without any SEC# adds no gap here; the Team Lead must justify "none" in the spec.
// check <item folder> requirement also reads batch.json (only in the lead item of a batch of Bug or Defect fixes): every
// member number needs a requirement labelled with it ("- R2 [BUG004]. ..."), and no label of a non-member may appear.
// A part of a split item has no 01-requirement.md but a parent.json { "parent": "<parent item folder>", "part": N }:
// its requirements are the parent's requirements labelled [part N] (for example "- R12 [part 2] ...").
// Only the text above the "CEO Q&A and decision" section of a file counts.
// Exit 0: no gaps. Exit 1: gaps (each is printed). Exit 2: wrong usage or an unreadable file.
// The standard library only.

const fs = require('fs');
const path = require('path');

const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';
// The design and plan of the Team Lead is 02-design-and-plan.md; an item started before that name has 02-technical-spec.md.
const NEW_SPEC = '02-design-and-plan.md';
const nameOf = (folder, name) => (name === '02-technical-spec.md' && fs.existsSync(path.join(folder, NEW_SPEC)) ? NEW_SPEC : name);
const STAGE_FILES = {
  requirement: '01-requirement.md',
  spec: '02-technical-spec.md',
  'test-plan': '05-test-plan.md',
  plan: '03-implementation-plan.md',
  handoff: '04-dev-handoff.md',
  'test-report': '06-test-report.md',
  security: '04d-security-review.md',
};
// Round files (a change to an approved plan, a fix round) are checked together with the main file and the other round
// files of the same stage, each above its Q&A section.
const ROUND_FILES = { plan: /^03b-plan-addendum-\d+\.md$/i, handoff: /^04c-dev-handoff-fix-\d+\.md$/i };
// Stages whose file must also mention every spec requirement of each kind (when the spec defines any): security SEC#,
// performance PERF#, accessibility A11Y# and data protection PRIV# (the security review checks SEC# and PRIV#).
const ID_KINDS = [
  { prefix: 'SEC', label: 'security requirement', stages: ['test-plan', 'plan', 'test-report', 'security'] },
  { prefix: 'PERF', label: 'performance requirement', stages: ['test-plan', 'plan', 'test-report'] },
  { prefix: 'A11Y', label: 'accessibility requirement', stages: ['test-plan', 'plan', 'test-report'] },
  { prefix: 'PRIV', label: 'data protection requirement', stages: ['test-plan', 'plan', 'test-report', 'security'] },
];

// Flat size guide in KB for each stage file. A file is flagged when it is more than 50% over its guide.
const SIZE_FILES = {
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
const SIZE_GUIDE = {
  requirement: 25,
  feasibility: 6,
  spec: 35,
  'test-plan': 35,
  plan: 30,
  handoff: 8,
  gate: 6,
  review: 12,
  security: 12,
  'test-report': 25,
  'release-notes': 14,
  'release-record': 14,
};
const SIZE_LIMIT = 1.5;
const guideKb = (stage) => SIZE_GUIDE[stage];

const above = (text) => {
  const i = text.indexOf(QA_HEADING);
  return i < 0 ? text : text.slice(0, i);
};

// Requirement numbers defined by a line that starts with "- R12." or "| R12 |".
function definedR(text) {
  const set = new Set();
  for (const line of above(text).split(/\r?\n/)) {
    const m = /^\s*(?:[-*]\s*|\|\s*)\**R(\d+)\b/.exec(line);
    if (m) set.add(Number(m[1]));
  }
  return set;
}

// The part number of each requirement line, from a label such as "[part 2]" on the same line (null when there is none).
function partOf(text) {
  const map = new Map();
  for (const line of above(text).split(/\r?\n/)) {
    const m = /^\s*(?:[-*]\s*|\|\s*)\**R(\d+)\b/.exec(line);
    if (!m) continue;
    const p = /\[part\s*(\d+)\]/i.exec(line);
    map.set(Number(m[1]), p ? Number(p[1]) : null);
  }
  return map;
}

// Numbers of one kind of spec requirement (prefix SEC, PERF or A11Y) defined by a line that starts with "- SEC3." or "| SEC3 |".
function definedIds(text, prefix) {
  const set = new Set();
  const re = new RegExp('^\\s*(?:[-*]\\s*|\\|\\s*)\\**' + prefix + '(\\d+)\\b');
  for (const line of above(text).split(/\r?\n/)) {
    const m = re.exec(line);
    if (m) set.add(Number(m[1]));
  }
  return set;
}

// Every requirement of that kind defined in the spec must be named in the stage file (above its Q&A section).
function checkIds(specText, stageText, stageFileName, prefix) {
  const seen = new Set([...above(stageText).matchAll(new RegExp('\\b' + prefix + '(\\d+)\\b', 'g'))].map((m) => Number(m[1])));
  return [...definedIds(specText, prefix)].sort((a, b) => a - b).filter((n) => !seen.has(n)).map((n) => prefix + n + ': missing in ' + stageFileName);
}

// Every R# mentioned in a text; "R1-R5" counts as R1 to R5.
function mentionedR(text) {
  const set = new Set();
  for (const m of text.matchAll(/\bR(\d+)\s*[-–—]\s*R?(\d+)\b/g)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a <= b && b - a < 500) for (let n = a; n <= b; n++) set.add(n);
  }
  for (const m of text.matchAll(/\bR(\d+)\b/g)) set.add(Number(m[1]));
  return set;
}

// Rows "| S1 | statement | covered by | status |" of the Raw coverage table.
function statementRows(text) {
  const rows = [];
  for (const line of above(text).split(/\r?\n/)) {
    if (!/^\s*\|\s*S\d+\s*\|/.test(line)) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    rows.push({ id: Number(/\d+/.exec(cells[0])[0]), statement: cells[1] || '', covered: cells[2] || '', status: cells[3] || '' });
  }
  return rows;
}

function checkRequirement(text) {
  const gaps = [];
  const defined = definedR(text);
  const rows = statementRows(text);
  if (!defined.size) gaps.push('no requirements R1, R2 ... found in the requirement file');
  if (!rows.length) gaps.push('no "Raw coverage" table with rows S1, S2 ...');
  if (rows.some((r) => /^part\s*\d+/i.test(r.status))) {
    for (const [n, p] of partOf(text)) if (p === null) gaps.push('R' + n + ': no [part N] label although this item was split');
  }
  for (const row of rows) {
    const st = row.status.toLowerCase();
    if (/^covered/.test(st)) {
      const ids = [...mentionedR(row.covered)];
      if (!ids.length) gaps.push('S' + row.id + ': marked covered but lists no R#');
      for (const n of ids) if (!defined.has(n)) gaps.push('S' + row.id + ': covered by R' + n + ', which does not exist');
    } else if (/^out of scope/.test(st)) {
      if (!/confirmed by ceo/.test(st)) gaps.push('S' + row.id + ': out of scope without "confirmed by CEO"');
    } else if (/^question/.test(st)) {
      gaps.push('S' + row.id + ': open question');
    } else if (/^part\s*\d+/.test(st)) {
      // handled by the split check
    } else {
      gaps.push('S' + row.id + ': invalid status "' + row.status + '"');
    }
  }
  return gaps;
}

// The lead item of a batch of Bug or Defect fixes has batch.json { "members": ["BUG003", "BUG004"] }. Every member needs at
// least one requirement line labelled with its number (for example "- R2 [BUG004]. ..."), and no other label may appear.
function batchMembers(folder) {
  const file = path.join(folder, 'batch.json');
  if (!fs.existsSync(file)) return null;
  let info;
  try {
    info = JSON.parse(read(file));
  } catch (e) {
    console.error('ledger.js: batch.json is not valid JSON');
    process.exit(2);
  }
  if (!info || !Array.isArray(info.members) || !info.members.length || info.members.some((m) => !/^[A-Z]+\d+$/.test(m))) {
    console.error('ledger.js: batch.json needs "members": a list of item numbers such as "BUG003"');
    process.exit(2);
  }
  return info.members;
}

function checkBatch(members, text) {
  const labelled = new Map();
  for (const line of above(text).split(/\r?\n/)) {
    if (!/^\s*(?:[-*]\s*|\|\s*)\**R\d+\b/.test(line)) continue;
    for (const m of line.matchAll(/\[([A-Z]+\d+)\]/g)) labelled.set(m[1], (labelled.get(m[1]) || 0) + 1);
  }
  const gaps = members.filter((m) => !labelled.has(m)).map((m) => m + ': no requirement is labelled [' + m + ']');
  for (const label of labelled.keys()) if (!members.includes(label)) gaps.push('[' + label + '] is labelled on a requirement but is not a member of the batch');
  return gaps;
}

function checkStage(requirementText, stageText, stageFileName, part) {
  const all = part ? [...partOf(requirementText)].filter(([, p]) => p === part).map(([n]) => n) : [...definedR(requirementText)];
  const defined = all.sort((a, b) => a - b);
  if (!defined.length) {
    return [part ? 'no requirement is labelled [part ' + part + '] in the parent requirement file' : 'no requirements R1, R2 ... found in the requirement file'];
  }
  const seen = mentionedR(above(stageText));
  return defined.filter((n) => !seen.has(n)).map((n) => 'R' + n + ': missing in ' + stageFileName);
}

const normalize = (s) => s.toLowerCase().replace(/["“”'‘’]/g, '').replace(/\s+/g, ' ').trim();

function fragmentOf(statement) {
  const cut = statement.split(/\.\.\.|…/)[0];
  const frag = normalize(cut).slice(0, 40).trim();
  return frag.length >= 8 ? frag : '';
}

function checkSplit(requirementText, partFiles) {
  const gaps = [];
  let parts = 0;
  for (const row of statementRows(requirementText)) {
    const m = /^part\s*(\d+)/i.exec(row.status.trim());
    if (!m) continue;
    parts++;
    const n = Number(m[1]);
    const file = partFiles[n - 1];
    if (!file) {
      gaps.push('S' + row.id + ': the file of part ' + n + ' was not given');
      continue;
    }
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (e) {
      gaps.push('S' + row.id + ': cannot read the file of part ' + n);
      continue;
    }
    const frag = fragmentOf(row.statement);
    if (!new RegExp('\\bS' + row.id + '\\b').test(text) || (frag && !normalize(text).includes(frag))) {
      gaps.push('S' + row.id + ': not found in the file of part ' + n);
    }
  }
  if (!parts) gaps.push('no row with the status "part N" in the requirement file');
  return gaps;
}

function checkSize(folder) {
  const lines = [];
  let over = 0;
  for (const [stage, file] of Object.entries(SIZE_FILES)) {
    const f = path.join(folder, nameOf(folder, file));
    if (!fs.existsSync(f)) continue;
    const kb = Buffer.byteLength(above(fs.readFileSync(f, 'utf8'))) / 1024;
    const guide = guideKb(stage);
    const pct = Math.round(100 * (kb / guide - 1));
    const isOver = kb > guide * SIZE_LIMIT;
    if (isOver) over++;
    lines.push((isOver ? 'OVER ' : 'OK   ') + ' ' + file + '  ' + kb.toFixed(1) + ' KB (guide ' + guide.toFixed(0) + ' KB, ' + (pct >= 0 ? '+' : '') + pct + '%)');
  }
  return { lines, over };
}

function usage() {
  console.error('usage: node ledger.js check <item folder> <stage> [--file <path>]\n       node ledger.js split <01-requirement.md> <part 1 file> [<part 2 file> ...]\n       node ledger.js size <item folder> [--guide <stage>]');
  process.exit(2);
}

function read(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    console.error('ledger.js: cannot read ' + file);
    process.exit(2);
  }
}

// The requirement of an item: its own 01-requirement.md, or (a part of a split item) the parent's, through parent.json.
function loadRequirement(folder) {
  const own = path.join(folder, STAGE_FILES.requirement);
  const pj = path.join(folder, 'parent.json');
  if (fs.existsSync(own) || !fs.existsSync(pj)) return { text: read(own), part: null };
  let info;
  try {
    info = JSON.parse(read(pj));
  } catch (e) {
    console.error('ledger.js: parent.json is not valid JSON');
    process.exit(2);
  }
  if (!info || typeof info.parent !== 'string' || !Number.isInteger(info.part)) {
    console.error('ledger.js: parent.json needs "parent" (the parent item folder) and "part" (a number)');
    process.exit(2);
  }
  return { text: read(path.join(info.parent, STAGE_FILES.requirement)), part: info.part };
}

function report(gaps, okMessage) {
  if (gaps.length) {
    for (const g of gaps) console.log('GAP: ' + g);
    process.exit(1);
  }
  console.log(okMessage);
}

// The "Task list" section of a spec: from its heading to the next heading (null when there is none).
function taskListOf(specText) {
  const lines = above(specText).split(/\r?\n/);
  const i = lines.findIndex((l) => /^#{1,6}\s*(?:\d+[.)]?\s*)?Task list\b/i.test(l));
  if (i < 0) return null;
  const rest = lines.slice(i + 1);
  const j = rest.findIndex((l) => /^#{1,6}\s/.test(l));
  return (j < 0 ? rest : rest.slice(0, j)).join('\n');
}

// With a Task list, every SEC#, PERF#, A11Y# and PRIV# defined in the spec must be named in it.
function checkTaskList(specText, fileName) {
  const task = taskListOf(specText);
  // the design and plan always carries the Task list (there is no separate plan); an older spec may have none
  if (task === null) return { gaps: fileName === NEW_SPEC ? ['the "Task list" section is missing in ' + fileName] : [], count: 0, has: false };
  const gaps = [];
  let count = 0;
  for (const kind of ID_KINDS) {
    const ids = [...definedIds(specText, kind.prefix)].sort((a, b) => a - b);
    count += ids.length;
    const seen = new Set([...task.matchAll(new RegExp('\\b' + kind.prefix + '(\\d+)\\b', 'g'))].map((m) => Number(m[1])));
    for (const n of ids) if (!seen.has(n)) gaps.push(kind.prefix + n + ': missing in the Task list of ' + fileName);
  }
  return { gaps, count, has: true };
}

function stageTextOf(folder, stage, file) {
  const name = path.basename(file);
  const own = read(file);
  const rounds = ROUND_FILES[stage];
  if (!rounds || !rounds.test(name)) return { text: own, name };
  const main = path.join(folder, nameOf(folder, STAGE_FILES[stage]));
  const files = fs.readdirSync(folder).filter((f) => rounds.test(f)).sort().map((f) => path.join(folder, f));
  if (fs.existsSync(main)) files.unshift(main);
  const texts = files.map((f) => (path.resolve(f) === path.resolve(file) ? above(own) : above(read(f))));
  if (!files.some((f) => path.resolve(f) === path.resolve(file))) texts.push(above(own));
  return { text: texts.join('\n'), name: name + ' with the main file and its round files' };
}

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'check') {
    const [folder, stage, ...rest] = args;
    if (!folder || !STAGE_FILES[stage]) usage();
    let override = null;
    if (rest.length) {
      if (rest[0] !== '--file' || !rest[1] || rest.length > 2) usage();
      override = rest[1];
    }
    const req = stage === 'security' ? null : loadRequirement(folder);
    if (stage === 'requirement') {
      if (req.part) {
        const mine = [...partOf(req.text)].filter(([, p]) => p === req.part);
        return report(mine.length ? [] : ['no requirement is labelled [part ' + req.part + '] in the parent requirement file'], 'PASS: part ' + req.part + ' has ' + mine.length + ' requirement(s) in the parent requirement file');
      }
      const members = batchMembers(folder);
      const gaps = checkRequirement(req.text).concat(members ? checkBatch(members, req.text) : []);
      return report(gaps, 'PASS: every raw statement is accounted for' + (members ? ' and every batch member (' + members.length + ') has a requirement' : ''));
    }
    const file = override || path.join(folder, nameOf(folder, STAGE_FILES[stage]));
    const { text: stageText, name } = stageTextOf(folder, stage, file);
    const gaps = req ? checkStage(req.text, stageText, name, req.part) : [];
    const what = [];
    if (req) what.push('every requirement ' + (req.part ? 'of part ' + req.part + ' ' : '') + 'appears');
    if (stage === 'spec') {
      const tl = checkTaskList(stageText, name);
      gaps.push(...tl.gaps);
      if (tl.has && tl.count) what.push('every SEC#, PERF#, A11Y# and PRIV# (' + tl.count + ') appears in the Task list');
    }
    const specFile = path.join(folder, nameOf(folder, STAGE_FILES.spec));
    if (fs.existsSync(specFile)) {
      const specText = read(specFile);
      for (const kind of ID_KINDS) {
        if (!kind.stages.includes(stage)) continue;
        const count = definedIds(specText, kind.prefix).size;
        gaps.push(...checkIds(specText, stageText, name, kind.prefix));
        if (count) what.push('every ' + kind.label + ' (' + count + ') appears');
      }
    }
    return report(gaps, 'PASS: ' + (what.length ? what.join(' and ') : 'no security requirement SEC# is defined in the spec') + ' in ' + name);
  }
  if (cmd === 'split') {
    const [requirementFile, ...parts] = args;
    if (!requirementFile || !parts.length) usage();
    return report(checkSplit(read(requirementFile), parts), 'PASS: every split statement is in its part file');
  }
  if (cmd === 'size') {
    const [folder, flag, stage] = args;
    if (!folder) usage();
    if (flag === '--guide') {
      if (!SIZE_GUIDE[stage]) usage();
      console.log(String(guideKb(stage)));
      return;
    }
    if (flag) usage();
    if (!fs.existsSync(folder)) {
      console.error('ledger.js: cannot read ' + folder);
      process.exit(2);
    }
    const r = checkSize(folder);
    for (const l of r.lines) console.log(l);
    if (r.over) {
      console.log('GAP: ' + r.over + ' stage file(s) are more than 50% over the size guide');
      process.exit(1);
    }
    console.log('PASS: all stage files are within 50% of the size guide');
    return;
  }
  usage();
}

main();
