#!/usr/bin/env node
'use strict';
// Checks the project's technology decisions file (work-items/TECH_DECISIONS.md). No AI, the standard library only.
//   node tech-check.js <TECH_DECISIONS.md>
//   node tech-check.js --keys                 (prints the 21 required area keys, one per line)
// The file has a table whose first column is the area key (kind, scale, data, frontend, ...). Every required key must have a
// row with a Decision, and a Status of "decided" or "not needed" ("not needed" also needs a reason in the Why column). A row
// that is "proposed", "unconfirmed", empty, or missing is a gap: the technology interview is not finished. A Version of
// "UNVERIFIED" is only reported (versions are confirmed at setup, never from memory).
// Exit 0: complete. Exit 1: gaps (each is printed). Exit 2: wrong usage or an unreadable file.

const fs = require('fs');

const KEYS = ['kind', 'scale', 'data', 'frontend', 'styling', 'responsive', 'a11y', 'backend', 'api', 'architecture', 'database', 'dataaccess', 'auth', 'hosting', 'testing', 'quality', 'logging', 'config', 'structure', 'locales', 'nfr'];
const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';

const arg = process.argv[2];
if (arg === '--keys' && process.argv.length === 3) {
  console.log(KEYS.join('\n'));
  process.exit(0);
}
if (!arg || arg.startsWith('--') || process.argv.length !== 3) {
  console.error('usage: node tech-check.js <TECH_DECISIONS.md> | node tech-check.js --keys');
  process.exit(2);
}
let text;
try {
  text = fs.readFileSync(arg, 'utf8');
} catch (e) {
  console.error('tech-check.js: cannot read ' + arg);
  process.exit(2);
}
const i = text.indexOf(QA_HEADING);
if (i >= 0) text = text.slice(0, i);

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const empty = (v) => !v || /^[-?–—\s]*$/.test(v) || /^(tbd|todo|unknown)$/i.test(v);

// the header row names the columns, so the order of the columns does not matter
let col = null;
const rows = new Map();
const dup = [];
for (const line of text.split(/\r?\n/)) {
  if (!line.trim().startsWith('|')) continue;
  const c = cells(line);
  if (/^-+$/.test(c[0].replace(/[\s:]/g, ''))) continue;
  const lower = c.map((x) => x.toLowerCase());
  if (lower.includes('key') && lower.includes('decision') && lower.includes('status')) {
    col = { key: lower.indexOf('key'), decision: lower.indexOf('decision'), why: lower.findIndex((x) => x.startsWith('why')), status: lower.indexOf('status'), version: lower.findIndex((x) => x.startsWith('version')) };
    continue;
  }
  if (!col) continue;
  const key = (c[col.key] || '').replace(/[`*]/g, '').toLowerCase();
  if (!KEYS.includes(key)) continue;
  if (rows.has(key)) dup.push(key);
  rows.set(key, { decision: c[col.decision], why: col.why >= 0 ? c[col.why] : '', status: (c[col.status] || '').replace(/[`*]/g, '').toLowerCase(), version: col.version >= 0 ? c[col.version] : '' });
}

const gaps = [];
let decided = 0;
let notNeeded = 0;
let unverified = 0;
if (!col) gaps.push('no table with the columns Key, Decision and Status was found');
for (const k of dup) gaps.push(k + ': the key appears more than once');
for (const k of KEYS) {
  const r = rows.get(k);
  if (!r) {
    if (col) gaps.push(k + ': no row');
    continue;
  }
  if (empty(r.decision)) gaps.push(k + ': the Decision is empty');
  if (r.status === 'decided') decided++;
  else if (r.status === 'not needed') {
    notNeeded++;
    if (empty(r.why)) gaps.push(k + ': "not needed" needs a reason in the Why column');
  } else gaps.push(k + ': Status is "' + (r.status || 'empty') + '"; it must be "decided" or "not needed" (the user has not confirmed it)');
  if (/unverified/i.test(r.version || '')) unverified++;
}
for (const g of gaps) console.log('GAP: ' + g);
if (gaps.length) process.exit(1);
console.log('PASS: all ' + KEYS.length + ' areas are settled (' + decided + ' decided, ' + notNeeded + ' not needed); ' + unverified + ' version(s) still UNVERIFIED (to be confirmed at setup)');
