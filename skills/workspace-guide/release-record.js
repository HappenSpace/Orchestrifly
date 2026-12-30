#!/usr/bin/env node
'use strict';
// The release record as a script (no AI): 08-release-record.md is built from facts that other files already hold.
//
//   node release-record.js "<item folder>"
//
// It copies from STATUS.md the header lines and the sections Code folders, Stages, Loop counters, Approved exceptions,
// Decisions and deviations, and Outward actions; counts the rows of DECISIONS.md; lists the stage files; and, for a code
// folder with git, adds the branch, the last commit and the uncommitted files (read-only git commands).
// It writes only 08-release-record.md in the item folder. Exit 0 done, 1 STATUS.md missing or wrong usage.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const SECTIONS = ['Code folders', 'Stages', 'Loop counters', 'Approved exceptions', 'Decisions and deviations', 'Outward actions'];

const folderArg = process.argv[2];
if (!folderArg || !fs.existsSync(path.join(folderArg, 'STATUS.md'))) {
  console.error('release-record: use  node release-record.js "<item folder>"  (the folder must hold STATUS.md)');
  process.exit(1);
}
const folder = path.resolve(folderArg);
const lines = fs.readFileSync(path.join(folder, 'STATUS.md'), 'utf8').replace(/\r\n/g, '\n').split('\n');

// header: the "- Key: value" lines before the first "## " heading
const firstHeading = lines.findIndex((l) => /^## /.test(l));
const header = lines.slice(0, firstHeading < 0 ? lines.length : firstHeading).filter((l) => /^- /.test(l));
function section(title) {
  const i = lines.findIndex((l) => l.startsWith('## ' + title));
  if (i < 0) return null;
  const rest = lines.slice(i + 1);
  const j = rest.findIndex((l) => /^## /.test(l));
  const body = (j < 0 ? rest : rest.slice(0, j)).join('\n').trim();
  return body || '(empty)';
}
const cells = (row) => row.split('|').slice(1, -1).map((c) => c.trim());
function git(cwd, args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.replace(/\s+$/, '') : null;
}

const out = [];
out.push('# Release record - ' + path.basename(folder), '');
out.push('- Stage: Release record', '- Written by: release-record.js (a script; facts copied from STATUS.md, DECISIONS.md and git, nothing judged)');
out.push('- Date: ' + new Date().toISOString().replace('T', ' ').slice(0, 16), '- Inputs read: STATUS.md, DECISIONS.md, the file list of the item folder', '- Status: built by script (no approval needed)', '');
out.push('## Item', ...(header.length ? header : ['- (no header lines in STATUS.md)']), '');
for (const title of SECTIONS) {
  const body = section(title);
  out.push('## ' + title, body === null ? '(not in STATUS.md)' : body, '');
}

// changed files, from git, for every code folder that has git
out.push('## Changed files (read from git now)');
const cf = section('Code folders');
const rows = cf && cf !== '(empty)' ? cf.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*-/.test(l)).slice(1).map(cells) : [];
let any = false;
for (const r of rows) {
  const [name, p, mode] = r;
  if (!p || !/with git/i.test(mode || '') || /without git/i.test(mode || '')) {
    if (name) out.push(`### ${name}`, /without git/i.test(mode || '') ? 'Without git: see the change report (`changes-<i>.md`) in the item folder.' : '(no path or mode in STATUS.md)');
    continue;
  }
  any = true;
  out.push(`### ${name} (${p})`);
  if (!fs.existsSync(p) || git(p, ['rev-parse', '--is-inside-work-tree']) !== 'true') {
    out.push('UNVERIFIED: the folder is missing or is not a git folder now.');
    continue;
  }
  const status = git(p, ['status', '--short']) || '';
  out.push('- Branch now: ' + (git(p, ['branch', '--show-current']) || '(detached)'), '- Last commit: ' + (git(p, ['log', '-1', '--format=%h %s']) || '(none)'));
  out.push('- Uncommitted files: ' + (status ? status.split('\n').length : 0), ...(status ? ['```', status, '```'] : []));
}
if (!rows.length) out.push('(no code folders in STATUS.md)');
out.push('');

// decisions and files
const decisionsFile = path.join(folder, 'DECISIONS.md');
const decisionRows = fs.existsSync(decisionsFile) ? fs.readFileSync(decisionsFile, 'utf8').split(/\r?\n/).filter((l) => /^\|/.test(l) && !/^\|\s*:?-/.test(l)).length - 1 : -1;
out.push('## Decisions', decisionRows < 0 ? '- DECISIONS.md is missing.' : `- ${Math.max(decisionRows, 0)} rows in DECISIONS.md (every question, answer and approval, with date).`, '');
const stages = section('Stages') || '';
out.push('## Tests', /\|\s*owed\b/i.test(stages) ? '- The automated tests of this item are OWED (see TESTS_OWED.md of the project).' : '- Not owed (see the Stages table).', '');
out.push('## Files of the item');
for (const f of fs.readdirSync(folder).sort()) {
  const full = path.join(folder, f);
  if (fs.statSync(full).isFile() && f !== '08-release-record.md') out.push(`- ${f} (${Math.max(1, Math.round(fs.statSync(full).size / 1024))} KB)`);
}
out.push('', '## Open questions', '- (none)', '', '## Unverified', any ? '- (none)' : '- No code folder with git was read.', '');

fs.writeFileSync(path.join(folder, '08-release-record.md'), out.join('\n'));
console.log('written: ' + path.join(folder, '08-release-record.md'));
