#!/usr/bin/env node
'use strict';
// Builds the item brief: a small file that lets an agent see the shape of an item without reading every stage file.
// No AI, the standard library only. It only COPIES lines from the item's own files (nothing is summarised or invented), so
// it can never be out of date once it is rebuilt. stage-close.js check rebuilds it after every stage.
//   node brief.js <item folder> [--out <file>]       (default output: <item folder>/brief.md)
// Contents: the status header, the stages that have started, the requirements (R#) and acceptance criteria (AC#), the spec
// outline and the TAC#, SEC#, PERF#, A11Y#, PRIV# rows, the plan tasks (T#), the test cases, the review findings, the open
// questions and the decisions of STATUS.md, the changed-file list of the handoff, and a "where to read more" index with
// section line numbers (use the Read tool with offset and limit to open just one section).
// A part of a split item (parent.json) takes the parent's requirement lines that carry its "[part N]" label.
// Exit 0: written (a file that is missing or in another shape is simply left out). Exit 1: the folder is missing.

const fs = require('fs');
const path = require('path');

const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';
const argv = process.argv.slice(2);
const folder = argv[0] && !argv[0].startsWith('--') ? path.resolve(argv[0]) : null;
const outIdx = argv.indexOf('--out');
const out = outIdx >= 0 && argv[outIdx + 1] ? path.resolve(argv[outIdx + 1]) : folder ? path.join(folder, 'brief.md') : null;
if (!folder) {
  console.error('usage: node brief.js <item folder> [--out <file>]');
  process.exit(1);
}
if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
  console.error('brief.js: cannot read the folder ' + folder);
  process.exit(1);
}

const read = (f) => {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch (e) {
    return null;
  }
};
const above = (t) => {
  const i = t.indexOf(QA_HEADING);
  return i < 0 ? t : t.slice(0, i);
};
const clip = (s, n) => {
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};
const lines = (t) => (t === null ? [] : above(t).split(/\r?\n/));
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

// the first line that defines an item of a kind (R1, AC3, TAC2, SEC1, T4): "- R1. ...", "| R1 | ...", "### T1 ..."
function defs(text, prefix, max, width, heading) {
  const re = new RegExp('^\\s*(?:' + (heading ? '#{2,5}\\s*|' : '') + '[-*]\\s*|\\|\\s*)\\**' + prefix + '(\\d+)\\**\\s*(?:\\[[^\\]]*\\]\\s*)?' + (heading ? '(?:\\s|$|[.:(\\[|])' : '(?:[.:()|\\u2014-]|\\s\\|)'));
  const seen = new Set();
  const rows = [];
  for (const l of lines(text)) {
    const m = re.exec(l);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    const body = l.replace(/^\s*(?:#{2,5}\s*|[-*]\s*|\|\s*)/, '').replace(new RegExp('^(' + prefix + '\\d+)\\s*\\|\\s*\\1\\s*\\|'), '$1 |');
    rows.push(clip(body, width));
  }
  return { rows: rows.slice(0, max), more: Math.max(0, rows.length - max), total: rows.length };
}

function listSection(title, d) {
  if (!d.total) return '';
  return '### ' + title + ' (' + d.total + ')\n' + d.rows.map((r) => '- ' + r).join('\n') + (d.more ? '\n- (+' + d.more + ' more: see the file)' : '') + '\n\n';
}

function headings(file, text) {
  if (text === null) return null;
  const all = text.split(/\r?\n/);
  const hs = [];
  all.forEach((l, i) => {
    const m = /^## (.+)$/.exec(l);
    if (m && !l.startsWith(QA_HEADING)) hs.push(clip(m[1], 56) + '@' + (i + 1));
  });
  return hs;
}

const base = path.basename(folder);
const status = read(path.join(folder, 'STATUS.md'));
let md = '# Brief - ' + base + '\n';
md += 'Built by a script from this item\'s own files (lines are copied, nothing is summarised). The full files are the truth: read a full file for anything that matters to your task; use the line numbers below with the Read tool (offset and limit) to open just one section.\n\n';

// ---- status
if (status !== null) {
  const sl = status.split(/\r?\n/);
  const head = [];
  for (const l of sl.slice(1)) {
    if (/^## /.test(l)) break;
    if (/^- /.test(l) && !/^- (Source|Source file)/.test(l)) head.push(clip(l.slice(2), 160));
  }
  md += '## Status\n' + head.map((h) => '- ' + h).join('\n') + '\n';
  const started = [];
  let inStages = false;
  for (const l of sl) {
    if (/^##\s/.test(l)) inStages = /^##\s+Stages\b/.test(l);
    if (!inStages || !l.trim().startsWith('|')) continue;
    const c = cells(l);
    if (c.length < 4 || c[0] === 'Stage' || /^-+$/.test(c[0].replace(/\s/g, ''))) continue;
    if (/^not started/i.test(c[2]) || /^not needed/i.test(c[2]) || /^not reported/i.test(c[2])) continue;
    started.push(clip(c[0] + ' (' + c[1] + '): ' + c[2] + (c[3] ? ', ' + c[3] : ''), 100));
  }
  if (started.length) md += '\n### Stages that have started\n' + started.map((s) => '- ' + s).join('\n') + '\n';
  const section = (name, max) => {
    const i = sl.findIndex((l) => new RegExp('^##\\s+' + name, 'i').test(l));
    if (i < 0) return '';
    const body = [];
    for (const l of sl.slice(i + 1)) {
      if (/^## /.test(l)) break;
      if (/^- /.test(l) && !/^- \(none\)/i.test(l)) body.push(clip(l, 230));
    }
    return body.length ? '\n### ' + name + ' (' + body.length + ')\n' + body.slice(0, max).join('\n') + (body.length > max ? '\n- (+' + (body.length - max) + ' more: see STATUS.md)' : '') + '\n' : '';
  };
  md += section('Open questions', 6) + section('Decisions and deviations', 8);
  md += '\n';
}

// ---- requirement (a part of a split item uses the parent's, only its own [part N] lines)
let reqText = read(path.join(folder, '01-requirement.md'));
let reqNote = '';
const pj = read(path.join(folder, 'parent.json'));
if (reqText === null && pj !== null) {
  try {
    const info = JSON.parse(pj);
    const parentReq = read(path.join(info.parent, '01-requirement.md'));
    if (parentReq !== null && Number.isInteger(info.part)) {
      const re = new RegExp('\\[part\\s*' + info.part + '\\]', 'i');
      reqText = above(parentReq).split(/\r?\n/).filter((l) => re.test(l)).join('\n');
      reqNote = ' (the parent\'s requirement lines labelled [part ' + info.part + '])';
    }
  } catch (e) {
    /* a bad parent.json is left out */
  }
}
const featFile = read(path.join(folder, '02a-feasibility.md'));
if (reqText !== null) {
  md += '## Requirement' + reqNote + '\n';
  const sm = (() => {
    const all = lines(read(path.join(folder, '01-requirement.md')) || '');
    let i = all.findIndex((l) => /^##\s.*(summary|goal)/i.test(l));
    if (i < 0) i = all.findIndex((l) => /^##\s/.test(l)); // a translated heading: take the first section
    if (i < 0) return '';
    for (const l of all.slice(i + 1)) if (l.trim() && !/^#/.test(l)) return clip(l, 320);
    return '';
  })();
  if (sm) md += 'Summary: ' + sm + '\n\n';
  md += listSection('Requirements R#', defs(reqText, 'R', 30, 90, false)) + listSection('Acceptance criteria AC#', defs(reqText, 'AC', 20, 80, false));
}

// ---- feasibility and spec
if (featFile !== null) {
  const v = lines(featFile).find((l) => /verdict/i.test(l));
  if (v) md += '## Feasibility\n- ' + clip(v.replace(/^[-*#\s]+/, ''), 170) + '\n\n';
}
const specNew = read(path.join(folder, '02-design-and-plan.md'));
const specText = specNew !== null ? specNew : read(path.join(folder, '02-technical-spec.md'));
if (specText !== null) {
  md += '## Technical spec (outline)\n';
  md += listSection('TAC# (technical acceptance criteria)', defs(specText, 'TAC', 20, 80, false));
  for (const [p, label] of [['SEC', 'Security SEC#'], ['PERF', 'Performance PERF#'], ['A11Y', 'Accessibility A11Y#'], ['PRIV', 'Data protection PRIV#']]) md += listSection(label, defs(specText, p, 12, 80, false));
}

// ---- plan, tasks, test plan
const planText = read(path.join(folder, '03-implementation-plan.md'));
if (planText !== null) md += '## Plan\n' + listSection('Tasks T#', defs(planText, 'T', 30, 70, true));
else if (specText !== null) {
  const d = defs(specText, 'T', 30, 70, true);
  if (d.total) md += '## Tasks in the spec (no separate plan)\n' + listSection('Tasks T#', d);
}
const tpText = read(path.join(folder, '05-test-plan.md'));
if (tpText !== null) {
  const tcs = [...above(tpText).matchAll(/^\s*\|\s*TC(\d+)\s*\|/gm)].map((m) => Number(m[1]));
  if (tcs.length) md += '## Test plan\n- ' + tcs.length + ' test cases (TC' + Math.min(...tcs) + ' to TC' + Math.max(...tcs) + '); see the file for the cases.\n\n';
}
const trText = read(path.join(folder, '06-test-report.md'));
if (trText !== null) {
  const v = lines(trText).find((l) => /verdict/i.test(l));
  if (v) md += '## Test report\n- ' + clip(v.replace(/^[-*#\s]+/, ''), 170) + '\n\n';
}

// ---- reviews
for (const [file, label] of [['04a-build-gate.md', 'Build and test gate'], ['04b-code-review.md', 'Code review'], ['04d-security-review.md', 'Security review']]) {
  const t = read(path.join(folder, file));
  if (t === null) continue;
  const v = lines(t).find((l) => /verdict/i.test(l));
  const fr = [];
  for (const l of lines(t)) {
    const m = /^\s*\|\s*([A-Z]{1,4}\d+)\s*\|\s*(BLOCKER|MAJOR|MINOR|NIT|CRITICAL|HIGH|MEDIUM|LOW)\s*\|/.exec(l);
    if (m) fr.push(m[1] + ' ' + m[2] + ': ' + clip(cells(l).slice(2, 4).join(' - '), 100));
  }
  md += '## ' + label + ' (' + file + ')\n' + (v ? '- ' + clip(v.replace(/^[-*#\s]+/, ''), 170) + '\n' : '') + fr.slice(0, 12).map((x) => '- ' + x).join('\n') + (fr.length > 25 ? '\n- (+' + (fr.length - 25) + ' more: see the file)' : '') + (fr.length ? '\n' : '') + '\n';
}

// ---- changed files (from the handoff)
const hoText = read(path.join(folder, '04-dev-handoff.md'));
if (hoText !== null) {
  const hl = above(hoText).split(/\r?\n/);
  const i = hl.findIndex((l) => /^##\s.*(files, per|changed files|changed and new files|file list)/i.test(l) || /exact list of (changed|new)/i.test(l));
  if (i >= 0) {
    // the per-folder sub-headings ("### <folder> (36 new files ...)") are the short answer; otherwise the first lines
    const body = [];
    const sub = [];
    for (const l of hl.slice(i + 1)) {
      if (/^## /.test(l)) break;
      if (/^###\s/.test(l)) sub.push(clip(l.replace(/^#+\s*/, ''), 120));
      else if (l.trim()) body.push(clip(l, 110));
    }
    const pick = sub.length ? sub : body;
    if (pick.length) md += '## Changed files (from the handoff)\n' + pick.slice(0, 8).map((b) => '- ' + b.replace(/^[-*]\s*/, '')).join('\n') + (pick.length > 12 ? '\n- (+' + (pick.length - 12) + ' more: see 04-dev-handoff.md)' : '') + '\n\n';
  }
}

// ---- where to read more
const idx = [];
for (const f of fs.readdirSync(folder).sort()) {
  if (!/^(0\d[a-z]?-.*|01-answer)\.md$/.test(f) && !/^06a-/.test(f)) continue;
  const full = path.join(folder, f);
  const size = fs.statSync(full).size;
  // section line numbers only for the big documents that agents tend to read again and again
  const big = /^(01-requirement|02-technical-spec|02-design-and-plan|03-implementation-plan|05-test-plan|04-dev-handoff|06-test-report)\.md$/.test(f) && size > 8 * 1024;
  const hs = big ? headings(f, read(full)) : null;
  idx.push('- ' + f + ' (' + Math.round(size / 1024) + ' KB)' + (hs && hs.length ? ': ' + hs.slice(0, 7).map((h) => clip(h, 36)).join('; ') : ''));
}
if (idx.length) md += '## Where to read more (section@line)\n' + idx.join('\n') + '\n';

if (md.length > 14000) md = md.slice(0, 13900) + '\n(brief cut: too long)\n';
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, md);
console.log('brief written: ' + out + ' (' + Math.round(md.length / 102.4) / 10 + ' KB)');
