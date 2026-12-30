'use strict';
// Tests for skills/workspace-guide/profile-update.js.  Run:  node tests/setup/profile-update.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'profile-update.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-profupd-'));
const dir = path.join(base, 'profile');
fs.mkdirSync(dir, { recursive: true });
const profile = path.join(dir, 'project-profile.md');
const next = path.join(dir, 'project-profile.md.new');
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}

fs.writeFileSync(profile, 'old profile\n');
fs.writeFileSync(next, 'new profile\n');
let r = run('apply', next, profile);
check('apply succeeds', r.status === 0, r.stdout + r.stderr);
check('the profile now has the new text', fs.readFileSync(profile, 'utf8') === 'new profile\n');
check('the .new file is removed', !fs.existsSync(next));
const hist = fs.existsSync(path.join(dir, 'history')) ? fs.readdirSync(path.join(dir, 'history')) : [];
check('the old profile is kept in history', hist.length === 1 && fs.readFileSync(path.join(dir, 'history', hist[0]), 'utf8') === 'old profile\n', hist.join(','));
check('no temp file is left behind', !fs.existsSync(path.join(dir, '.project-profile.tmp')));

fs.writeFileSync(next, 'third\n');
r = run('apply', next, profile);
const hist2 = fs.readdirSync(path.join(dir, 'history'));
check('a second update keeps both older versions', r.status === 0 && hist2.length === 2, hist2.join(','));

// A first profile (none exists yet).
const dir2 = path.join(base, 'profile2');
fs.mkdirSync(dir2);
fs.writeFileSync(path.join(dir2, 'project-profile.md.new'), 'first\n');
r = run('apply', path.join(dir2, 'project-profile.md.new'), path.join(dir2, 'project-profile.md'));
check('applying when no profile exists yet works', r.status === 0 && fs.readFileSync(path.join(dir2, 'project-profile.md'), 'utf8') === 'first\n', r.stdout + r.stderr);

// Refusals.
fs.writeFileSync(next, '   \n');
r = run('apply', next, profile);
check('an empty new profile is refused and nothing changes', r.status === 1 && fs.readFileSync(profile, 'utf8') === 'third\n', r.stdout + r.stderr);
fs.writeFileSync(path.join(dir, 'other.md.new'), 'x');
r = run('apply', path.join(dir, 'other.md.new'), path.join(dir, 'other.md'));
check('a file that is not a profile is refused', r.status === 1 && !fs.existsSync(path.join(dir, 'other.md')), r.stdout + r.stderr);
fs.writeFileSync(path.join(dir2, 'project-profile.md.new'), 'elsewhere\n');
r = run('apply', path.join(dir2, 'project-profile.md.new'), profile);
check('a new file from another folder is refused', r.status === 1 && fs.readFileSync(profile, 'utf8') === 'third\n', r.stdout + r.stderr);
r = run('apply');
check('missing arguments print the usage', r.status === 1 && /usage/.test(r.stderr));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
try {
  fs.rmSync(base, { recursive: true, force: true });
} catch (e) {
  console.log('(could not remove the temporary folder: ' + base + ')');
}
process.exit(failed === 0 ? 0 : 1);
