#!/usr/bin/env node
'use strict';
// The personal settings of the person at this computer: role, name, the part of the work, whether the code is here, and the
// answer to the company-data notice. No AI, no network, the standard library only.
//   node me.js get <workspace.json> [--project <name>]     prints one JSON line
//   node me.js set <workspace.json> [--role <text> --group planning|design|development|support|all] [--name <text>]
//                  [--notice allowed|unsure] [--project <name> [--part everything|development|lead|testing|other] [--code here|not-here]]
// They live in the user's own folder (~/.claude/Orchestrifly/me.json), never in the workspace, so people who share a workspace
// keep their own. The notice, the part and the code answer are kept per workspace. Tests set ORCHESTRIFLY_SEAL_DIR.
// Exit 0: done. Exit 1: refused (the message says why; nothing was changed). Exit 2: wrong usage.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const NOTICE_VERSION = 2;
const GROUPS = ['planning', 'design', 'development', 'support', 'all'];
const PARTS = ['everything', 'development', 'lead', 'testing', 'other'];
const CODE = ['here', 'not-here'];

function stop(code, m) {
  process.stderr.write('me: ' + m + '\n');
  process.exit(code);
}
const refuse = (m) => stop(1, m);
const usage = (m) => stop(2, m + '\nusage: me.js get <workspace.json> [--project <name>] | set <workspace.json> [--role <text> --group <' + GROUPS.join('|') + '>] [--name <text>] [--notice allowed|unsure] [--project <name> --part <' + PARTS.join('|') + '> --code <' + CODE.join('|') + '>]');
const lstat = (f) => {
  try {
    return fs.lstatSync(f);
  } catch (e) {
    return null;
  }
};
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const own = (o, k) => (isObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

const dir = process.env.ORCHESTRIFLY_SEAL_DIR || path.join(os.homedir(), '.claude', 'Orchestrifly');
const file = path.join(dir, 'me.json');

function load() {
  const s = lstat(file);
  if (!s) return { version: 1, workspaces: {} };
  if (!s.isFile() || s.isSymbolicLink()) refuse('me.json is not a plain file; nothing was changed');
  let o = null;
  try {
    o = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    o = null;
  }
  if (!isObj(o)) refuse('me.json cannot be read as JSON; nothing was changed');
  if (!isObj(o.workspaces)) o.workspaces = {};
  return o;
}
function save(o) {
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(o, null, 2) + '\n', { flag: 'wx' });
  fs.renameSync(tmp, file);
}

const args = process.argv.slice(2);
const [action, wsArg] = args;
if (!['get', 'set'].includes(action) || !wsArg || wsArg.startsWith('--')) usage('an action and the workspace.json are needed');
const FLAGS = ['--role', '--group', '--name', '--notice', '--project', '--part', '--code'];
const opt = {};
for (let i = 2; i < args.length; i += 2) {
  if (!FLAGS.includes(args[i]) || args[i + 1] === undefined) usage('unknown or empty option: ' + args[i]);
  opt[args[i].slice(2)] = args[i + 1];
}
const text = (v, what) => {
  const t = String(v).replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60) refuse(what + ' must have 1 to 60 characters');
  return t;
};
const oneOf = (v, list, what) => (list.includes(v) ? v : usage(what + ' must be one of ' + list.join(', ')));

const wsFile = path.resolve(wsArg);
const st = lstat(wsFile);
if (path.basename(wsFile) !== 'workspace.json' || !st || !st.isFile()) refuse('the file Orchestrifly/workspace.json was not found');
const id = crypto.createHash('sha256').update(process.platform === 'win32' ? wsFile.toLowerCase() : wsFile).digest('hex').slice(0, 16);
const me = load();
const ws = isObj(own(me.workspaces, id)) ? me.workspaces[id] : {};
const project = opt.project === undefined ? null : text(opt.project, 'the project name');

if (action === 'set') {
  if ((opt.role === undefined) !== (opt.group === undefined)) usage('--role and --group belong together');
  if ((opt.part !== undefined || opt.code !== undefined) && !project) usage('--part and --code need --project');
  if (opt.role !== undefined) {
    me.role = text(opt.role, 'the role');
    me.group = oneOf(opt.group, GROUPS, '--group');
  }
  if (opt.name !== undefined) me.name = text(opt.name, 'the name');
  if (opt.notice !== undefined) {
    const d = new Date();
    const day = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    ws.notice = { answer: oneOf(opt.notice, ['allowed', 'unsure'], '--notice'), date: day, version: NOTICE_VERSION };
  }
  if (opt.part !== undefined || opt.code !== undefined) {
    // a list, not an object with the project names as keys: a project may have any name
    const list = Array.isArray(ws.projects) ? ws.projects.filter(isObj) : [];
    let p = list.find((x) => x.name === project);
    if (!p) list.push((p = { name: project }));
    if (opt.part !== undefined) p.part = oneOf(opt.part, PARTS, '--part');
    if (opt.code !== undefined) p.code = oneOf(opt.code, CODE, '--code');
    ws.projects = list;
  }
  ws.path = wsFile;
  me.workspaces[id] = ws;
  save(me);
}

const n = isObj(ws.notice) ? ws.notice : {};
const p = (Array.isArray(ws.projects) ? ws.projects : []).find((x) => isObj(x) && x.name === project) || {};
const out = { role: me.role || null, group: me.group || null, name: me.name || null, notice: n.answer && n.version >= NOTICE_VERSION ? n.answer : 'missing' };
if (project) Object.assign(out, { project, part: p.part || null, code: p.code || null });
process.stdout.write(JSON.stringify(out) + '\n');
