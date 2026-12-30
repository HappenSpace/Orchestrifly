#!/usr/bin/env node
'use strict';
// Applies an approved update of a project profile (see the workspace-guide skill).
//
//   node profile-update.js apply <newFile> <profileFile>
//
// Run it ONLY after the user has seen and approved the differences. The safety hooks stop agents from
// editing a profile directly; this is the one sanctioned step that replaces it. It
//   - accepts only <profileFile> named project-profile.md and a <newFile> named project-profile.md.new in the same folder,
//   - keeps the old profile in <profile folder>/history/project-profile-<timestamp>.md,
//   - replaces the profile with the new text and removes <newFile>.
// The standard library only.

const fs = require('fs');
const path = require('path');

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function fail(msg) {
  console.error('profile-update.js: ' + msg);
  process.exit(1);
}

function main() {
  const [cmd, newFile, profile] = process.argv.slice(2);
  if (cmd !== 'apply' || !newFile || !profile) fail('usage: node profile-update.js apply <project-profile.md.new> <project-profile.md>');
  const newAbs = path.resolve(newFile);
  const profAbs = path.resolve(profile);
  if (path.basename(profAbs) !== 'project-profile.md') fail('the target must be a file named project-profile.md');
  if (path.basename(newAbs) !== 'project-profile.md.new') fail('the new text must be a file named project-profile.md.new');
  if (path.dirname(newAbs) !== path.dirname(profAbs)) fail('the new file and the profile must be in the same folder');
  let text;
  try {
    text = fs.readFileSync(newAbs, 'utf8');
  } catch (e) {
    fail('cannot read ' + newAbs);
  }
  if (!text.trim()) fail('the new profile is empty; nothing was changed');

  let saved = '(no previous profile)';
  if (fs.existsSync(profAbs)) {
    const histDir = path.join(path.dirname(profAbs), 'history');
    fs.mkdirSync(histDir, { recursive: true });
    let dest = path.join(histDir, 'project-profile-' + stamp() + '.md');
    let n = 1;
    while (fs.existsSync(dest)) dest = path.join(histDir, 'project-profile-' + stamp() + '-' + n++ + '.md');
    fs.copyFileSync(profAbs, dest);
    saved = dest;
  }
  const tmp = path.join(path.dirname(profAbs), '.project-profile.tmp');
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, profAbs);
  fs.rmSync(newAbs, { force: true });
  console.log('profile updated: ' + profAbs);
  console.log('previous version saved as: ' + saved);
}

main();
