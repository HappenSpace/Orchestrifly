#!/usr/bin/env node
'use strict';
// Snapshot helper for code folders without git (see the change-tracking skill).
//
//   node snapshot.js manifest <folder> <outFile>
//       Records every file (relative path, size, SHA-256) into a JSON manifest.
//   node snapshot.js changes <folder> <manifestFile> <oldCopiesDir> <outReport.md>
//       Compares the folder with the manifest and writes a markdown change report.
//   node snapshot.js revert <folder> <manifestFile> <oldCopiesDir> [--apply]
//       Shows (dry run) or applies (--apply) a restore from the saved old copies. Touches only files that
//       the comparison reports, and never anything outside <folder>.
//   node snapshot.js clean <baselineDir> [--apply]
//       Shows (dry run) or deletes (--apply) the saved old copies (<baselineDir>/files) of a FINISHED item. It
//       refuses unless the folder is named "baseline", the marker _closed.json exists and _active.json does not,
//       and <baselineDir>/files is a real folder (not a link). The manifests and the markers stay.
//
// Skipped: node_modules, bin, obj, dist, build, .git, .vs, .idea, __pycache__, .venv, venv, target, .gradle,
// coverage, .next, .nuxt, .cache, .pytest_cache, .mypy_cache, plus simple entries of the folder's .gitignore
// (names, folder names, *.ext and path globs; negations are ignored). Symbolic links are skipped.
// The standard library only.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_IGNORE = new Set([
  'node_modules', 'bin', 'obj', 'dist', 'build', '.git', '.vs', '.idea', '__pycache__', '.venv', 'venv',
  'target', '.gradle', 'coverage', '.next', '.nuxt', '.cache', '.pytest_cache', '.mypy_cache',
]);
const BIG = 100 * 1024 * 1024;

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?';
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

function loadGitignore(folder) {
  const rules = [];
  let text = '';
  try {
    text = fs.readFileSync(path.join(folder, '.gitignore'), 'utf8');
  } catch (e) {
    return rules;
  }
  for (let line of text.split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const dirOnly = line.endsWith('/');
    line = line.replace(/\/+$/, '').replace(/^\//, '');
    if (!line) continue;
    const hasSlash = line.includes('/');
    rules.push({ dirOnly, hasSlash, re: globToRegExp(line) });
  }
  return rules;
}

function ignoredBy(rules, rel, isDir) {
  const segs = rel.split('/');
  for (const r of rules) {
    if (r.dirOnly && !isDir) {
      // a directory-only rule also ignores everything below a matching directory
      for (let i = 1; i < segs.length; i++) {
        if (!r.hasSlash && r.re.test(segs[i - 1])) return true;
        if (r.hasSlash && r.re.test(segs.slice(0, i).join('/'))) return true;
      }
      continue;
    }
    if (r.hasSlash ? r.re.test(rel) : segs.some((s) => r.re.test(s))) return true;
  }
  return false;
}

function hashFile(file, size) {
  if (size > BIG) return 'big:' + size + ':' + fs.statSync(file).mtimeMs;
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function walk(folder) {
  const rules = loadGitignore(folder);
  const files = [];
  (function rec(dir, relDir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const rel = relDir ? relDir + '/' + e.name : e.name;
      if (e.isDirectory()) {
        if (DEFAULT_IGNORE.has(e.name) || ignoredBy(rules, rel, true)) continue;
        rec(path.join(dir, e.name), rel);
      } else if (e.isFile()) {
        if (ignoredBy(rules, rel, false)) continue;
        const full = path.join(dir, e.name);
        const size = fs.statSync(full).size;
        files.push({ p: rel, s: size, h: hashFile(full, size) });
      }
    }
  })(folder, '');
  files.sort((a, b) => (a.p < b.p ? -1 : a.p > b.p ? 1 : 0));
  return files;
}

function inside(folder, rel) {
  const full = path.resolve(folder, rel);
  const root = path.resolve(folder);
  return full === root || full.startsWith(root + path.sep) ? full : null;
}

function compare(folder, manifestFile, oldDir) {
  const m = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const before = new Map((m.files || []).filter((f) => inside(folder, f.p)).map((f) => [f.p, f]));
  const now = new Map(walk(folder).map((f) => [f.p, f]));
  const hasCopy = (p) => {
    const c = inside(oldDir, p);
    return !!c && fs.existsSync(c);
  };
  const added = [];
  const modified = [];
  const deleted = [];
  for (const [p, f] of now) {
    if (!before.has(p)) added.push({ p });
    else if (before.get(p).h !== f.h) modified.push({ p, copy: hasCopy(p) });
  }
  for (const [p] of before) {
    if (!now.has(p)) deleted.push({ p, copy: hasCopy(p) });
  }
  return { manifest: m, added, modified, deleted };
}

function cmdManifest(folder, out) {
  const files = walk(folder);
  const m = { version: 1, created: new Date().toISOString(), folder: path.resolve(folder), files };
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(m, null, 1));
  console.log('manifest: ' + files.length + ' files recorded');
}

function cmdChanges(folder, manifestFile, oldDir, out) {
  const c = compare(folder, manifestFile, oldDir);
  const noCopy = c.modified.filter((f) => !f.copy).concat(c.deleted.filter((f) => !f.copy));
  const lines = [];
  lines.push('# Change report');
  lines.push('');
  lines.push('- Folder: ' + path.resolve(folder));
  lines.push('- Baseline taken: ' + (c.manifest.created || 'unknown'));
  lines.push('- Compared: ' + new Date().toISOString());
  lines.push('- Summary: ' + c.added.length + ' added, ' + c.modified.length + ' modified, ' + c.deleted.length + ' deleted');
  const section = (title, list, withCopy) => {
    lines.push('', '## ' + title);
    if (list.length === 0) lines.push('- (none)');
    for (const f of list) lines.push('- ' + f.p + (withCopy ? ' (old copy: ' + (f.copy ? 'yes' : 'NO') + ')' : ''));
  };
  section('Added', c.added, false);
  section('Modified', c.modified, true);
  section('Deleted', c.deleted, true);
  lines.push('', '## Needs attention');
  if (noCopy.length === 0) lines.push('- (none)');
  for (const f of noCopy) lines.push('- ' + f.p + ': changed or deleted without a saved old copy, so it cannot be reverted or compared');
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log('added=' + c.added.length + ' modified=' + c.modified.length + ' deleted=' + c.deleted.length + ' noCopy=' + noCopy.length);
}

function cmdRevert(folder, manifestFile, oldDir, apply) {
  const c = compare(folder, manifestFile, oldDir);
  const mode = apply ? 'APPLY' : 'DRY RUN';
  let todo = 0;
  let stuck = 0;
  const say = (s) => console.log(s);
  say('revert (' + mode + ') in ' + path.resolve(folder));
  for (const f of c.added) {
    todo++;
    say('remove added file: ' + f.p);
    if (apply) fs.rmSync(inside(folder, f.p), { force: true });
  }
  for (const f of c.modified.concat(c.deleted)) {
    if (!f.copy) {
      stuck++;
      say('CANNOT restore (no old copy): ' + f.p);
      continue;
    }
    todo++;
    say('restore: ' + f.p);
    if (apply) {
      const dest = inside(folder, f.p);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(inside(oldDir, f.p), dest);
    }
  }
  say('revert summary: ' + todo + ' to do, ' + stuck + ' cannot be restored' + (apply ? ' (applied)' : ' (nothing changed)'));
}

function cmdClean(baselineDir, apply) {
  const dir = path.resolve(baselineDir);
  const refuse = (why) => {
    console.error('clean refused: ' + why);
    process.exit(1);
  };
  if (path.basename(dir) !== 'baseline') refuse('the folder is not named "baseline"');
  if (!fs.existsSync(dir)) refuse('the folder does not exist');
  if (fs.existsSync(path.join(dir, '_active.json'))) refuse('the item is still in the code window (_active.json exists)');
  if (!fs.existsSync(path.join(dir, '_closed.json'))) refuse('the item is not finished (no _closed.json)');
  const files = path.join(dir, 'files');
  let st;
  try {
    st = fs.lstatSync(files);
  } catch (e) {
    console.log('nothing to clean: there is no "files" folder');
    return;
  }
  if (st.isSymbolicLink() || !st.isDirectory()) refuse('"files" is not a real folder');
  let count = 0;
  let bytes = 0;
  (function rec(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) rec(p);
      else {
        count++;
        bytes += fs.statSync(p).size;
      }
    }
  })(files);
  console.log((apply ? 'APPLY' : 'DRY RUN') + ': ' + count + ' saved file copies, ' + Math.round(bytes / 1024) + ' KB in ' + files);
  if (apply) {
    fs.rmSync(files, { recursive: true, force: true });
    console.log('deleted. The manifests and the markers stay.');
  } else console.log('nothing deleted; run again with --apply to delete.');
}

function main() {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === 'clean' && a.length >= 1) return cmdClean(a[0], a.includes('--apply'));
    if (cmd === 'manifest' && a.length >= 2) return cmdManifest(a[0], a[1]);
    if (cmd === 'changes' && a.length >= 4) return cmdChanges(a[0], a[1], a[2], a[3]);
    if (cmd === 'revert' && a.length >= 3) return cmdRevert(a[0], a[1], a[2], a.includes('--apply'));
  } catch (e) {
    console.error('snapshot.js error: ' + e.message);
    process.exit(1);
  }
  console.error('usage: snapshot.js manifest <folder> <outFile> | changes <folder> <manifest> <oldCopiesDir> <outReport> | revert <folder> <manifest> <oldCopiesDir> [--apply] | clean <baselineDir> [--apply]');
  process.exit(1);
}

main();
