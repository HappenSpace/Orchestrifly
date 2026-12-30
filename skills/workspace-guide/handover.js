#!/usr/bin/env node
'use strict';
// Hands an item over to the next person and takes one in. No AI, no network, the standard library only.
//   node handover.js make    <item folder> --role <text> [--name <text>] [--ticket <text>] [--made <text>] [--open <text>] [--back <text>] [--dry]
//       writes <work-items>/_handover/<number>-<title> v<version>/ : HANDOVER.md (the description), handover.json and files/.
//       --back <text>: problems for the developer. --dry: only list what would be sent.
//   node handover.js inspect <handover folder> <work-items folder>      check it and say whether its item is already here
//   node handover.js take    <handover folder> <work-items folder> [--type <type folder>]   put it into _inbox/<Type>/INB<nnn>-<title>/
//   node handover.js start   <inbox folder> <item folder> [--project <name>]   a new item: the files move from the inbox into it
//   node handover.js join    <inbox folder> <item folder> [--replace <file,file>] [--apply]   more work for an item that is here
// The documents exist once: they move from the inbox into the item. mapping.json in the item keeps the first number, the
// version, the history and the ID that all copies of the item share. Paths of the sender's computer are taken out.
// What arrives is data from another person: file names, links, sizes and fingerprints are checked, and nothing is run.
// Prints one JSON line. Exit 0: done. Exit 1: refused (the message says why). Exit 2: wrong usage.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const inboxNumber = require('./inbox-number');
const { mask } = require('../pr-review/mask-secrets');

const QA_HEADING = '## CEO Q&A and decision (written by the orchestrator)';
const DONE = /^(approved|done|passed|skipped|owed|not needed|in the code review|written|confirmed|accepted)/i;
const STATE = /^(approved|done|passed|skipped|owed|not needed|in the code review|written|confirmed|accepted|not started|in progress|awaiting approval|changes requested|failed|not chosen|only if|not reported|paused|stopped)/i;
const SEVEN = [
  ['Plan', /^01-(requirement|answer|finding)\.md$/],
  ['Design', /^02-(design-and-plan|technical-spec)\.md$/],
  ['Development', /^(04-dev-handoff|03a-progress-log)\.md$/],
  ['Build', /^04a-build-gate\.md$/],
  ['Review', /^(04b-code-review|04d-security-review)\.md$/],
  ['Test', /^(05-test-plan|06-test-report)\.md$/],
  ['Deploy', /^07-release-notes\.md$/],
];
const STAGE_FILE = /^\d\d[a-z]?-[\w.-]+\.(md|html)$/;
const FROM_LINE = /^> From [A-Z]{2,6}\d+ \| .*\r?\n\r?\n?/m;
const NUMBER = /^[A-Z]{2,6}\d{1,6}$/;
const MAX_FILES = 300;
const MAX_BYTES = 100 * 1024 * 1024;

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};
const lstat = (p) => {
  try {
    return fs.lstatSync(p);
  } catch (e) {
    return null;
  }
};
const isDir = (p) => {
  const s = lstat(p);
  return !!s && s.isDirectory() && !s.isSymbolicLink();
};
const isFile = (p) => {
  const s = lstat(p);
  return !!s && s.isFile() && !s.isSymbolicLink();
};
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
const clean = (v, max) => String(v === undefined || v === null ? '' : v).replace(/[\x00-\x1f\x7f|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 200);
const above = (t) => (t.includes(QA_HEADING) ? t.slice(0, t.indexOf(QA_HEADING)) : t);
const stageHash = (t) => sha(above(t)); // the same rule as stage-close.js
// the content, whoever sent it: without the "From" line, empty lines and spaces at the end of a line
const bodyHash = (t) => sha(above(t).replace(FROM_LINE, '').split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean).join('\n'));
const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
};
function readJson(file, what) {
  if (!isFile(file) || fs.statSync(file).size > 2 * 1024 * 1024) refuse(what + ' is missing or is not a plain file');
  try {
    const o = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (isObj(o)) return o;
  } catch (e) {
    // refused below
  }
  return refuse(what + ' cannot be read');
}
function writeWhole(file, text) {
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, { flag: 'wx' });
  fs.renameSync(tmp, file);
}

function workItems(arg) {
  const wi = path.resolve(arg || '');
  if (!arg || !isDir(wi) || path.basename(wi) !== 'work-items' || !isDir(path.join(wi, '_inbox')) || !isDir(path.join(wi, '_items'))) refuse('the work-items folder of a project is needed');
  return wi;
}
function itemFolder(arg) {
  const dir = path.resolve(arg || '');
  const m = /^([A-Z]{2,6}\d+)-(.+)$/.exec(path.basename(dir));
  if (!arg || !m || path.basename(path.resolve(dir, '..', '..')) !== '_items') refuse('an item folder is needed (<work-items>/_items/<Type>/<number>-<title>)');
  return { dir, number: m[1], prefix: m[1].replace(/\d+$/, ''), title: m[2], type: path.basename(path.dirname(dir)), wi: path.resolve(dir, '..', '..', '..') };
}

// ---- STATUS.md
function readStatus(dir) {
  const f = path.join(dir, 'STATUS.md');
  if (!isFile(f)) refuse('STATUS.md is missing in ' + path.basename(dir));
  const text = fs.readFileSync(f, 'utf8');
  const rows = [];
  let on = false;
  for (const l of text.split(/\r?\n/)) {
    if (/^##\s/.test(l)) on = /^##\s+Stages\b/.test(l);
    if (!on || !l.trim().startsWith('|')) continue;
    const c = cells(l);
    if (c.length < 5 || /^stage$/i.test(c[0]) || /^:?-+:?$/.test(c[0].replace(/\s/g, ''))) continue;
    rows.push({ name: c[0], file: c[1], state: c[2], approved: c[3] });
  }
  const val = (re) => clean((re.exec(text) || [])[1], 60);
  return { text, rows, lane: val(/Lane:\s*(.+?)(?:\s{2,}|\s*$)/m), path: val(/Path:\s*([^\r\n]*)/) };
}
const fileOf = (row) => (/\b\d\d[a-z]?-[\w.-]+\.(?:md|html)\b/.exec(row.file) || [''])[0];
const stagesWith = (rows) => SEVEN.map(([name, re]) => ({ name, rows: rows.filter((r) => re.test(fileOf(r))) })).filter((s) => s.rows.length);
// a feasibility study or a review that is not needed never holds a stage back: its state says so
const doneStages = (rows) => stagesWith(rows).filter((s) => s.rows.every((r) => DONE.test(r.state))).map((s) => s.name);
const nextStage = (rows) => {
  const s = stagesWith(rows).find((x) => !x.rows.every((r) => DONE.test(r.state)));
  return s ? s.name : 'nothing: all stages are done';
};

// the requirement points R1, R2 ... with their text, to say what changed between two versions
function pointsOf(text) {
  const out = {};
  for (const l of above(text || '').split(/\r?\n/)) {
    const m = /^\s*(?:[-*]\s+|\|\s*)?\**R(\d+)\b\**[.:)\s|]*(.*)$/.exec(l);
    if (m && !out['R' + Number(m[1])] && clean(m[2]).length > 3) out['R' + Number(m[1])] = clean(m[2].replace(/\*\*/g, ''), 300);
  }
  return out;
}
function changes(before, now) {
  const n = (k) => Number(k.slice(1));
  const keys = [...new Set([...Object.keys(before), ...Object.keys(now)])].sort((a, b) => n(a) - n(b));
  return keys.filter((k) => before[k] !== now[k]).map((k) => k + (before[k] === undefined ? ' added: ' + now[k] : now[k] === undefined ? ' removed' : ' changed: ' + now[k]));
}

// ---- mapping.json: who the item is, on every computer
const mappingFile = (dir) => path.join(dir, 'mapping.json');
function loadMapping(it) {
  if (!lstat(mappingFile(it.dir))) return { format: 1, id: crypto.randomUUID(), first: it.number, version: 0, points: {}, requirement: '', files: {}, done: [], history: [] };
  const m = readJson(mappingFile(it.dir), 'mapping.json');
  for (const k of ['points', 'files']) if (!isObj(m[k])) m[k] = {};
  for (const k of ['done', 'history']) if (!Array.isArray(m[k])) m[k] = [];
  return m;
}
const saveMapping = (dir, m) => writeWhole(mappingFile(dir), JSON.stringify(m, null, 2) + '\n');

// ---- paths of this computer
function pathCleaner(it) {
  const known = [];
  const add = (p, label) => {
    if (typeof p === 'string' && p.length > 3) known.push([path.resolve(p), label]);
  };
  add(it.dir, '<item>');
  add(it.wi, '<work-items>');
  let dir = it.wi;
  for (let i = 0; i < 6 && !isFile(path.join(dir, 'workspace.json')); i++) dir = path.dirname(dir);
  if (isFile(path.join(dir, 'workspace.json'))) {
    add(dir, '<Orchestrifly>');
    try {
      for (const p of JSON.parse(fs.readFileSync(path.join(dir, 'workspace.json'), 'utf8')).projects || []) {
        for (const f of p.codeFolders || []) add(path.resolve(dir, typeof f === 'string' ? f : f.path || '.'), '<code: ' + path.basename(typeof f === 'string' ? f : f.path || '') + '>');
        if (p.folder) add(path.resolve(dir, p.folder), '<project>');
      }
    } catch (e) {
      // the general rule below still takes the paths out
    }
  }
  add(os.homedir(), '<home>');
  known.sort((a, b) => b[0].length - a[0].length);
  const rx = known.map(([p, label]) => [new RegExp(p.split(/[\\/]+/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(?:\\\\{1,2}|/)') + '(?![\\w-])', process.platform === 'win32' ? 'gi' : 'g'), label]);
  return (text) => {
    let t = text;
    for (const [re, label] of rx) t = t.replace(re, () => label);
    // any other full path: only its last part stays
    t = t.replace(/(?<![\w/])[A-Za-z]:[\\/](?:[^\\/:*?"<>|\r\n`)\]]+[\\/])*([^\\/:*?"<>|\r\n`)\],;\s]*)/g, (m, last) => '<path>' + (last ? '/' + last : ''));
    return t.replace(/(?<![\w./:>-])\/(?:home|Users|mnt|var|opt|tmp)\/(?:[^/\s"'`|<>)]+\/)*([^/\s"'`|<>)]*)/g, (m, last) => '<path>' + (last ? '/' + last : ''));
  };
}

function walk(dir, rel) {
  const out = [];
  if (!isDir(dir)) return out;
  for (const e of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, e);
    if (isDir(full)) out.push(...walk(full, rel + e + '/'));
    else if (isFile(full)) out.push([rel + e, full]);
  }
  return out;
}

// places in the files to send that look like a password, a token or a key: never the value
const TEXT_FILE = /\.(md|txt|html?|json|xml|config|ya?ml|csv|log|sql|cs|js|ts|ini|properties|env|ps1|sh)$/i;
function secretsIn(list) {
  const out = [];
  for (const [name, full] of list) {
    if (!TEXT_FILE.test(name) || fs.statSync(full).size > 2 * 1024 * 1024) continue;
    for (const x of mask(fs.readFileSync(full, 'utf8'), name).found) if (x.strong) out.push({ file: name, line: x.line, kind: x.kind });
  }
  return out.slice(0, 50);
}

// ---- make
function make(arg, opt) {
  const it = itemFolder(arg);
  if (!isDir(it.dir)) refuse('the item folder does not exist');
  const role = clean(opt.role, 60);
  if (!role) refuse('the role of the person is needed (--role)');
  const st = readStatus(it.dir);
  const m = loadMapping(it);
  const cleanPaths = pathCleaner(it);
  const list = fs.readdirSync(it.dir).filter((f) => (STAGE_FILE.test(f) || /^(DECISIONS|changes-\d+)\.md$/.test(f)) && isFile(path.join(it.dir, f))).sort().map((f) => [f, path.join(it.dir, f)]);
  list.push(...walk(path.join(it.dir, 'source'), 'source/'), ...walk(path.join(it.dir, 'attachments'), 'attachments/'));
  // a part of a split item uses the requirement of its parent
  let part = null;
  if (isFile(path.join(it.dir, 'parent.json')) && !isFile(path.join(it.dir, '01-requirement.md'))) {
    const pj = readJson(path.join(it.dir, 'parent.json'), 'parent.json');
    const req = typeof pj.parent === 'string' ? path.join(pj.parent, '01-requirement.md') : '';
    if (!Number.isInteger(pj.part) || !isFile(req)) refuse('the requirement of the split item was not found');
    part = pj.part;
    list.push(['parent/01-requirement.md', req]);
  }
  if (!list.some(([n]) => n.startsWith('source/'))) refuse('the request (source/request.md) is missing');
  if (list.length > MAX_FILES) refuse('there are more than ' + MAX_FILES + ' files');
  if (list.reduce((s, [, f]) => s + fs.statSync(f).size, 0) > MAX_BYTES) refuse('the files are larger than 100 MB; take large attachments out first');

  const reqFile = list.find(([n]) => /^(parent\/)?01-requirement\.md$/.test(n));
  const reqText = reqFile ? cleanPaths(fs.readFileSync(reqFile[1], 'utf8')) : '';
  const points = pointsOf(reqText);
  const requirement = reqText ? bodyHash(reqText) : '';
  const changed = m.version ? changes(m.points, points) : [];
  const version = !m.version ? 1 : requirement !== m.requirement ? m.version + 1 : m.version;
  const done = doneStages(st.rows);
  const back = clean(opt.back, 600);
  const waitingFor = back ? 'Development (problems to fix)' : nextStage(st.rows);
  const fresh = done.filter((s) => !m.done.includes(s));
  const did = back ? 'Problems found' : fresh.length ? fresh.join(', ') : version > m.version ? 'New version of the requirement' : 'Sent again';
  const date = today();
  const by = role + (clean(opt.name, 60) ? ', ' + clean(opt.name, 60) : '');
  const result = { number: it.number, first: m.first, version, waitingFor, did, changed, files: list.map(([n]) => n), secrets: secretsIn(list) };
  if (opt.dry) return Object.assign({ dry: true }, result);

  const outRoot = path.join(it.wi, '_handover');
  if (lstat(outRoot) && !isDir(outRoot)) refuse('_handover is not a folder');
  let out = path.join(outRoot, it.number + '-' + it.title + ' v' + version);
  for (let i = 2; lstat(out); i++) out = path.join(outRoot, it.number + '-' + it.title + ' v' + version + ' (' + i + ')');
  fs.mkdirSync(path.join(out, 'files'), { recursive: true });
  const approvedOf = (name) => (st.rows.find((r) => fileOf(r) === name) || {}).approved || '';
  const files = [];
  const known = {};
  for (const [name, full] of list) {
    const dest = path.join(out, 'files', ...name.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    let data = fs.readFileSync(full);
    if (!name.startsWith('attachments/') && /\.(md|html|txt)$/i.test(name)) {
      let t = cleanPaths(data.toString('utf8'));
      if (STAGE_FILE.test(name) && name.endsWith('.md')) {
        const body = bodyHash(t);
        const old = isObj(m.files[name]) ? m.files[name] : {};
        const from = old.body === body && old.from ? old.from : '> From ' + m.first + ' | version ' + version + ' | prepared by ' + clean(by, 130) + ' | made ' + date + (approvedOf(name) ? ' | approved ' + clean(approvedOf(name), 20) : '');
        t = t.replace(FROM_LINE, '');
        const i = /^#\s.*$/m.exec(above(t));
        t = i ? t.slice(0, i.index + i[0].length) + '\n\n' + from + '\n' + t.slice(i.index + i[0].length).replace(/^\r?\n/, '\n') : from + '\n\n' + t;
        known[name] = { body: bodyHash(t), from };
      }
      data = Buffer.from(t, 'utf8');
    }
    fs.writeFileSync(dest, data, { flag: 'wx' });
    files.push({ path: name, sha256: sha(data) });
  }
  const history = m.history.concat([{ role: by, number: it.number, did, version, date }]).slice(-100);
  const j = {
    format: 1, id: m.id, made: new Date().toISOString(), type: it.type, prefix: it.prefix, first: m.first, number: it.number, title: it.title,
    ticket: clean(opt.ticket || m.ticket, 120), version, preparedBy: { role, name: clean(opt.name, 60) }, lane: st.lane, path: st.path, part,
    stages: st.rows.filter((r) => !/^request$/i.test(r.name)).map((r) => ({ name: r.name, file: r.file, state: DONE.test(r.state) || /^changes requested|^failed/i.test(r.state) ? r.state : 'not started', approved: r.approved })),
    waitingFor, back, whatWasMade: clean(opt.made, 600), stillOpen: clean(opt.open, 600), changed, points, requirement, files, history,
  };
  fs.writeFileSync(path.join(out, 'handover.json'), JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
  fs.writeFileSync(path.join(out, 'HANDOVER.md'), describe(j), { flag: 'wx' });
  Object.assign(m, { version, points, requirement, files: Object.assign(m.files, known), done: [...new Set([...m.done, ...done])], history, ticket: j.ticket });
  saveMapping(it.dir, m);
  return Object.assign({ folder: out }, result);
}

function describe(j) {
  const row = (a, b) => (b ? '| ' + a + ' | ' + clean(b, 700) + ' |\n' : '');
  const done = doneStages(j.stages);
  const left = stagesWith(j.stages).filter((s) => s.rows.every((r) => /^(skipped|owed)/i.test(r.state))).map((s) => s.name);
  const approved = j.stages.map((s) => s.approved).filter(Boolean).sort().pop();
  return '# Handover - ' + j.title + '\n\n| | |\n|---|---|\n' +
    row('Item', j.first + (j.number !== j.first ? ' (' + j.number + ' on the sender\u2019s computer)' : '')) + row('Version', String(j.version)) +
    row('Prepared by', j.preparedBy.role + (j.preparedBy.name ? ', ' + j.preparedBy.name : '')) + row('Made on', j.made.slice(0, 10)) + row('Last approval on', approved) + row('Ticket', j.ticket) +
    row('Stages done', done.filter((s) => !left.includes(s)).join(', ') || 'none yet') + row('Left out or owed', left.join(', ')) + row('Waiting for', j.waitingFor) +
    row('Problems to fix', j.back) + row('What was made', j.whatWasMade) + row('Still open', j.stillOpen) +
    (j.changed.length ? '\n## Changed since the last version\n' + j.changed.map((c) => '- ' + clean(c, 330)).join('\n') + '\n' : '') +
    '\n## Where it has been\n| Person | Number there | What was done | Version | Date |\n|---|---|---|---|---|\n' + j.history.map((h) => '| ' + [h.role, h.number, h.did, h.version, h.date].map((x) => clean(x, 130)).join(' | ') + ' |').join('\n') +
    '\n\n## Files\n' + j.files.map((f) => '- files/' + f.path).join('\n') +
    '\n\n## For the next person\nIn Claude Code with Orchestrifly, type `/orchestrifly:work-item handover` and give this folder. The name above is what the person typed.\n\n_Prepared with Orchestrifly (beta). Please review before you rely on it._\n';
}

// ---- what arrives
const NAME_OK = /^[^\\/:*?"<>|\x00-\x1f]{1,150}$/;
function pathAllowed(p) {
  if (typeof p !== 'string') return false;
  if (STAGE_FILE.test(p) || /^(DECISIONS|changes-\d+)\.md$/.test(p) || p === 'parent/01-requirement.md') return true;
  const s = p.split('/');
  return /^(source|attachments)$/.test(s[0]) && s.length > 1 && s.length < 6 && s.every((x) => NAME_OK.test(x) && !/^\.+$|[. ]$/.test(x));
}
function readPackage(arg) {
  const dir = path.resolve(arg || '');
  if (!arg || !isDir(dir)) refuse('the handover folder was not found (a folder is needed, not a link)');
  const j = readJson(path.join(dir, 'handover.json'), 'handover.json');
  if (j.format !== 1) refuse('this handover was made by another version of the plugin; update the plugin first');
  if (!/^[0-9a-f-]{36}$/.test(String(j.id)) || !NUMBER.test(String(j.first)) || !NUMBER.test(String(j.number)) || !/^[A-Z]{2,6}$/.test(String(j.prefix)) || !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,40}$/u.test(String(j.type)) || !Number.isInteger(j.version) || j.version < 1 || j.version > 9999 || !Array.isArray(j.files) || !Array.isArray(j.stages) || !j.files.length || j.files.length > MAX_FILES || j.stages.length > 60 || !(j.part === null || (Number.isInteger(j.part) && j.part > 0))) refuse('handover.json is not complete or has values that are not allowed');
  if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(String(j.made))) refuse('handover.json has no valid date');
  const seen = new Set();
  const problems = [];
  let bytes = 0;
  for (const f of j.files) {
    if (!isObj(f) || !pathAllowed(f.path) || seen.has(f.path.toLowerCase())) refuse('the handover names a file that is not allowed: ' + clean(isObj(f) ? f.path : f, 80));
    seen.add(f.path.toLowerCase());
    const parts = ['files', ...f.path.split('/')];
    for (let i = 1; i < parts.length; i++) if (!isDir(path.join(dir, ...parts.slice(0, i)))) refuse('a folder of the handover is missing or is a link: ' + parts.slice(0, i).join('/'));
    const full = path.join(dir, ...parts);
    if (!isFile(full)) refuse('a file of the handover is missing or is a link: ' + f.path);
    bytes += fs.statSync(full).size;
    if (bytes > MAX_BYTES) refuse('the handover is larger than 100 MB');
    if (sha(fs.readFileSync(full)) !== f.sha256) problems.push(f.path + ' was changed after it was sent');
  }
  j.title = clean(j.title, 80).replace(/[\\/:*?"<>]/g, '').replace(/[. ]+$/, '') || 'Received item';
  j.preparedBy = isObj(j.preparedBy) ? { role: clean(j.preparedBy.role, 60), name: clean(j.preparedBy.name, 60) } : { role: '', name: '' };
  for (const k of ['ticket', 'waitingFor', 'back', 'whatWasMade', 'stillOpen', 'lane', 'path']) j[k] = clean(j[k], 600);
  j.requirement = /^[0-9a-f]{64}$/.test(String(j.requirement)) ? j.requirement : '';
  j.stages = j.stages.filter(isObj).map((s) => ({ name: clean(s.name, 90), file: clean(s.file, 90), state: STATE.test(clean(s.state)) ? clean(s.state, 160) : 'not started', approved: /^\d{4}-\d\d-\d\d$/.test(String(s.approved)) ? s.approved : '' }));
  j.history = (Array.isArray(j.history) ? j.history : []).filter(isObj).slice(-100).map((h) => ({ role: clean(h.role, 130), number: clean(h.number, 12), did: clean(h.did, 130), version: Number(h.version) || 0, date: clean(h.date, 10) }));
  j.changed = (Array.isArray(j.changed) ? j.changed : []).slice(0, 200).map((c) => clean(c, 330));
  const pts = {};
  for (const [k, v] of Object.entries(isObj(j.points) ? j.points : {}).slice(0, 1000)) if (/^R\d{1,5}$/.test(k)) pts[k] = clean(v, 300);
  j.points = pts;
  return { dir, j, problems };
}
function knownItem(wi, id) {
  for (const t of fs.readdirSync(path.join(wi, '_items'))) {
    const td = path.join(wi, '_items', t);
    if (!isDir(td)) continue;
    for (const i of fs.readdirSync(td)) {
      const f = mappingFile(path.join(td, i));
      if (!isFile(f)) continue;
      try {
        if (JSON.parse(fs.readFileSync(f, 'utf8')).id === id) return path.join(td, i);
      } catch (e) {
        // an unreadable mapping is not a match
      }
    }
  }
  return null;
}
function takenBefore(wi, j) {
  for (const t of fs.readdirSync(path.join(wi, '_inbox'))) {
    const td = path.join(wi, '_inbox', t);
    if (!isDir(td)) continue;
    for (const i of fs.readdirSync(td)) {
      const f = path.join(td, i, 'handover.json');
      if (!isFile(f)) continue;
      try {
        const o = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (o.id === j.id && o.made === j.made) return path.join(td, i);
      } catch (e) {
        // not the same handover
      }
    }
  }
  return null;
}
const summary = (p) => ({ title: p.j.title, type: p.j.type, first: p.j.first, version: p.j.version, preparedBy: p.j.preparedBy, made: p.j.made.slice(0, 10), waitingFor: p.j.waitingFor, back: p.j.back, whatWasMade: p.j.whatWasMade, stillOpen: p.j.stillOpen, changed: p.j.changed, files: p.j.files.map((f) => f.path), problems: p.problems });

function inspect(arg, wiArg) {
  const p = readPackage(arg);
  const wi = workItems(wiArg);
  const item = knownItem(wi, p.j.id);
  const before = takenBefore(wi, p.j);
  return Object.assign(summary(p), { item: item ? path.basename(item) : null, itemFolder: item, alreadyTaken: before });
}

function take(arg, wiArg, opt) {
  const p = readPackage(arg);
  const wi = workItems(wiArg);
  const before = takenBefore(wi, p.j);
  if (before) refuse('this handover was already taken in: ' + path.basename(before));
  const type = opt.type === undefined ? p.j.type : opt.type;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,40}$/u.test(type)) refuse('the type folder has a name that is not allowed');
  const typeDir = path.join(wi, '_inbox', type);
  if (lstat(typeDir) && !isDir(typeDir)) refuse('_inbox/' + type + ' is not a folder');
  const n = inboxNumber.peek(wi, 1)[0];
  const dest = path.join(typeDir, inboxNumber.fmt(n) + '-' + p.j.title);
  if (lstat(dest)) refuse('the inbox folder already exists: ' + path.basename(dest));
  for (const f of p.j.files) {
    const to = path.join(dest, 'files', ...f.path.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(p.dir, 'files', ...f.path.split('/')), to, fs.constants.COPYFILE_EXCL);
  }
  // the description is written again from the checked values, never copied as it came
  fs.writeFileSync(path.join(dest, 'handover.json'), JSON.stringify(p.j, null, 2) + '\n', { flag: 'wx' });
  fs.writeFileSync(path.join(dest, 'HANDOVER.md'), describe(p.j), { flag: 'wx' });
  fs.writeFileSync(path.join(dest, 'request.md'), '# ' + p.j.title + '\n\nReceived from ' + (p.j.preparedBy.role || 'another person') + ' (' + p.j.first + ', version ' + p.j.version + '). HANDOVER.md describes it. Its documents are in files/ until the item starts; then they are in the item.\n', { flag: 'wx' });
  inboxNumber.commit(wi, n);
  const item = knownItem(wi, p.j.id);
  return Object.assign({ inbox: dest, inboxNumber: inboxNumber.fmt(n), item: item ? path.basename(item) : null, itemFolder: item }, summary(p));
}

function inboxPackage(arg, it) {
  const p = readPackage(arg);
  if (path.basename(path.resolve(p.dir, '..', '..')) !== '_inbox' || path.resolve(p.dir, '..', '..', '..').toLowerCase() !== it.wi.toLowerCase()) refuse('the first folder must be a request in the _inbox of the same project');
  return p;
}
const from = (j) => (j.preparedBy.role || 'another person') + ' in ' + j.number;
const stateHere = (j, s) => (/^approved/i.test(s.state) ? 'approved by ' + clean(from(j), 80).replace(/[()]/g, '') + ' (version ' + j.version + ')' : s.state);
function rowOf(dir, j, s) {
  const f = fileOf(s);
  const full = f && f.endsWith('.md') ? path.join(dir, f) : '';
  const h = /^(approved|done|passed)/i.test(s.state) && full && isFile(full) && !/,/.test(s.file) ? stageHash(fs.readFileSync(full, 'utf8')) : '';
  return '| ' + [s.name, s.file, stateHere(j, s), s.approved, h].join(' | ') + ' |';
}
const knownFiles = (dir, j) => {
  const out = {};
  for (const f of j.files) {
    const full = path.join(dir, f.path);
    if (!STAGE_FILE.test(f.path) || !f.path.endsWith('.md') || !isFile(full)) continue;
    const t = fs.readFileSync(full, 'utf8');
    out[f.path] = { body: bodyHash(t), from: (FROM_LINE.exec(t) || [''])[0].trim() };
  }
  return out;
};

// ---- start: a new item from the inbox
function start(arg, itemArg, opt) {
  const it = itemFolder(itemArg);
  const p = inboxPackage(arg, it);
  const j = p.j;
  if (lstat(it.dir)) refuse('the item folder already exists');
  if (it.prefix !== j.prefix && path.basename(path.dirname(p.dir)) === j.type) refuse('the prefix stays the same for everybody: ' + j.prefix);
  const have = knownItem(it.wi, j.id);
  if (have) refuse('this work is already here as ' + path.basename(have) + ' (use join)');
  fs.mkdirSync(it.dir, { recursive: true });
  for (const f of j.files) {
    if (f.path.startsWith('parent/')) continue; // stays in the inbox: parent.json points to it
    const to = path.join(it.dir, ...f.path.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(path.join(p.dir, 'files', ...f.path.split('/')), to);
  }
  if (j.part) fs.writeFileSync(path.join(it.dir, 'parent.json'), JSON.stringify({ parent: path.join(p.dir, 'files', 'parent'), part: j.part }) + '\n', { flag: 'wx' });
  if (!isFile(path.join(it.dir, 'DECISIONS.md'))) fs.writeFileSync(path.join(it.dir, 'DECISIONS.md'), '# Decisions\n\n| Date | Question | Answer |\n|---|---|---|\n', { flag: 'wx' });
  const reqHash = isFile(path.join(it.dir, 'source', 'request.md')) ? stageHash(fs.readFileSync(path.join(it.dir, 'source', 'request.md'), 'utf8')) : '';
  const inb = path.basename(p.dir);
  const loops = ['Developer failed attempts on one problem', 'Build/test gate rounds', 'Code review rounds', 'Security review rounds', 'QA fix-and-retest rounds'];
  fs.writeFileSync(path.join(it.dir, 'STATUS.md'), '# STATUS - ' + path.basename(it.dir) + '\n\n' +
    '- Project: ' + clean(opt.project, 80) + '\n- Number: ' + it.number + '   Type: ' + it.type + '   Lane: ' + (j.lane || 'CR') + '\n' + (j.path ? '- Path: ' + j.path + '\n' : '') +
    '- From: ' + j.first + ', version ' + j.version + ', ' + from(j) + '\n- Source: ' + (j.ticket || 'handover') + '\n- Source file: ' + inb + '\n- Title: ' + it.title + '\n- Current stage: ' + j.waitingFor + '\n- State: in progress\n- Paused after:\n- Last updated: ' + today() + '\n\n' +
    '## Code folders\n| Folder | Path | Mode | Item branch (git) or baseline (no git) | Base |\n|---|---|---|---|---|\n\n' +
    '## Stages\n| Stage | File | State | Approved by CEO (date) | Hash |\n|---|---|---|---|---|\n| Request | source/request.md | confirmed by the sender | ' + j.made.slice(0, 10) + ' | ' + reqHash + ' |\n' + j.stages.map((s) => rowOf(it.dir, j, s)).join('\n') + '\n\n' +
    '## Loop counters (caps from the profile)\n| Loop | Used | Cap |\n|---|---|---|\n' + loops.map((l) => '| ' + l + ' | 0 | 3 |').join('\n') + '\n| Quick re-checks (small fixes) | 0 | no cap |\n\n' +
    '## Change state (read from git, or from the change report; any change to this section is written only after the CEO approves)\n| Folder | Mode | Branch exists / baseline taken | Changes (git: commits ahead and working tree; no git: added, modified, deleted) | Merged | Pushed | PR |\n|---|---|---|---|---|---|---|\nLast checked:\n\n' +
    '## Approved exceptions (do_not_touch)\n| File | Task | Approved | Status |\n|---|---|---|---|\n\n## Open questions\n\n## Decisions and deviations\n- ' + today() + ' Received from ' + from(j) + ' (' + inb + '); see its HANDOVER.md\n', { flag: 'wx' });
  saveMapping(it.dir, { format: 1, id: j.id, first: j.first, version: j.version, points: j.points, requirement: j.requirement, files: knownFiles(it.dir, j), done: doneStages(j.stages), history: j.history, ticket: j.ticket });
  return { item: path.basename(it.dir), first: j.first, version: j.version, waitingFor: j.waitingFor, stagesDone: doneStages(j.stages), problems: p.problems };
}

// ---- join: more work for an item that is already here
function join(arg, itemArg, opt) {
  const it = itemFolder(itemArg);
  if (!isDir(it.dir)) refuse('the item folder does not exist');
  const p = inboxPackage(arg, it);
  const j = p.j;
  if (!lstat(mappingFile(it.dir))) refuse('this item has no mapping.json, so it did not come from a handover');
  const m = loadMapping(it);
  if (m.id !== j.id) refuse('this handover belongs to another item');
  const status = readStatus(it.dir);
  const replace = String(opt.replace || '').split(',').map((s) => s.trim()).filter(Boolean);
  const plan = { added: [], same: [], differs: [] };
  const cleanPaths = pathCleaner(it); // what was sent from here comes back without the paths of this computer
  for (const f of j.files) {
    if (f.path === 'DECISIONS.md' || f.path.startsWith('parent/')) continue;
    const here = path.join(it.dir, ...f.path.split('/'));
    const there = path.join(p.dir, 'files', ...f.path.split('/'));
    if (!lstat(here)) plan.added.push(f.path);
    else if (!isFile(here)) refuse(f.path + ' in the item is not a plain file');
    else {
      const a = fs.readFileSync(here);
      const b = fs.readFileSync(there);
      const text = /\.(md|txt|html)$/i.test(f.path);
      if (a.equals(b) || (text && bodyHash(cleanPaths(a.toString('utf8'))) === bodyHash(cleanPaths(b.toString('utf8'))))) plan.same.push(f.path);
      else plan.differs.push({ file: f.path, changedHere: !(isObj(m.files[f.path]) && text && m.files[f.path].body === bodyHash(cleanPaths(a.toString('utf8')))) });
    }
  }
  for (const r of replace) if (!plan.differs.some((d) => d.file === r)) refuse('"' + clean(r, 80) + '" is not a file that differs');
  const reqHere = isFile(path.join(it.dir, '01-requirement.md')) ? pointsOf(fs.readFileSync(path.join(it.dir, '01-requirement.md'), 'utf8')) : m.points;
  const out = { item: path.basename(it.dir), first: j.first, version: j.version, versionHere: m.version, waitingFor: j.waitingFor, back: j.back, added: plan.added, same: plan.same, differs: plan.differs, changed: changes(m.points, j.points), onlyHere: Object.keys(reqHere).filter((k) => m.points[k] === undefined && j.points[k] === undefined), problems: p.problems };
  if (!opt.apply) return Object.assign({ applied: false }, out);

  const moved = [];
  const mv = (rel) => {
    const to = path.join(it.dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(path.join(p.dir, 'files', ...rel.split('/')), to);
    moved.push(rel);
  };
  plan.added.forEach(mv);
  // what is here already stays here once: the same document in the inbox is taken away
  for (const rel of plan.same) fs.unlinkSync(path.join(p.dir, 'files', ...rel.split('/')));
  for (const rel of replace) {
    const keep = path.join(it.dir, 'history');
    fs.mkdirSync(keep, { recursive: true });
    let old = path.join(keep, today() + ' ' + rel.replace(/\//g, '_'));
    for (let i = 2; lstat(old); i++) old = path.join(keep, today() + ' (' + i + ') ' + rel.replace(/\//g, '_'));
    fs.renameSync(path.join(it.dir, ...rel.split('/')), old);
    mv(rel);
  }
  // the decisions of the other person are added below the own ones, each row once
  const dec = path.join(p.dir, 'files', 'DECISIONS.md');
  const own = path.join(it.dir, 'DECISIONS.md');
  if (isFile(dec) && isFile(own)) {
    const t = fs.readFileSync(own, 'utf8');
    const have = new Set(t.split(/\r?\n/).map((l) => l.trim()));
    const more = fs.readFileSync(dec, 'utf8').split(/\r?\n/).filter((l) => l.trim().startsWith('|') && !/^\|[\s:|-]+\|?$/.test(l.trim()) && !have.has(l.trim()));
    if (more.length) fs.writeFileSync(own, t.replace(/\s*$/, '\n') + more.join('\n') + '\n');
  }
  // the rows of STATUS.md for the files that moved; the own rows stay
  const lines = status.text.split('\n');
  const eol = /\r$/.test(lines[0]) ? '\r' : '';
  const at = (name) => {
    let on = false;
    return lines.findIndex((l) => {
      if (/^##\s/.test(l)) on = /^##\s+Stages\b/.test(l);
      return on && l.trim().startsWith('|') && fileOf({ file: cells(l)[1] || '' }) === name;
    });
  };
  const setState = (re, state) => {
    for (const r of status.rows) {
      const i = re.test(fileOf(r)) ? at(fileOf(r)) : -1;
      if (i < 0 || /^(skipped|owed|not needed|in the code review)/i.test(r.state)) continue;
      const c = cells(lines[i]);
      c[2] = state;
      c[3] = c[c.length - 1] = '';
      lines[i] = '| ' + c.join(' | ') + ' |' + eol;
    }
  };
  // new work of the developer: an older test report has to be tested again
  if (!j.back && moved.some((f) => /^(04-dev-handoff|04c-dev-handoff-fix-\d+|04a-build-gate)\.md$/.test(f)) && isFile(path.join(it.dir, '06-test-report.md'))) setState(/^06-test-report\.md$/, 'in progress (test again)');
  for (const s of j.stages) {
    const name = fileOf(s);
    // the development row follows the sender also when only a fix file came
    if (!moved.includes(name) && !(!j.back && /^(04-dev-handoff|04a-build-gate)\.md$/.test(name) && plan.same.includes(name))) continue;
    const i = at(name);
    if (i >= 0) lines[i] = rowOf(it.dir, j, s) + eol;
    else {
      let last = -1;
      let on = false;
      lines.forEach((l, k) => {
        if (/^##\s/.test(l)) on = /^##\s+Stages\b/.test(l);
        if (on && l.trim().startsWith('|')) last = k;
      });
      if (last >= 0) lines.splice(last + 1, 0, rowOf(it.dir, j, s) + eol);
    }
  }
  if (j.back) {
    setState(/^(04-dev-handoff|03a-progress-log)\.md$/, 'changes requested');
    setState(/^04a-build-gate\.md$/, 'not started');
  }
  fs.writeFileSync(path.join(it.dir, 'STATUS.md'), lines.join('\n'));
  const seen = new Set(m.history.map((h) => JSON.stringify([h.role, h.number, h.did, h.version, h.date])));
  m.history = m.history.concat(j.history.filter((h) => !seen.has(JSON.stringify([h.role, h.number, h.did, h.version, h.date])))).slice(-100);
  const reqMoved = moved.includes('01-requirement.md') || plan.same.includes('01-requirement.md') || !!j.part;
  if (reqMoved && j.version >= m.version) Object.assign(m, { version: j.version, points: j.points, requirement: j.requirement });
  for (const [k, v] of Object.entries(knownFiles(it.dir, j))) if (moved.includes(k)) m.files[k] = v;
  m.done = j.back ? m.done.filter((s) => s !== 'Development' && s !== 'Build') : [...new Set([...m.done, ...doneStages(j.stages)])];
  saveMapping(it.dir, m);
  return Object.assign({ applied: true, moved, keptHere: plan.differs.map((d) => d.file).filter((f) => !replace.includes(f)) }, out);
}

function main() {
  const [action, a, b, ...tail] = process.argv.slice(2);
  const rest = action === 'make' ? [b, ...tail].filter((x) => x !== undefined) : tail;
  const allowed = { make: ['role', 'name', 'ticket', 'made', 'open', 'back', 'dry!'], inspect: [], take: ['type'], start: ['project'], join: ['replace', 'apply!'] }[action];
  const usage = (m) => {
    process.stderr.write('handover: ' + m + '\nusage: handover.js make <item folder> --role <text> [...] | inspect|take <handover folder> <work-items folder> | start|join <inbox folder> <item folder>  (see the top of the script)\n');
    process.exit(2);
  };
  if (!allowed || !a || (action !== 'make' && !b)) usage('an action and its folders are needed');
  const opt = {};
  for (let i = 0; i < rest.length; i++) {
    const k = String(rest[i]).replace(/^--/, '');
    if (!String(rest[i]).startsWith('--')) usage('unknown option: ' + rest[i]);
    if (allowed.includes(k + '!')) opt[k] = true;
    else if (allowed.includes(k) && rest[i + 1] !== undefined) opt[k] = rest[++i];
    else usage('unknown or empty option: ' + rest[i]);
  }
  const res = action === 'make' ? make(a, opt) : action === 'inspect' ? inspect(a, b) : action === 'take' ? take(a, b, opt) : action === 'start' ? start(a, b, opt) : join(a, b, opt);
  process.stdout.write(JSON.stringify(res) + '\n');
}

try {
  main();
} catch (e) {
  process.stderr.write('handover: ' + (e instanceof Refuse ? e.message : 'unexpected error: ' + (e && e.code ? e.code : e && e.message)) + '\n');
  process.exit(1);
}
