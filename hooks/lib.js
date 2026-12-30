'use strict';
// Shared helpers for the Orchestrifly safety hooks (one workspace, many projects).
//
// Where things live (nothing is written into the code folders except an item's own changes):
//   <workspace folder>/Orchestrifly/workspace.json                 projects, their folders and profiles
//   <workspace folder>/Orchestrifly/projects/<Project>/profile/project-profile.md
//   <workspace folder>/Orchestrifly/projects/<Project>/work-items/ (items, counters, index)
//
// workspace.json (absolute paths):
//   { "version": 1, "lastProject": "Demo1", "guard": "strict" | "relaxed",
//     "projects": [ { "name": "Demo1", "folder": "...", "profile": "...", "workItems": "...",
//                     "codeFolders": ["...", "..."] } ] }
//
// The hooks find workspace.json (1) by searching upward from the working folder and from
// CLAUDE_PROJECT_DIR, then (2) in the registry ~/.claude/Orchestrifly-registry.json (or the file named by
// ORCHESTRIFLY_REGISTRY) shaped { "workspaces": ["<path to workspace.json>", ...] }, for workspaces elsewhere.
// They do nothing at all when no workspace is found.
//
// Profile contract (per project; the profile is protected from direct writes by agents; Orchestrifly changes it
// only through skills/workspace-guide/profile-update.js after the user approved the shown change):
//   base_branch: <branch>   target_branch: <branch>     (protected branches, any number of lines)
//   do_not_touch:                                       (a key line, then "- <path or glob>" lines,
//                                                        relative to each code folder)
// Approved exceptions for do_not_touch files are read from the item STATUS.md files of the project:
//   ## Approved exceptions ...
//   | File (absolute path) | Task | Approved | Status |   (Status "active" lets that one file through)
// Snapshot mode (code folders without git): an item folder may hold baseline/_active.json
//   { "folders": ["<absolute code folder>", ...] }; before the first Edit or Write of a file inside one of
//   these folders, the hook copies the original to <item>/baseline/files/<folder index>/<relative path>.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Windows can give a folder by its short name (C:\Users\LONGNA~1): the same path by its full names. The part that does
// not exist yet stays as it is.
const longNames = new Map();
function fullNames(p) {
  if (process.platform !== 'win32' || !/~\d/.test(p)) return p;
  if (longNames.has(p)) return longNames.get(p);
  let known = p;
  let rest = '';
  for (;;) {
    try {
      known = fs.realpathSync.native(known);
      break;
    } catch (e) {
      const up = path.dirname(known);
      if (up === known) break;
      rest = path.join(path.basename(known), rest);
      known = up;
    }
  }
  const full = rest ? path.join(known, rest) : known;
  longNames.set(p, full);
  return full;
}

// Normalized form for comparing absolute paths: full names, forward slashes, lower case.
const norm = (p) => fullNames(path.resolve(p)).replace(/\\/g, '/').toLowerCase();
const normSlash = (p) => String(p).replace(/\\/g, '/').toLowerCase();
const isInside = (child, parent) => {
  const c = norm(child);
  const p = norm(parent).replace(/\/+$/, '');
  return c === p || c.startsWith(p + '/');
};

// Reads the hook input (JSON on stdin). Returns null if there is none or it is not valid JSON.
function readInput() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function registryPath() {
  return process.env.ORCHESTRIFLY_REGISTRY || path.join(os.homedir(), '.claude', 'Orchestrifly-registry.json');
}

// The user's home workspace: the registry's "defaultWorkspace" (a path to a readable workspace.json), or null.
function defaultWorkspaceFile() {
  try {
    const reg = JSON.parse(fs.readFileSync(registryPath(), 'utf8'));
    const f = reg && typeof reg.defaultWorkspace === 'string' ? path.resolve(reg.defaultWorkspace) : null;
    if (f && path.basename(f) === 'workspace.json' && fs.statSync(f).isFile()) return f;
  } catch (e) {
    // no registry, or no default
  }
  return null;
}

function tempDir() {
  return process.env.ORCHESTRIFLY_TEMP_DIR || os.tmpdir();
}

// Inside the temp folder (not the temp folder itself)
const isInTemp = (abs) => isInside(abs, tempDir()) && norm(abs) !== norm(tempDir());

// The shell turns "~", "$HOME" and (Git Bash on Windows) "/c/..." into real paths before a command runs.
// The hook sees the raw text, so it must do the same before it decides whether a write is allowed.
function resolveTarget(cwd, target) {
  let t = String(target);
  const home = os.homedir();
  t = t.replace(/^\$\{?(?:HOME|USERPROFILE)\}?(?=$|[\\/])/, home).replace(/^%USERPROFILE%(?=$|[\\/])/i, home);
  t = t.replace(/^\$env:(\w+)(?=$|[\\/])/i, (m, n) => process.env[n] || (/^(temp|tmp)$/i.test(n) ? tempDir() : m));
  if (t === '~' || /^~[\\/]/.test(t)) t = home + t.slice(1);
  if (process.platform === 'win32') {
    if (/^\/tmp(?:\/|$)/.test(t)) t = path.join(tempDir(), t.slice(5));
    const m = /^\/(?:mnt\/|cygdrive\/)?([a-zA-Z])(?:\/(.*))?$/.exec(t);
    if (m) t = m[1].toUpperCase() + ':/' + (m[2] || '');
  }
  return path.resolve(cwd, t);
}

function workspaceAt(dir) {
  const candidates = [path.join(dir, 'Orchestrifly', 'workspace.json')];
  if (path.basename(dir).toLowerCase() === 'orchestrifly') candidates.unshift(path.join(dir, 'workspace.json'));
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function searchUp(start) {
  let dir = path.resolve(start);
  for (;;) {
    const f = workspaceAt(dir);
    if (f) return f;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function parseProfile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = { protectedBranches: new Set(), doNotTouch: [] };
  let inList = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    if (inList) {
      const item = line.match(/^\s*-\s*`?([^\s`]+)`?/);
      if (item) {
        out.doNotTouch.push(item[1]);
        continue;
      }
      if (line.trim() === '') continue;
      inList = false;
    }
    const kv = line.match(/^\s*(?:base_branch|target_branch)\s*:\s*`?([^\s`]+)`?/);
    if (kv) {
      out.protectedBranches.add(kv[1]);
      continue;
    }
    if (/^\s*do_not_touch\s*:\s*$/.test(line)) inList = true;
  }
  return out;
}

// Loads workspace.json and the project profiles. Returns null (and warns) if it cannot be read.
function loadWorkspace(file) {
  let raw;
  try {
    raw = readJson(file);
  } catch (e) {
    process.stderr.write('Orchestrifly guard: cannot read ' + file + ' (' + e.message + '); the safety hooks are NOT active for this workspace.\n');
    return null;
  }
  const base = path.dirname(path.resolve(file)); // a short path is relative to the Orchestrifly folder
  const projects = (raw.projects || []).map((p) => {
    const proj = {
      name: p.name || '',
      folder: p.folder ? path.resolve(base, p.folder) : null,
      profileFile: p.profile ? path.resolve(base, p.profile) : null,
      workItems: p.workItems ? path.resolve(base, p.workItems) : null,
      codeFolders: (p.codeFolders || []).map((f) => path.resolve(base, f)),
      profile: null,
    };
    if (proj.profileFile && fs.existsSync(proj.profileFile)) {
      try {
        proj.profile = parseProfile(proj.profileFile);
      } catch (e) {
        // profile unreadable: no do_not_touch list from it
      }
    }
    return proj;
  });
  return { file, orchestriflyDir: path.dirname(file), guard: raw.guard === 'relaxed' ? 'relaxed' : 'strict', frontDoor: raw.front_door === 'off' ? 'off' : 'ask', projects };
}

function workspaceContains(ws, start) {
  if (isInside(start, ws.orchestriflyDir)) return true;
  return ws.projects.some((p) => [p.folder, ...p.codeFolders].filter(Boolean).some((r) => isInside(start, r)));
}

// The workspace that applies to the start folder, or null (the hooks then do nothing).
function loadContext(startDir) {
  const starts = [];
  if (startDir) starts.push(startDir);
  if (process.env.CLAUDE_PROJECT_DIR) starts.push(process.env.CLAUDE_PROJECT_DIR);
  for (const s of starts) {
    const f = searchUp(s);
    if (f) return loadWorkspace(f);
  }
  let listed = [];
  try {
    const reg = readJson(registryPath());
    listed = Array.isArray(reg.workspaces) ? reg.workspaces : [];
  } catch (e) {
    listed = [];
  }
  for (const f of listed) {
    if (!fs.existsSync(f)) continue;
    const ws = loadWorkspace(f);
    if (ws && starts.some((s) => workspaceContains(ws, s))) return ws;
  }
  return null;
}

// The project that owns a path: its code folders, its project folder, or its area under Orchestrifly/projects.
function projectFor(abs, ctx) {
  let best = null;
  for (const p of ctx.projects) {
    const roots = [p.folder, ...p.codeFolders, p.name ? path.join(ctx.orchestriflyDir, 'projects', p.name) : null].filter(Boolean);
    for (const r of roots) {
      if (isInside(abs, r)) {
        const len = norm(r).length;
        if (!best || len > best.len) best = { p, len };
      }
    }
  }
  return best ? best.p : null;
}

function allProtectedBranches(ctx) {
  const set = new Set(['main', 'master']);
  for (const p of ctx.projects) {
    if (p.profile) p.profile.protectedBranches.forEach((b) => set.add(b));
  }
  return set;
}

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?'; // "**/" also matches zero folders, so "**/x" matches "x" at the folder root
          i += 2;
        } else {
          re += '.*';
          i++;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp('^' + re + '$');
}

// Names of files that usually hold secrets. Returns the message, or null.
function secretFileReason(base) {
  if (/^\.env(\..*)?$/i.test(base) && !/\.(example|sample|template)$/i.test(base)) {
    return '"' + base + '" is an environment file that usually holds secrets.';
  }
  if (/\.(pem|pfx|p12|key|keystore|jks)$/i.test(base) || /^id_(rsa|ecdsa|ed25519)$/i.test(base)) {
    return '"' + base + '" looks like a key or certificate file.';
  }
  if (/^appsettings\.production\.json$/i.test(base) || /^secrets?\.json$/i.test(base)) {
    return '"' + base + '" usually holds production settings or secrets.';
  }
  return null;
}

// The do_not_touch entry of the project that matches the file, or null. Entries are relative to each code folder.
function doNotTouchHit(abs, project) {
  if (!project.profile) return null;
  const bases = [...project.codeFolders, project.folder].filter(Boolean);
  const nAbs = norm(abs);
  let rel = null;
  let bestLen = -1;
  for (const b of bases) {
    if (isInside(abs, b) && norm(b).length > bestLen) {
      bestLen = norm(b).length;
      rel = nAbs === norm(b) ? '' : nAbs.slice(norm(b).replace(/\/+$/, '').length + 1);
    }
  }
  for (const entry of project.profile.doNotTouch) {
    const e = normSlash(entry).replace(/^\.\//, '');
    if (/[*?]/.test(e)) {
      if (rel !== null && globToRegExp(e).test(rel)) return entry;
      continue;
    }
    const trimmed = e.replace(/\/+$/, '');
    if (!trimmed.includes('/') && ('/' + nAbs + '/').includes('/' + trimmed + '/')) return entry;
    for (const b of bases) {
      const target = norm(path.join(b, e)).replace(/\/+$/, '');
      if (nAbs === target || nAbs.startsWith(target + '/')) return entry;
    }
  }
  return null;
}

function listDirs(p) {
  try {
    return fs.readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch (e) {
    return [];
  }
}

// Item folders of a project: <workItems>/_items/<Type>/<item>
function itemFolders(project) {
  const out = [];
  if (!project.workItems) return out;
  const base = path.join(project.workItems, '_items');
  for (const t of listDirs(base)) {
    for (const it of listDirs(path.join(base, t.name))) out.push(path.join(base, t.name, it.name));
  }
  return out;
}

// Files the CEO approved for editing through a plan task: rows with Status "active" in the
// "Approved exceptions" section of the project's item STATUS.md files.
function activeExceptions(project) {
  const out = [];
  for (const dir of itemFolders(project)) {
    let text;
    try {
      text = fs.readFileSync(path.join(dir, 'STATUS.md'), 'utf8');
    } catch (e) {
      continue;
    }
    let inSection = false;
    for (const line of text.split(/\r?\n/)) {
      if (/^##\s+Approved exceptions/i.test(line)) {
        inSection = true;
        continue;
      }
      if (inSection && /^##\s/.test(line)) inSection = false;
      if (!inSection || !/^\s*\|/.test(line)) continue;
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      if (cells.length < 4 || /^-+$/.test(cells[0]) || /^file$/i.test(cells[0])) continue;
      if (cells[3].toLowerCase() !== 'active') continue;
      out.push(cells[0].replace(/^`|`$/g, ''));
    }
  }
  return out;
}

// Claude Code's own folder for this profile: CLAUDE_CONFIG_DIR when a second profile is in use, else ~/.claude.
// Claude writes the plan file (plans) and its memory (projects) here.
function claudeConfigDir() {
  const dir = (process.env.CLAUDE_CONFIG_DIR || '').trim();
  return dir ? resolveTarget(process.cwd(), dir) : path.join(os.homedir(), '.claude');
}

// Writes are allowed only here while the allow-list guard is strict.
function allowedRoots(ctx) {
  const claudeHome = claudeConfigDir();
  const roots = [ctx.orchestriflyDir, tempDir(), path.join(claudeHome, 'plans'), path.join(claudeHome, 'projects'), registryPath()];
  for (const p of ctx.projects) {
    if (p.folder) roots.push(p.folder);
    p.codeFolders.forEach((f) => roots.push(f));
  }
  return roots;
}

// Why a write to this absolute path must be blocked, or null if it is allowed.
function pathBlockReason(abs, ctx) {
  const base = path.basename(abs);
  const secret = secretFileReason(base);
  if (secret) return secret;
  const n = norm(abs);
  if (('/' + n + '/').includes('/.git/')) return '"' + base + '" is inside a .git folder, which agents must not edit.';
  for (const p of ctx.projects) {
    if (p.profileFile && n === norm(p.profileFile)) {
      return 'this is the SDLC profile of project "' + p.name + '"; agents cannot edit it directly. It is changed only by the approved-update step (Orchestrifly shows the change, asks the user, then applies it).';
    }
  }
  const project = projectFor(abs, ctx);
  if (project) {
    const hit = doNotTouchHit(abs, project);
    if (hit) {
      const approved = activeExceptions(project).some((e) => path.isAbsolute(e) && norm(e) === n);
      if (!approved) {
        return '"' + hit + '" is on the do_not_touch list of project "' + project.name + '"; change it only through a plan task approved by the CEO (an approved exception).';
      }
    }
  }
  if (ctx.guard !== 'relaxed' && !allowedRoots(ctx).some((r) => isInside(abs, r))) {
    return (
      'this folder is not a registered Orchestrifly project, so the safety guard does not allow changes here and the team cannot track work here. ' +
      'To work here: register it (run /orchestrifly:init and choose "Add a project"), or open a session in a registered project. ' +
      'Nothing was changed. (Advanced: "guard": "relaxed" in ' + ctx.file + ' allows writes everywhere.)'
    );
  }
  return null;
}

// Why deleting this folder must be blocked (a whole project, code or work folder, or a folder around it), or null.
function wholeFolderReason(abs, ctx) {
  const whole = [ctx.orchestriflyDir];
  for (const p of ctx.projects) whole.push(p.folder, ...p.codeFolders, p.workItems, p.profileFile);
  const hit = whole.filter(Boolean).find((f) => isInside(f, abs));
  return hit ? '"' + path.basename(abs) + '" is or holds a whole folder of the workspace or of a project; only the user deletes that.' : null;
}

// Where a folder stands for Orchestrifly: "project" (inside a registered project), "Orchestrifly" (inside the Orchestrifly folder),
// "unregistered" (inside the workspace folder but in no registered project) or "outside" (anywhere else).
function registrationOf(start, ctx) {
  if (!ctx) return 'outside';
  for (const p of ctx.projects) {
    if ([p.folder, ...p.codeFolders].filter(Boolean).some((r) => isInside(start, r))) return 'project';
  }
  if (isInside(start, ctx.orchestriflyDir)) return 'Orchestrifly';
  if (isInside(start, path.dirname(ctx.orchestriflyDir))) return 'unregistered';
  return 'outside';
}

// Snapshot mode: before the first edit of a file inside a code folder that has an active baseline,
// keep a copy of the original. Never blocks; any problem is ignored (the manifest still catches changes).
function baselineCopy(abs, ctx) {
  try {
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return;
    for (const p of ctx.projects) {
      for (const dir of itemFolders(p)) {
        const marker = path.join(dir, 'baseline', '_active.json');
        if (!fs.existsSync(marker)) continue;
        const folders = (readJson(marker).folders || []).map((f) => path.resolve(f));
        const idx = folders.findIndex((f) => isInside(abs, f));
        if (idx < 0) continue;
        const rel = path.relative(folders[idx], abs);
        const dest = path.join(dir, 'baseline', 'files', String(idx), rel);
        if (!fs.existsSync(dest)) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(abs, dest);
        }
        return;
      }
    }
  } catch (e) {
    process.stderr.write('Orchestrifly guard: could not keep a baseline copy (' + e.message + ')\n');
  }
}

function currentBranch(cwd) {
  try {
    const b = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return b && b !== 'HEAD' ? b : null;
  } catch (e) {
    return null;
  }
}

// Exit code 2 blocks the tool call; the message goes back to the agent.
function block(message) {
  process.stderr.write('Orchestrifly guard: BLOCKED - ' + message + '\n');
  process.exit(2);
}

module.exports = {
  defaultWorkspaceFile,
  searchUp,
  readInput,
  loadContext,
  allProtectedBranches,
  pathBlockReason,
  secretFileReason,
  wholeFolderReason,
  resolveTarget,
  isInTemp,
  registrationOf,
  baselineCopy,
  currentBranch,
  block,
};
