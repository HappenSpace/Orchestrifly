#!/usr/bin/env node
'use strict';
// The Discussion lane: checks the table of proposed items in DISCUSSION.md and turns the approved rows into inbox requests
// (no AI, no network).
//   node discussion-items.js check  <DISCUSSION.md> [--types CR,Bug,Defect,Query,AdHoc]
//   node discussion-items.js create <DISCUSSION.md> <work-items folder> [--only 1,2] [--types ...]
// The section "## Proposed items" holds a table with the columns  # | Type | Title | Scope | Order | Depends on.
// create writes only _inbox/<Type>/INB<nnn>-<title>/request.md for the chosen rows (the numbers come from inbox-number.js, in the order of the table; never overwriting) and adds one section
// "## Created items" to DISCUSSION.md. The folder of a type is made with its first request. It refuses a work-items folder that is not registered,
// a link, an existing request folder and a second run. Prints one JSON line.

const fs = require('fs');
const path = require('path');
const inboxNumber = require('./inbox-number');

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};

const COLUMNS = ['#', 'Type', 'Title', 'Scope', 'Order', 'Depends on'];
const DEFAULT_TYPES = ['CR', 'Bug', 'Defect', 'Query', 'AdHoc', 'Ad-Hoc'];
const MAX_ROWS = 12;
const DECISIONS_MAX = 3000;
const SECRET_RES = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bsk-[A-Za-z0-9_-]{20,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /(password|passwd|secret|api[_-]?key|token|pat)\s*[:=]\s*\S{6,}/i, /AccountKey=|SharedAccessSignature=|Server=.*Password=/i];
const ABSOLUTE_RE = /(^|[\s(`"'])([A-Za-z]:[\\/]|\/(Users|home|var|etc|opt)\/)/;
const BAD_TITLE_RE = /[<>:"\/\\|?*\u0000-\u001f]/;

const key = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const lstat = (f) => {
  try {
    return fs.lstatSync(f);
  } catch (e) {
    return null;
  }
};
const isPlainFile = (f) => {
  const s = lstat(f);
  return !!s && s.isFile() && !s.isSymbolicLink();
};
const isRealDir = (f) => {
  const s = lstat(f);
  return !!s && s.isDirectory() && !s.isSymbolicLink();
};

// A section: the text between "## <name>" and the next "## " heading (or the end).
function section(text, name) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => l.trim() === '## ' + name);
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) if (/^## /.test(lines[i])) { end = i; break; }
  return lines.slice(start + 1, end).join('\n').trim();
}

function parse(text, typesArg) {
  const problems = [];
  const types = (typesArg ? String(typesArg).split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_TYPES).concat(['Decision only']);
  const allowed = new Set(types.map((t) => t.toLowerCase()));
  const proposed = section(text, 'Proposed items');
  const decisions = section(text, 'Decisions');
  const rows = [];
  if (proposed === null) {
    problems.push('the section "## Proposed items" is missing');
    return { rows, problems, decisions };
  }
  const table = proposed.split('\n').filter((l) => l.trim().startsWith('|'));
  if (table.length < 3) {
    problems.push('the proposed items table needs a header row, a separator row and at least one item');
    return { rows, problems, decisions };
  }
  const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const header = cells(table[0]);
  if (header.join(' | ') !== COLUMNS.join(' | ')) problems.push('the columns must be: ' + COLUMNS.join(' | '));
  if (!/^\|?\s*:?-+/.test(table[1].trim().replace(/^\|/, ''))) problems.push('the second row of the table must be the separator row (---)');
  const data = table.slice(2);
  if (data.length > MAX_ROWS) problems.push('more than ' + MAX_ROWS + ' proposed items');
  data.forEach((line, i) => {
    const c = cells(line);
    const at = 'item ' + (i + 1) + ': ';
    if (c.length !== COLUMNS.length) {
      problems.push(at + 'the row has ' + c.length + ' cells instead of ' + COLUMNS.length + ' (a "|" inside a cell is not allowed)');
      return;
    }
    const [n, type, title, scope, order, dep] = c;
    if (!/^\d{1,2}$/.test(n) || Number(n) !== i + 1) problems.push(at + 'the numbers must be 1, 2, 3... in order');
    if (/^design$/i.test(type)) problems.push(at + 'the type "Design" is not used any more: write the type CR and start the title with "UI - "');
    else if (!allowed.has(type.toLowerCase())) problems.push(at + 'the type "' + type + '" is not one of: ' + types.join(', '));
    if (title.length < 3 || title.length > 80 || BAD_TITLE_RE.test(title)) problems.push(at + 'the title must have 3 to 80 characters and no path characters');
    if (!scope || scope.length > 600) problems.push(at + 'the scope is empty or longer than 600 characters');
    if (!/^[1-9]\d{0,1}$/.test(order)) problems.push(at + 'the order must be a number');
    let deps = [];
    if (dep !== '-' && dep !== '') {
      deps = dep.split(',').map((x) => x.trim());
      for (const d of deps) {
        if (!/^\d{1,2}$/.test(d) || Number(d) < 1 || Number(d) >= i + 1) problems.push(at + '"depends on" must name earlier items by number, or be "-" (found "' + dep + '")');
      }
    }
    rows.push({ n: i + 1, type, title, scope, order, dep: dep || '-', deps });
  });
  const all = (proposed + '\n' + (decisions || '')).split('\n');
  if (SECRET_RES.some((re) => re.test(all.join('\n')))) problems.push('the proposed items or the decisions look like they contain a secret');
  if (all.some((l) => ABSOLUTE_RE.test(l))) problems.push('the proposed items or the decisions contain an absolute path');
  if (rows.some((r) => r.type.toLowerCase() !== 'decision only') && !(decisions && decisions.trim())) problems.push('the section "## Decisions" is missing or empty');
  return { rows, problems, decisions };
}

function readDiscussion(arg) {
  const file = path.resolve(arg || '');
  if (!arg || path.basename(file) !== 'DISCUSSION.md') refuse('the first argument must be a file named DISCUSSION.md');
  if (!isPlainFile(file)) refuse('DISCUSSION.md is missing, is not a plain file, or is a link');
  return { file, text: fs.readFileSync(file, 'utf8') };
}

// the folder name as the list of types spells it, so "bug" never makes a second folder next to Bug
const typeFolder = (t, typesArg) => (/^ad-?hoc$/i.test(t) ? 'AdHoc' : (typesArg ? String(typesArg).split(',').map((s) => s.trim()) : DEFAULT_TYPES).find((x) => x.toLowerCase() === t.toLowerCase()) || t);
const folderName = (title) => title.replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);

// The work-items folder must belong to a registered project of a workspace.
function registeredWorkItems(wi) {
  let ctx = null;
  const realErr = process.stderr.write;
  process.stderr.write = () => true;
  try {
    ctx = require(path.join(__dirname, '..', '..', 'hooks', 'lib')).loadContext(wi);
  } catch (e) {
    ctx = null;
  } finally {
    process.stderr.write = realErr;
  }
  if (!ctx) refuse('no Orchestrifly workspace was found for this folder');
  if (!ctx.projects.some((p) => p.workItems && key(p.workItems) === key(wi))) refuse('this work-items folder is not registered in a workspace');
}

function create(d, wiArg, onlyArg, typesArg) {
  const parsed = parse(d.text, typesArg);
  if (parsed.problems.length) refuse('the proposed items did not pass the check: ' + parsed.problems.join('; '));
  if (/^## Created items\s*$/m.test(d.text)) refuse('this discussion already has a "## Created items" section; nothing was changed');
  const wi = path.resolve(wiArg || '');
  if (!wiArg || !isRealDir(wi) || path.basename(wi) !== 'work-items') refuse('the second argument must be the work-items folder of a project (not a link)');
  if (!isRealDir(path.join(wi, '_inbox'))) refuse('the work-items folder has no _inbox folder');
  registeredWorkItems(wi);
  const items = parsed.rows.filter((r) => r.type.toLowerCase() !== 'decision only');
  const only = onlyArg ? String(onlyArg).split(',').map((s) => Number(s.trim())) : items.map((r) => r.n);
  for (const n of only) if (!items.some((r) => r.n === n)) refuse('item ' + n + ' is not an item that can be created (it does not exist, or it is "Decision only")');
  const chosen = items.filter((r) => only.includes(r.n));
  if (!chosen.length) refuse('no item to create');
  const itemName = path.basename(path.dirname(d.file));
  const decisionsText = (parsed.decisions || '').length > DECISIONS_MAX ? parsed.decisions.slice(0, DECISIONS_MAX).trimEnd() + '\n[cut: the decisions were longer than ' + DECISIONS_MAX + ' characters; see DISCUSSION.md]' : parsed.decisions || '';
  const nums = inboxNumber.peek(wi, chosen.length);
  const plan = chosen.map((r, idx) => {
    const tf = typeFolder(r.type, typesArg);
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,40}$/u.test(tf)) refuse('item ' + r.n + ': the type "' + tf + '" cannot be a folder name');
    const base = folderName(r.title);
    if (!base) refuse('item ' + r.n + ': the title has no usable letters');
    const name = inboxNumber.fmt(nums[idx]) + '-' + base;
    const typeDir = path.join(wi, '_inbox', tf);
    if (lstat(typeDir) && !isRealDir(typeDir)) refuse('item ' + r.n + ': _inbox/' + tf + ' is not a folder (or is a link)');
    const dir = path.join(typeDir, name);
    if (lstat(dir)) refuse('item ' + r.n + ': _inbox/' + tf + '/' + name + ' already exists; nothing was changed (choose another title)');
    const text = '# ' + r.title + '\n\nSource: Discussion ' + itemName + ' (item ' + r.n + ' of ' + parsed.rows.length + ')\nOrder: ' + r.order + '\nDepends on: ' + (r.dep === '-' ? 'nothing' : 'item ' + r.deps.join(', item ')) + (/^UI - /.test(r.title) ? '\nPath: design' : '') + '\n\n## What it should deliver\n' + r.scope + '\n\n## Decisions from the discussion\n' + decisionsText + '\n';
    return { r, dir, file: path.join(dir, 'request.md'), text, rel: '_inbox/' + tf + '/' + name + '/request.md' };
  });
  if (new Set(plan.map((p) => key(p.dir))).size !== plan.length) refuse('two items would use the same folder name (choose different titles)');
  for (const p of plan) {
    fs.mkdirSync(p.dir, { recursive: true }); // with the folder of its type, when this is the first request of that type
    fs.writeFileSync(p.file, p.text, { flag: 'wx' });
  }
  inboxNumber.commit(wi, nums[nums.length - 1]);
  const decisionOnly = parsed.rows.filter((r) => r.type.toLowerCase() === 'decision only');
  let add = '\n## Created items\n' + plan.map((p) => '- ' + p.r.n + '. ' + p.r.type + ': ' + p.rel).join('\n') + '\n';
  if (decisionOnly.length) add += decisionOnly.map((r) => '- ' + r.n + '. Decision only: ' + r.title + ' (no request created)').join('\n') + '\n';
  fs.writeFileSync(d.file, d.text.replace(/\s*$/, '\n') + add);
  return { created: plan.map((p) => ({ n: p.r.n, type: p.r.type, path: p.rel })), decisionOnly: decisionOnly.map((r) => r.n) };
}

function main() {
  const argv = process.argv.slice(2);
  const [action, fileArg, wiArg] = argv;
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i > -1 ? argv[i + 1] : undefined;
  };
  if (!['check', 'create'].includes(action)) refuse('usage: discussion-items.js check <DISCUSSION.md> | create <DISCUSSION.md> <work-items folder> [--only 1,2]  (optional: --types CR,Bug,...)');
  const d = readDiscussion(fileArg);
  let result;
  if (action === 'check') {
    const p = parse(d.text, opt('--types'));
    result = { ok: !p.problems.length, items: p.rows.filter((r) => r.type.toLowerCase() !== 'decision only').length, decisionOnly: p.rows.filter((r) => r.type.toLowerCase() === 'decision only').length, problems: p.problems };
  } else result = create(d, wiArg, opt('--only'), opt('--types'));
  process.stdout.write(JSON.stringify(result) + '\n');
}

try {
  main();
} catch (e) {
  process.stderr.write('discussion-items: ' + (e instanceof Refuse ? e.message : 'unexpected error, nothing was changed') + '\n');
  process.exit(1);
}
