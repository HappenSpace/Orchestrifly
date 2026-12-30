#!/usr/bin/env node
'use strict';
// A seal for the plugin's own configuration files: a tamper-evident record (no AI, no network). It helps to notice when a
// protected file was changed outside the plugin. It makes a change visible; it cannot stop someone who controls the computer.
//   node seal.js write    <workspace.json>                     record the current state of the protected files (after the plugin wrote them)
//   node seal.js check    <workspace.json>                     compare the files with the record; prints one JSON line
//   node seal.js diff     <workspace.json> --file <path>       the differences between the sealed copy and the current file
//   node seal.js restore  <workspace.json> --file <path>       put the sealed copy back (only after the user chose to)
//   node seal.js accept   <workspace.json>                     record the current state as approved (same as write; used after the user accepted a change)
//   node seal.js commands <workspace.json> --project <name>    the build, test and lint commands of the profile, and whether the user approved them
//   node seal.js approve-commands <workspace.json> --project <name>
// Protected files: workspace.json (the hash ignores lastProject), each project's project-profile.md and work-items/TECH_DECISIONS.md,
// and only files inside the Orchestrifly folder of the workspace. The seal lives in the user's own folder
// (~/.claude/Orchestrifly/seals/<id>/), outside the workspace and the repositories. Tests set ORCHESTRIFLY_SEAL_DIR.
// This script writes only inside that seal folder, and (restore) the one protected file the user chose.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};

const MAX_BYTES = 512 * 1024;
const NAMES = { workspace: 'workspace.json', profile: 'project-profile.md', tech: 'TECH_DECISIONS.md' };
const COMMAND_KEYS = ['build', 'test', 'integration_test', 'lint', 'scan', 'quality_tools', 'a11y_check', 'perf_check'];

const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
const sealRoot = () => process.env.ORCHESTRIFLY_SEAL_DIR || path.join(os.homedir(), '.claude', 'Orchestrifly');
const key = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const inside = (child, parent) => {
  const c = key(child);
  const p = key(parent);
  return c === p || c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
};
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
const readRaw = (f) => (isPlainFile(f) && fs.statSync(f).size <= MAX_BYTES ? fs.readFileSync(f) : null);
const norm = (buf) => buf.toString('utf8').replace(/\r\n/g, '\n');
const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);

function loadWorkspace(wsFile) {
  const file = path.resolve(wsFile);
  if (path.basename(file) !== NAMES.workspace || path.basename(path.dirname(file)) !== 'Orchestrifly') refuse('the first argument must be the file Orchestrifly/workspace.json');
  if (!isPlainFile(file)) refuse('workspace.json is missing, is not a plain file, or is a link');
  let ws = null;
  try {
    ws = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    ws = null;
  }
  return { file, dir: path.dirname(file), ws };
}

// The protected files of a workspace: only files inside its Orchestrifly folder, only the three known names.
function protectedFiles(w) {
  const out = [{ path: w.file, kind: 'workspace' }];
  const projects = w.ws && Array.isArray(w.ws.projects) ? w.ws.projects : [];
  const R = (x) => path.resolve(w.dir, x);
  for (const p of projects) {
    if (!p || typeof p !== 'object') continue;
    if (typeof p.profile === 'string' && path.basename(p.profile) === NAMES.profile && inside(R(p.profile), w.dir) && isPlainFile(R(p.profile))) out.push({ path: R(p.profile), kind: 'profile', project: p.name });
    if (typeof p.workItems === 'string' && inside(R(p.workItems), w.dir)) {
      const t = path.join(R(p.workItems), NAMES.tech);
      if (isPlainFile(t)) out.push({ path: t, kind: 'tech', project: p.name });
    }
  }
  const seen = new Set();
  return out.filter((f) => !seen.has(key(f.path)) && seen.add(key(f.path)));
}

// The hash of a protected file. For workspace.json it ignores lastProject (it changes at every run).
function hashOf(kind, buf) {
  if (kind === 'workspace') {
    try {
      const o = JSON.parse(buf.toString('utf8'));
      delete o.lastProject;
      return { hash: sha(JSON.stringify(stable(o))), readable: true };
    } catch (e) {
      return { hash: sha('unreadable:' + buf.toString('utf8')), readable: false };
    }
  }
  return { hash: sha(norm(buf)), readable: true };
}

const folderFor = (w) => path.join(sealRoot(), 'seals', sha(key(w.file)).slice(0, 16));
const indexFile = (w) => path.join(folderFor(w), 'index.json');
function loadIndex(w) {
  try {
    const idx = JSON.parse(fs.readFileSync(indexFile(w), 'utf8'));
    return idx && typeof idx === 'object' && idx.files ? idx : null;
  } catch (e) {
    return null;
  }
}
function saveIndex(w, idx) {
  fs.mkdirSync(folderFor(w), { recursive: true });
  fs.writeFileSync(indexFile(w), JSON.stringify(idx, null, 2));
}
const copyName = (p) => sha(key(p)).slice(0, 10) + '-' + path.basename(p).replace(/[^A-Za-z0-9._-]/g, '_');
const rel = (w, p) => path.relative(w.dir, p).split(path.sep).join('/');

function doWrite(w) {
  const files = protectedFiles(w);
  const idx = loadIndex(w) || { version: 1, workspace: w.file, files: {}, commands: {} };
  idx.workspace = w.file;
  idx.files = {};
  const notes = [];
  fs.mkdirSync(path.join(folderFor(w), 'files'), { recursive: true });
  for (const f of files) {
    const buf = readRaw(f.path);
    if (!buf) {
      notes.push(rel(w, f.path) + ' was not sealed (missing, too large, or not a plain file)');
      continue;
    }
    const h = hashOf(f.kind, buf);
    if (f.kind === 'workspace' && !h.readable) {
      notes.push('workspace.json is not valid JSON: it was not sealed');
      continue;
    }
    const cn = copyName(f.path);
    fs.writeFileSync(path.join(folderFor(w), 'files', cn), buf);
    idx.files[f.path] = { kind: f.kind, project: f.project || null, hash: h.hash, copy: cn, sealedAt: new Date().toISOString() };
  }
  idx.version = 1;
  saveIndex(w, idx);
  return { sealed: Object.keys(idx.files).map((p) => rel(w, p)), notes };
}

function doCheck(w) {
  const idx = loadIndex(w);
  const files = protectedFiles(w);
  if (!idx) return { status: 'unsealed', changed: [], unsealed: files.map((f) => rel(w, f.path)), note: 'no seal exists on this computer for this workspace yet' };
  const changed = [];
  for (const [p, e] of Object.entries(idx.files)) {
    const buf = readRaw(p);
    if (!buf) {
      changed.push({ file: rel(w, p), reason: 'missing' });
      continue;
    }
    const h = hashOf(e.kind, buf);
    if (!h.readable) changed.push({ file: rel(w, p), reason: 'unreadable' });
    else if (h.hash !== e.hash) changed.push({ file: rel(w, p), reason: 'changed' });
  }
  const sealedKeys = new Set(Object.keys(idx.files).map((p) => key(p)));
  const unsealed = files.filter((f) => !sealedKeys.has(key(f.path))).map((f) => rel(w, f.path));
  return { status: changed.length ? 'changed' : unsealed.length ? 'unsealed' : 'ok', changed, unsealed };
}

function entryFor(w, idx, fileArg) {
  if (!fileArg) refuse('--file is required');
  const p = path.isAbsolute(fileArg) ? path.resolve(fileArg) : path.resolve(w.dir, fileArg);
  const hit = idx && Object.keys(idx.files).find((k) => key(k) === key(p));
  if (!hit) refuse('that file is not in the seal');
  if (!inside(hit, w.dir) || !Object.values(NAMES).includes(path.basename(hit))) refuse('that file may not be restored');
  return { path: hit, entry: idx.files[hit] };
}

// A small line difference (longest common subsequence), capped for display.
function lineDiff(a, b) {
  const A = a.split('\n');
  const B = b.split('\n');
  if (A.length > 1500 || B.length > 1500) return ['(the files are too long to compare here: ' + A.length + ' lines before, ' + B.length + ' lines now)'];
  const n = A.length;
  const m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push('- ' + A[i++]);
    else out.push('+ ' + B[j++]);
  }
  while (i < n) out.push('- ' + A[i++]);
  while (j < m) out.push('+ ' + B[j++]);
  return out.length > 80 ? out.slice(0, 80).concat(['(' + (out.length - 80) + ' more changed lines)']) : out;
}

function doDiff(w, fileArg) {
  const idx = loadIndex(w);
  const { path: p, entry } = entryFor(w, idx, fileArg);
  const sealed = fs.readFileSync(path.join(folderFor(w), 'files', entry.copy));
  const now = readRaw(p);
  return { file: rel(w, p), lines: now ? lineDiff(norm(sealed), norm(now)) : ['(the file is missing now)'] };
}

function doRestore(w, fileArg) {
  const idx = loadIndex(w);
  const { path: p, entry } = entryFor(w, idx, fileArg);
  const st = lstat(p);
  if (st && !st.isFile()) refuse('the target is not a plain file (or is a link); nothing was changed');
  const copy = fs.readFileSync(path.join(folderFor(w), 'files', entry.copy));
  if (hashOf(entry.kind, copy).hash !== entry.hash) refuse('the sealed copy itself was changed; nothing was restored');
  fs.writeFileSync(p, copy);
  return { restored: rel(w, p) };
}

// The commands of a profile: only inside a code_folder block, only the known keys, "NOT CONFIGURED" left out.
function extractCommands(text) {
  const out = [];
  let folder = null;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const cf = /^code_folder:\s*(.+)$/.exec(line);
    if (cf) { folder = cf[1].trim(); continue; }
    if (line && !/^\s/.test(line)) { folder = null; continue; }
    if (!folder) continue;
    const m = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
    if (!m || !COMMAND_KEYS.includes(m[1])) continue;
    const value = m[2].trim();
    if (!value || /^NOT CONFIGURED/i.test(value) || /^<.*>$/.test(value)) continue;
    out.push({ folder, key: m[1], value });
  }
  return out;
}

function doCommands(w, project, approve) {
  const p = (w.ws && Array.isArray(w.ws.projects) ? w.ws.projects : []).find((x) => x && x.name === project);
  if (!p) refuse('that project is not in workspace.json');
  const profileFile = typeof p.profile === 'string' ? path.resolve(w.dir, p.profile) : '';
  if (!profileFile || path.basename(p.profile) !== NAMES.profile || !inside(profileFile, w.dir)) refuse('the profile of that project is not inside the Orchestrifly folder');
  const buf = readRaw(profileFile);
  if (!buf) refuse('the profile is missing, too large, or not a plain file');
  const list = extractCommands(buf.toString('utf8'));
  const hash = sha(JSON.stringify(list));
  const idx = loadIndex(w) || { version: 1, workspace: w.file, files: {}, commands: {} };
  const old = idx.commands[project] || null;
  if (approve) {
    idx.commands[project] = { hash, list, approvedAt: new Date().toISOString() };
    saveIndex(w, idx);
    return { project, commands: list, approved: true, recorded: true };
  }
  const had = new Set((old ? old.list : []).map((c) => c.folder + '|' + c.key + '|' + c.value));
  const now = new Set(list.map((c) => c.folder + '|' + c.key + '|' + c.value));
  return {
    project,
    commands: list,
    approved: !!old && old.hash === hash,
    firstTime: !old,
    added: list.filter((c) => !had.has(c.folder + '|' + c.key + '|' + c.value)),
    removed: old ? old.list.filter((c) => !now.has(c.folder + '|' + c.key + '|' + c.value)) : [],
  };
}

function run(argv) {
  const [action, wsArg] = argv;
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i > -1 ? argv[i + 1] : undefined;
  };
  if (!['write', 'check', 'diff', 'restore', 'accept', 'commands', 'approve-commands'].includes(action) || !wsArg) refuse('usage: seal.js write | check | diff --file <path> | restore --file <path> | accept | commands --project <name> | approve-commands --project <name>  <Orchestrifly/workspace.json>');
  const w = loadWorkspace(wsArg);
  if (action === 'write' || action === 'accept') return doWrite(w);
  if (action === 'check') return doCheck(w);
  if (action === 'diff') return doDiff(w, opt('--file'));
  if (action === 'restore') return doRestore(w, opt('--file'));
  if (!opt('--project')) refuse('--project is required');
  return doCommands(w, opt('--project'), action === 'approve-commands');
}

if (require.main === module) {
  try {
    process.stdout.write(JSON.stringify(run(process.argv.slice(2))) + '\n');
  } catch (e) {
    process.stderr.write('seal: ' + (e instanceof Refuse ? e.message : 'unexpected error, nothing was changed') + '\n');
    process.exit(1);
  }
}

module.exports = { run, doCheck, loadWorkspace, extractCommands };
