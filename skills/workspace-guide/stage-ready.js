#!/usr/bin/env node
'use strict';
// Is an item ready for one stage? Used by a stage shortcut (/orchestrifly:work-item CR014 build) before it runs a stage.
// No AI, the standard library only, read-only.
//
//   node stage-ready.js <item folder> <stage>
//   stages (the seven stages the user sees, and the feasibility study on its own): plan, feasibility, design,
//   develop, build, review, test, deploy
//   plan = the requirement (and the feasibility study when it runs); design = the design and plan; develop = the
//   development; build = the build and gates; deploy = the release notes. Fix lane: plan = the problem statement,
//   design = the Full-path design and plan. Query lane: plan = the answer.
//
// It reads the Stages table of STATUS.md. An earlier stage counts as done when its state is approved, done, passed,
// skipped (express path, or by the CEO: a recorded decision), owed, not needed or "in the code review (express)".
// An approved row with a hash must still match its file (the text above the "CEO Q&A and decision" heading).
// Prints one line per finding, then READY or NOT READY.
//   OK <stage row> | SKIPPED <stage row> (<state>) | MISSING <stage row> (<file>): <state> | CHANGED <file> | GONE <file>
//   | UNREADABLE <stage row>: a row with fewer than 5 cells (it is never guessed)
// For the stage test one more line says what the one shortcut does now (skill `test-lane`, "What the shortcut test does"):
//   TEST: needs-requirement | write-cases | update-cases | wait-development | review-first | run-tests | test-again | passed
// Exit 0: ready. Exit 1: not ready. Exit 2: wrong usage, no STATUS.md, a stage this lane does not have, or a lane with
// its own stages (Ad-Hoc until it becomes a CR, Discuss, PR review, Hacker, Test, a design).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';
const STAGES = ['plan', 'feasibility', 'design', 'develop', 'build', 'review', 'test', 'deploy'];
const SPEC = ['02-design-and-plan.md', '02-technical-spec.md'];
const DONE = /^(approved|done|passed|skipped|owed|not needed|in the code review|written|confirmed|accepted)/i;

function usage(msg) {
  if (msg) console.error(msg);
  console.error('usage: node stage-ready.js <item folder> <stage>   (stages: ' + STAGES.join(', ') + ')');
  process.exit(2);
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
function readRows(statusText) {
  const rows = [];
  let inStages = false;
  for (const l of statusText.split(/\r?\n/)) {
    if (/^##\s/.test(l)) inStages = /^##\s+Stages\b/.test(l);
    if (!inStages || !l.trim().startsWith('|')) continue;
    const c = cells(l);
    if (c.length < 2 || /^stage$/i.test(c[0]) || /^:?-+:?$/.test(c[0].replace(/\s/g, ''))) continue;
    rows.push({ name: c[0], file: c[1], state: c[2] || '', hash: c[4] || '', cells: c.length });
  }
  return rows;
}

// What each stage needs, by the file names of the rows it depends on. `optional` rows count only when they exist.
function needs(lane, pathLine, stage) {
  const req = { files: ['01-requirement.md'] };
  const spec = { files: SPEC };
  // the Development row names the handoff, or the progress log when the CEO skipped the handoff
  const handoff = { files: ['04-dev-handoff.md', '03a-progress-log.md'] };
  const gate = { files: ['04a-build-gate.md'] };
  const review = { files: ['04b-code-review.md'] };
  const security = { files: ['04d-security-review.md'], optional: true };
  const tests = { files: ['06-test-report.md'] };
  if (lane === 'query') {
    if (stage === 'plan') return [];
    return null;
  }
  const express = /express/i.test(pathLine);
  const table = {
    plan: [],
    feasibility: lane === 'fix' ? null : [req],
    design: [req, ...(lane === 'fix' ? [] : [{ files: ['02a-feasibility.md'], optional: true }])],
    develop: lane === 'fix' && express ? [req] : [spec],
    build: [handoff],
    review: [gate],
    test: [req, review, security],
    deploy: [review, security, tests],
  };
  return table[stage];
}

function hashOf(text) {
  const i = text.indexOf(QA_HEADING);
  return crypto.createHash('sha256').update(i < 0 ? text : text.slice(0, i)).digest('hex');
}

// What `test` does now, from what exists. Cases need only the requirement; the run needs the development and the review.
function testAction(folder, rows, pathLine) {
  const row = (f) => rows.find((r) => r.file.includes(f)) || { state: '' };
  const done = (f) => DONE.test(row(f).state);
  const real = (f) => done(f) && !/^(owed|skipped|not needed)/i.test(row(f).state);
  if (!done('01-requirement.md')) return 'needs-requirement';
  const express = /express/i.test(pathLine);
  if (!express && !real('05-test-plan.md')) return 'write-cases';
  const text = (f) => {
    try {
      return fs.readFileSync(f, 'utf8');
    } catch (e) {
      return null;
    }
  };
  let basis = {};
  let parent = null;
  try {
    basis = JSON.parse(text(path.join(folder, 'cases-basis.json')) || '{}') || {};
    parent = (JSON.parse(text(path.join(folder, 'parent.json')) || '{}') || {}).parent;
  } catch (e) {
    basis = {};
  }
  if (!express && Object.keys(basis).length) {
    const spec = SPEC.map((f) => text(path.join(folder, f))).find((t) => t !== null);
    let req = text(path.join(folder, '01-requirement.md'));
    if (req === null && typeof parent === 'string') req = text(path.join(parent, '01-requirement.md'));
    if ((req !== null && hashOf(req) !== basis.requirement) || (spec !== undefined && done(SPEC[0]) && hashOf(spec) !== basis.design)) return 'update-cases';
  }
  if (real('06-test-report.md')) return 'passed';
  if (!done('04-dev-handoff.md') && !done('03a-progress-log.md')) return 'wait-development';
  if (!done('04b-code-review.md') || (row('04d-security-review.md').state && !done('04d-security-review.md'))) return 'review-first';
  return fs.existsSync(path.join(folder, '06-test-report.md')) ? 'test-again' : 'run-tests';
}

function main() {
  const [folder, stage] = process.argv.slice(2);
  if (!folder || !STAGES.includes(stage)) usage();
  let status;
  try {
    status = fs.readFileSync(path.join(folder, 'STATUS.md'), 'utf8');
  } catch (e) {
    usage('no STATUS.md in ' + folder);
  }
  // the lane ends at two spaces or the end of the line (newer items write "Lane: CR   Path: full" on one line)
  const laneWord = ((/Lane:\s*(.+?)(?:\s{2,}|\s*$)/m.exec(status) || [])[1] || 'CR').trim().toLowerCase();
  // only the CR, Fix and Query lanes have these stages; the other lanes (Ad-Hoc until its finding makes it a CR, Discuss,
  // PR review, Hacker, Test, a design) run their own stages when the item is opened
  if (!['cr', 'fix', 'query'].includes(laneWord)) usage('the ' + laneWord + ' lane has its own stages: open the item instead of naming a stage');
  const lane = laneWord === 'fix' ? 'fix' : laneWord === 'query' ? 'query' : 'cr';
  const pathLine = (/Path:\s*([^\r\n]*)/.exec(status) || [])[1] || '';
  if (/^design\b/i.test(pathLine.trim())) usage('a UI design (Path: design) has its own stages: open the item instead of naming a stage');
  const need = needs(lane, pathLine, stage);
  if (!need) usage('the ' + laneWord + ' lane has no stage "' + stage + '"');
  const rows = readRows(status);
  let missing = 0;
  if (stage === 'plan') {
    const src = path.join(folder, 'source');
    const hasRequest = fs.existsSync(src) && fs.readdirSync(src).some((f) => f.endsWith('.md'));
    if (hasRequest || fs.existsSync(path.join(folder, '00-raw-item.md'))) console.log('OK Request');
    else {
      console.log('MISSING Request (source/request.md): no request file');
      missing++;
    }
  }
  for (const n of need) {
    // the File cell may hold more than the name: "01-requirement.md (parent CR001)", "07-release-notes.md, 08-..."
    const has = (cell, f) => new RegExp('(^|[\\s,(/\\\\])' + f.replace(/[.]/g, '\\.') + '($|[\\s,);])').test(cell);
    const row = rows.find((r) => n.files.some((f) => has(r.file, f)));
    const named = row ? n.files.find((f) => has(row.file, f)) : '';
    if (!row) {
      if (n.optional) continue;
      console.log('MISSING ' + n.files[0] + ': no row in the Stages table');
      missing++;
      continue;
    }
    if (row.cells < 5) {
      console.log('UNREADABLE ' + row.name + ': its row in STATUS.md has ' + row.cells + ' of 5 cells; fix the row (Stage | File | State | Approved | Hash)');
      missing++;
      continue;
    }
    if (n.optional && /^not (needed|started)/i.test(row.state) && !fs.existsSync(path.join(folder, named))) continue;
    if (!DONE.test(row.state)) {
      console.log('MISSING ' + row.name + ' (' + row.file + '): ' + (row.state || 'no state'));
      missing++;
      continue;
    }
    if (/^skipped|^owed|^not needed|^in the code review/i.test(row.state)) {
      console.log('SKIPPED ' + row.name + ' (' + row.state + ')');
      continue;
    }
    const file = path.join(folder, named);
    if (/^approved in /i.test(row.state)) {
      console.log('OK ' + row.name + ' (' + row.state + ')');
      continue;
    }
    if (!fs.existsSync(file)) {
      // an approved file (with its hash) must still exist; a row marked done without a hash may name a file that was
      // never written (for example "done; handoff file skipped by the CEO")
      if (/^[0-9a-f]{64}$/i.test(row.hash)) {
        console.log('GONE ' + named);
        missing++;
      } else console.log('OK ' + row.name + ' (' + row.state + '; no file)');
      continue;
    }
    if (/^[0-9a-f]{64}$/i.test(row.hash) && hashOf(fs.readFileSync(file, 'utf8')) !== row.hash.toLowerCase()) {
      console.log('CHANGED ' + named);
      missing++;
      continue;
    }
    console.log('OK ' + row.name);
  }
  if (stage === 'test') console.log('TEST: ' + testAction(folder, rows, pathLine));
  console.log(missing ? 'NOT READY for ' + stage : 'READY for ' + stage);
  process.exit(missing ? 1 : 0);
}

main();
