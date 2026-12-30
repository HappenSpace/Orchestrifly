#!/usr/bin/env node
'use strict';
// Builds the CLAUDE.md files of Orchestrifly (no AI, no network). It writes ONE file name only, CLAUDE.md, in exactly one
// of three places, and only the marked block of it; every other line of an existing file is kept. Without --write nothing
// is written (the result shows the text).
//   node claude-md.js project <registered project folder> [--write]
//       -> <project folder>/CLAUDE.md : the project, its code folders, their rules and chosen skills
//   node claude-md.js workspace <path to Orchestrifly/workspace.json> [--write]
//       -> <workspace folder>/CLAUDE.md : (older workspaces only) which projects are registered
//   node claude-md.js code <registered code folder> [--project <name>] [--head <file>] [--write]
//       -> <code folder>/CLAUDE.md : the rules import and the chosen skills (--head: approved text for a new file)
// Prints one JSON line: { file, action: created | updated | appended | unchanged, written, notes: [...], text? }.
//
// Safety (CLAUDE.md is read by Claude as instructions in every session, so nothing from a repo may inject text into it):
//   - the output path is never an argument: it is built from a checked place plus the fixed name CLAUDE.md;
//   - "workspace" needs a file named workspace.json inside a folder named Orchestrifly; "project" needs the registered project
//     folder of a workspace (not also a code folder); "code" needs a folder that is registered as a code folder in a
//     workspace; symbolic links are refused everywhere;
//   - only names and paths that pass a strict character check are written (no @, no markup, no backticks, no newlines);
//     skill descriptions are NOT copied (Claude Code already shows them), only skill names that really exist;
//   - the only import line is the fixed @.Orchestrifly/rules.md, and only for a real file inside the code folder;
//   - the head text (written by the work item, approved by the user) is refused if it has imports, markup, secret-looking
//     text, markers or is too long; the result is capped in size.

const fs = require('fs');
const path = require('path');

const START = '<!-- orchestrifly:start (generated, do not edit between these lines) -->';
const END = '<!-- orchestrifly:end -->';
const FILE_NAME = 'CLAUDE.md';
const RULES_LINE = '@.Orchestrifly/rules.md';
const RULES_LIMIT = 8000; // bytes, about 2,000 tokens: above this the rules are pointed to, not imported
const HEAD_LIMIT = 3000; // bytes
const TOTAL_LIMIT = 16000; // bytes
const MAX_SKILLS = 40;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/;
const SKILL_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const PATH_RE = /^[A-Za-z0-9 _.\/:-]{1,200}$/;
const SECRET_RES = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bsk-[A-Za-z0-9_-]{20,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*\S{6,}/i, /AccountKey=|SharedAccessSignature=|Server=.*Password=/i];

const WORKSPACE_HEAD = [
  '# Orchestrifly workspace',
  '',
  'This folder is managed by the Orchestrifly plugin. Software work (a bug, a defect, a change request, a question to',
  'investigate) goes through /orchestrifly:work-item. Folders not listed below are not registered: the team does not',
  'track them and the safety guard blocks edits there. Register one with /orchestrifly:init ("Add a project").',
  'Never put passwords or secret keys in any file.',
  '',
].join('\n');

const projectHead = (name) => ['# ' + name, '', 'This project is managed by the Orchestrifly plugin. Software work (a bug, a defect, a change request, a question to', 'investigate) goes through /orchestrifly:work-item. Never put passwords or secret keys in any file.', ''].join('\n');

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};

const readText = (f) => {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch (e) {
    return null;
  }
};
const readJson = (f) => {
  try {
    return JSON.parse(readText(f));
  } catch (e) {
    return null;
  }
};
const lstat = (f) => {
  try {
    return fs.lstatSync(f);
  } catch (e) {
    return null;
  }
};
// A real file: exists, is a regular file and no part of it is a symbolic link out of the folder.
const isRealFile = (f, root) => {
  const s = lstat(f);
  if (!s || !s.isFile() || s.isSymbolicLink()) return false;
  try {
    return samePathOrInside(fs.realpathSync(f), fs.realpathSync(root));
  } catch (e) {
    return false;
  }
};
const key = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const samePath = (a, b) => key(a) === key(b);
const samePathOrInside = (child, parent) => {
  const c = key(child);
  const p = key(parent);
  return c === p || c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
};
const slash = (p) => p.split(path.sep).join('/');
const rel = (from, to) => {
  const r = path.relative(from, to);
  return !r ? '.' : r.startsWith('..') || path.isAbsolute(r) ? slash(to) : slash(r);
};

// Names and paths that do not pass the check are left out of the file and reported in notes.
function clean(value, re, what, notes) {
  const s = String(value === undefined || value === null ? '' : value);
  if (re.test(s)) return s;
  notes.push(what + ' left out because it has characters that are not allowed in CLAUDE.md');
  return null;
}

// The chosen skills of a code folder: names only, and only skills whose SKILL.md really exists in the folder.
function skillsOf(codeFolder, notes) {
  const manifest = readJson(path.join(codeFolder, '.Orchestrifly', 'manifest.json'));
  let names;
  if (manifest && Array.isArray(manifest.skills)) {
    names = manifest.skills.map((s) => (s && typeof s === 'object' ? s.name : s));
  } else {
    try {
      names = fs.readdirSync(path.join(codeFolder, '.claude', 'skills'));
    } catch (e) {
      names = [];
    }
  }
  const out = [];
  for (const n of names) {
    if (!SKILL_RE.test(String(n))) {
      notes.push('a skill name was left out because it is not a plain lower-case name');
      continue;
    }
    if (!isRealFile(path.join(codeFolder, '.claude', 'skills', n, 'SKILL.md'), codeFolder)) {
      if (manifest) notes.push('skill "' + n + '" is in the manifest but its SKILL.md was not found: left out');
      continue;
    }
    if (!out.includes(n)) out.push(n);
  }
  out.sort();
  if (out.length > MAX_SKILLS) {
    notes.push('only the first ' + MAX_SKILLS + ' skills are listed');
    out.length = MAX_SKILLS;
  }
  return out;
}

function rulesInfo(codeFolder) {
  const f = path.join(codeFolder, '.Orchestrifly', 'rules.md');
  return isRealFile(f, codeFolder) ? { file: f, bytes: fs.statSync(f).size } : null;
}

function checkHead(text) {
  if (Buffer.byteLength(text) > HEAD_LIMIT) refuse('the head text is longer than ' + HEAD_LIMIT + ' bytes');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) refuse('the head text has control characters');
  if (text.includes('orchestrifly:start') || text.includes('orchestrifly:end')) refuse('the head text contains the Orchestrifly markers');
  if (/<\s*[A-Za-z\/!?]|<!--|-->/.test(text)) refuse('the head text contains markup or an HTML comment');
  if (/(^|[^A-Za-z0-9_])@\S/.test(text)) refuse('the head text contains an @ import; only the rules import written by this script is allowed');
  if (SECRET_RES.some((re) => re.test(text))) refuse('the head text looks like it contains a secret');
  return text;
}

function applyBlock(existing, block, head) {
  const wrapped = START + '\n' + block.trim() + '\n' + END;
  if (existing === null) return { text: head.replace(/\s*$/, '\n\n') + wrapped + '\n', action: 'created' };
  const a = existing.indexOf(START);
  const b = existing.indexOf(END);
  if ((a === -1) !== (b === -1) || (a !== -1 && b < a) || existing.indexOf(START, a + 1) !== -1 && a !== -1) refuse('the markers in the existing CLAUDE.md are incomplete, repeated or in the wrong order; nothing was changed');
  let text;
  let action = 'updated';
  if (a === -1) {
    text = existing.replace(/\s*$/, '\n\n') + wrapped + '\n';
    action = 'appended';
  } else {
    text = existing.slice(0, a) + wrapped + existing.slice(b + END.length);
  }
  return { text, action: text === existing ? 'unchanged' : action };
}

function workspaceBlock(workspaceFile) {
  if (path.basename(workspaceFile) !== 'workspace.json' || path.basename(path.dirname(workspaceFile)) !== 'Orchestrifly') refuse('the first argument must be the file Orchestrifly/workspace.json');
  const st = lstat(workspaceFile);
  if (!st || !st.isFile() || st.isSymbolicLink()) refuse('workspace.json is missing, is not a plain file, or is a link');
  const ws = readJson(workspaceFile);
  if (!ws || typeof ws !== 'object') refuse('workspace.json is not valid JSON');
  const wsFolder = path.dirname(path.dirname(workspaceFile));
  const R = (x) => path.resolve(path.dirname(workspaceFile), x); // a short path is relative to the Orchestrifly folder
  const notes = [];
  const out = ['## Registered projects'];
  const projects = Array.isArray(ws.projects) ? ws.projects : [];
  if (!projects.length) out.push('No project is registered yet. Add one with /orchestrifly:init ("Add a project").');
  for (const p of projects) {
    if (!p) continue;
    const name = clean(p.name, NAME_RE, 'a project name', notes);
    if (!name) continue;
    out.push('', '### ' + name);
    const folder = p.folder ? clean(rel(wsFolder, R(p.folder)), PATH_RE, 'the folder of "' + name + '"', notes) : null;
    if (folder) out.push('- Folder: ' + folder);
    const codes = (Array.isArray(p.codeFolders) ? p.codeFolders : []).filter((c) => typeof c === 'string' && c);
    const shown = codes.map((c) => ({ abs: R(c), text: clean(rel(wsFolder, R(c)), PATH_RE, 'a code folder of "' + name + '"', notes) })).filter((c) => c.text);
    if (shown.length) out.push('- Code folders: ' + shown.map((c) => c.text).join(', '));
    let anyRules = false;
    let anySkills = false;
    for (const c of shown) {
      const r = rulesInfo(c.abs);
      const s = skillsOf(c.abs, notes);
      if (r) {
        anyRules = true;
        out.push('- Rules: ' + c.text + '/.Orchestrifly/rules.md (read it when you work in ' + c.text + ')');
      }
      if (s.length) {
        anySkills = true;
        out.push('- Skills in ' + c.text + '/.claude/skills: ' + s.join(', '));
      }
    }
    if (!anyRules) out.push('- Rules: not set up yet');
    if (!anySkills) out.push('- Skills: not set up yet');
  }
  out.push('', 'When you work in a project, read its CLAUDE.md first.');
  return { block: out.join('\n'), dir: wsFolder, head: WORKSPACE_HEAD, notes };
}

// The workspace that holds a folder (found upward from it, or in the registry).
function workspaceContext(folder) {
  let ctx = null;
  try {
    const realErr = process.stderr.write;
    process.stderr.write = () => true;
    try {
      ctx = require(path.join(__dirname, '..', '..', 'hooks', 'lib')).loadContext(folder);
    } finally {
      process.stderr.write = realErr;
    }
  } catch (e) {
    ctx = null;
  }
  if (!ctx) refuse('no Orchestrifly workspace was found for this folder');
  return ctx;
}

// The folder must be registered as a code folder of a workspace.
function registeredCodeFolder(codeFolder) {
  const ctx = workspaceContext(codeFolder);
  const hit =ctx.projects.some((p) => (p.codeFolders || []).some((c) => samePath(c, codeFolder)));
  if (!hit) refuse('this folder is not registered as a code folder of a project; register it first (/orchestrifly:init, "Add a project")');
}

// The project block of a registered project folder: the code folders inside it, their rules and chosen skills.
function projectBlock(projectFolder) {
  const s = lstat(projectFolder);
  if (!s || !s.isDirectory() || s.isSymbolicLink()) refuse('the project folder does not exist, is not a folder, or is a link');
  const ctx = workspaceContext(projectFolder);
  const p = ctx.projects.find((x) => x.folder && samePath(x.folder, projectFolder));
  if (!p) refuse('this folder is not the project folder of a registered project; register it first (/orchestrifly:init, "Add a project")');
  if ((p.codeFolders || []).some((c) => samePath(c, projectFolder))) refuse('this project folder is also its code folder: use the "code" mode, which writes the project name too');
  const notes = [];
  const name = clean(p.name, NAME_RE, 'the project name', notes);
  if (!name) refuse('the project name has characters that are not allowed in CLAUDE.md');
  const out = ['## Project: ' + name];
  const shown = [];
  for (const c of p.codeFolders || []) {
    if (!samePathOrInside(c, projectFolder)) {
      notes.push('a code folder outside the project folder was left out');
      continue;
    }
    const text = clean(rel(projectFolder, c), PATH_RE, 'a code folder of "' + name + '"', notes);
    if (text) shown.push({ abs: c, text });
  }
  if (shown.length) out.push('- Code folders: ' + shown.map((c) => c.text).join(', '));
  let anyRules = false;
  let anySkills = false;
  for (const c of shown) {
    const r = rulesInfo(c.abs);
    const sk = skillsOf(c.abs, notes);
    if (r) {
      anyRules = true;
      out.push('- Rules: ' + c.text + '/.Orchestrifly/rules.md (read it when you work in ' + c.text + ')');
    }
    if (sk.length) {
      anySkills = true;
      out.push('- Skills in ' + c.text + '/.claude/skills: ' + sk.join(', '));
    }
  }
  if (!anyRules) out.push('- Rules: not set up yet');
  if (!anySkills) out.push('- Skills: not set up yet');
  out.push('', 'When you work in this project, read the rules above first.');
  return { block: out.join('\n'), dir: projectFolder, head: projectHead(name), notes };
}

function codeBlock(codeFolder, project, headFile) {
  const s = lstat(codeFolder);
  if (!s || !s.isDirectory() || s.isSymbolicLink()) refuse('the code folder does not exist, is not a folder, or is a link');
  registeredCodeFolder(codeFolder);
  const file = path.join(codeFolder, FILE_NAME);
  const existing = lstat(file) ? readText(file) : null;
  const outside = existing === null ? '' : existing.split(START)[0] + (existing.split(END)[1] || '');
  const notes = [];
  const out = [];
  const r = rulesInfo(codeFolder);
  if (r && !outside.includes('.Orchestrifly/rules.md')) {
    out.push('## Project rules');
    if (r.bytes <= RULES_LIMIT) out.push(RULES_LINE);
    else {
      out.push('The rules are in .Orchestrifly/rules.md. Read that file before you change code here.');
      notes.push('the rules file is ' + r.bytes + ' bytes (over ' + RULES_LIMIT + '): CLAUDE.md points to it instead of importing it; consider shortening it');
    }
    out.push('');
  } else if (!r) notes.push('no .Orchestrifly/rules.md yet: the rules line is left out');
  const skills = skillsOf(codeFolder, notes);
  if (skills.length) {
    out.push('## Project skills (chosen by the project owner)');
    for (const n of skills) out.push('- ' + n);
    out.push('Use the matching skill when the task fits.');
  } else notes.push('no project skills yet: the skills list is left out');
  let head;
  if (headFile) {
    const hs = lstat(headFile);
    if (!hs || !hs.isFile() || hs.isSymbolicLink()) refuse('the head file is missing, is not a plain file, or is a link');
    head = checkHead(readText(headFile) || '');
  }
  if (!head || !head.trim()) {
    const name = project ? clean(project, NAME_RE, 'the project name', notes) : null;
    head = '# ' + (name || clean(path.basename(codeFolder), NAME_RE, 'the folder name', notes) || 'Project') + '\n';
  }
  return { block: out.join('\n').trim() || 'No project rules or skills yet.', dir: codeFolder, head, notes };
}

function main() {
  const args = process.argv.slice(2);
  const mode = args[0];
  const write = args.includes('--write');
  const opt = (name) => {
    const i = args.indexOf(name);
    return i > -1 ? args[i + 1] : undefined;
  };
  const target = args[1] && !args[1].startsWith('--') ? path.resolve(args[1]) : null;
  if (!['workspace', 'project', 'code'].includes(mode) || !target) refuse('usage: claude-md.js workspace <workspace.json> | project <project folder> | code <code folder> [--project <name>] [--head <file>] [--write]');
  const built = mode === 'workspace' ? workspaceBlock(target) : mode === 'project' ? projectBlock(target) : codeBlock(target, opt('--project'), opt('--head'));
  const file = path.join(built.dir, FILE_NAME);
  if (path.basename(file) !== FILE_NAME) refuse('internal error: the output name is not CLAUDE.md');
  const fs0 = lstat(file);
  if (fs0 && (!fs0.isFile() || fs0.isSymbolicLink())) refuse('CLAUDE.md exists but is not a plain file (or is a link); nothing was changed');
  const res = applyBlock(fs0 ? readText(file) : null, built.block, built.head);
  if (Buffer.byteLength(res.text) > TOTAL_LIMIT) refuse('the resulting CLAUDE.md would be longer than ' + TOTAL_LIMIT + ' bytes; nothing was changed');
  if (write && res.action !== 'unchanged') fs.writeFileSync(file, res.text);
  const result = { file, action: res.action, written: write && res.action !== 'unchanged', notes: built.notes };
  if (!write) result.text = res.text;
  process.stdout.write(JSON.stringify(result) + '\n');
}

try {
  main();
} catch (e) {
  process.stderr.write('claude-md: ' + (e instanceof Refuse ? e.message : 'unexpected error, nothing was changed') + '\n');
  process.exit(1);
}
