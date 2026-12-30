'use strict';
// Tests for skills/change-tracking/snapshot.js.  Run:  node tests/items/snapshot.test.js
// Uses a temporary folder (ORCHESTRIFLY_TEST_TMP or the OS temp folder) and removes it at the end.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'change-tracking', 'snapshot.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-snap-'));
const folder = path.join(base, 'code');
const store = path.join(base, 'baseline');
const oldDir = path.join(store, 'files', '0');
const manifest = path.join(store, 'manifest-0.json');
const report = path.join(base, 'changes-0.md');

const put = (rel, text) => {
  const f = path.join(folder, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
};
const read = (rel) => fs.readFileSync(path.join(folder, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(folder, rel));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}

// A small project with things that must be skipped.
put('src/app.js', 'one');
put('src/util.js', 'util');
put('README.md', 'readme');
put('node_modules/pkg/index.js', 'x');
put('bin/Debug/app.dll', 'x');
put('dist/out.js', 'x');
put('logs/app.log', 'x');
put('cache-dir/data.txt', 'x');
put('.gitignore', '# comment\n*.log\ncache-dir/\n');

let r = run('manifest', folder, manifest);
check('manifest runs', r.status === 0, r.stderr);
const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
const names = m.files.map((f) => f.p);
check('manifest records normal files', ['src/app.js', 'src/util.js', 'README.md', '.gitignore'].every((n) => names.includes(n)), names.join(','));
check('manifest skips node_modules, bin, dist', !names.some((n) => /^(node_modules|bin|dist)\//.test(n)), names.join(','));
check('manifest honours .gitignore entries (*.log and a folder)', !names.includes('logs/app.log') && !names.some((n) => n.startsWith('cache-dir/')), names.join(','));
check('manifest has sizes and hashes', m.files.every((f) => typeof f.s === 'number' && /^[0-9a-f]{64}$/.test(f.h)));

// Changes: modify (with a saved old copy), modify (without), add, delete (with copy), delete (without).
fs.mkdirSync(path.join(oldDir, 'src'), { recursive: true });
fs.writeFileSync(path.join(oldDir, 'src', 'app.js'), 'one'); // the old copy the hook would have saved
fs.writeFileSync(path.join(oldDir, 'src', 'gone.js'), 'gone');
put('src/gone.js', 'gone');
r = run('manifest', folder, manifest); // re-take the baseline now that gone.js exists
put('src/app.js', 'two'); // modified, old copy exists
put('src/util.js', 'util2'); // modified, no old copy
put('src/new.js', 'new'); // added
fs.rmSync(path.join(folder, 'src', 'gone.js')); // deleted, old copy exists
fs.rmSync(path.join(folder, 'README.md')); // deleted, no old copy
put('node_modules/pkg/other.js', 'y'); // skipped area changes are ignored

r = run('changes', folder, manifest, oldDir, report);
check('changes runs and prints a summary', r.status === 0 && /added=1 modified=2 deleted=2 noCopy=2/.test(r.stdout), r.stdout + r.stderr);
const rep = fs.readFileSync(report, 'utf8');
check('report lists the added file', /## Added\n- src\/new\.js/.test(rep), rep);
check('report lists modified files with old copy flags', /src\/app\.js \(old copy: yes\)/.test(rep) && /src\/util\.js \(old copy: NO\)/.test(rep), rep);
check('report lists deleted files with old copy flags', /src\/gone\.js \(old copy: yes\)/.test(rep) && /README\.md \(old copy: NO\)/.test(rep), rep);
check('report has a needs-attention section', /## Needs attention\n- (src\/util\.js|README\.md)/.test(rep), rep);
check('changes inside skipped folders are ignored', !/node_modules/.test(rep));

// Revert: dry run changes nothing, apply restores what it can.
r = run('revert', folder, manifest, oldDir);
check('revert dry run changes nothing', r.status === 0 && read('src/app.js') === 'two' && exists('src/new.js') && !exists('src/gone.js') && /nothing changed/.test(r.stdout), r.stdout + r.stderr);
check('revert dry run names what it cannot restore', /CANNOT restore \(no old copy\): src\/util\.js/.test(r.stdout) && /CANNOT restore \(no old copy\): README\.md/.test(r.stdout), r.stdout);
r = run('revert', folder, manifest, oldDir, '--apply');
check('revert --apply restores the modified file', read('src/app.js') === 'one', r.stdout + r.stderr);
check('revert --apply restores the deleted file', exists('src/gone.js') && read('src/gone.js') === 'gone');
check('revert --apply removes the added file', !exists('src/new.js'));
check('revert leaves files without an old copy alone', read('src/util.js') === 'util2' && !exists('README.md'));
check('revert leaves skipped folders alone', exists('node_modules/pkg/other.js'));

// Safety: a manifest naming a path outside the folder is never used to touch it.
const outside = path.join(base, 'outside.txt');
fs.writeFileSync(outside, 'keep');
const evil = JSON.parse(fs.readFileSync(manifest, 'utf8'));
evil.files.push({ p: '../outside.txt', s: 4, h: 'deadbeef' });
const evilFile = path.join(store, 'evil.json');
fs.writeFileSync(evilFile, JSON.stringify(evil));
r = run('revert', folder, evilFile, oldDir, '--apply');
check('a path outside the folder in a manifest is ignored', r.status === 0 && fs.readFileSync(outside, 'utf8') === 'keep', r.stdout + r.stderr);

// clean: delete the saved old copies of a FINISHED item only
const cleanBase = path.join(base, 'item-a', 'baseline');
fs.mkdirSync(path.join(cleanBase, 'files', '0', 'src'), { recursive: true });
fs.writeFileSync(path.join(cleanBase, 'files', '0', 'src', 'a.txt'), 'old a');
fs.writeFileSync(path.join(cleanBase, 'files', '0', 'b.txt'), 'old b');
fs.writeFileSync(path.join(cleanBase, 'manifest-0.json'), '{"files":[]}');
fs.writeFileSync(path.join(cleanBase, '_active.json'), '{}');
r = run('clean', cleanBase, '--apply');
check('clean refuses while the item is in the code window (_active.json)', r.status === 1 && /still in the code window/.test(r.stderr) && fs.existsSync(path.join(cleanBase, 'files')), r.stderr);
fs.rmSync(path.join(cleanBase, '_active.json'));
r = run('clean', cleanBase, '--apply');
check('clean refuses when the item is not finished (no _closed.json)', r.status === 1 && /not finished/.test(r.stderr) && fs.existsSync(path.join(cleanBase, 'files')), r.stderr);
fs.writeFileSync(path.join(cleanBase, '_closed.json'), '{}');
r = run('clean', cleanBase);
check('clean dry run reports the copies and deletes nothing', r.status === 0 && /DRY RUN: 2 saved file copies/.test(r.stdout) && fs.existsSync(path.join(cleanBase, 'files', '0', 'b.txt')), r.stdout + r.stderr);
r = run('clean', cleanBase, '--apply');
check('clean --apply deletes the copies and keeps the manifest and the markers', r.status === 0 && !fs.existsSync(path.join(cleanBase, 'files')) && fs.existsSync(path.join(cleanBase, 'manifest-0.json')) && fs.existsSync(path.join(cleanBase, '_closed.json')), r.stdout + r.stderr);
r = run('clean', cleanBase, '--apply');
check('clean twice is harmless', r.status === 0 && /nothing to clean/.test(r.stdout), r.stdout + r.stderr);
const notBaseline = path.join(base, 'item-b', 'other');
fs.mkdirSync(path.join(notBaseline, 'files'), { recursive: true });
fs.writeFileSync(path.join(notBaseline, '_closed.json'), '{}');
fs.writeFileSync(path.join(notBaseline, 'files', 'keep.txt'), 'keep');
r = run('clean', notBaseline, '--apply');
check('clean refuses a folder that is not named baseline', r.status === 1 && /not named "baseline"/.test(r.stderr) && fs.existsSync(path.join(notBaseline, 'files', 'keep.txt')), r.stderr);
r = run('clean', path.join(base, 'does-not-exist', 'baseline'), '--apply');
check('clean refuses a missing folder', r.status === 1 && /does not exist/.test(r.stderr), r.stderr);
const linkBase = path.join(base, 'item-c', 'baseline');
const outsideDir = path.join(base, 'outside-dir');
fs.mkdirSync(linkBase, { recursive: true });
fs.mkdirSync(outsideDir, { recursive: true });
fs.writeFileSync(path.join(outsideDir, 'precious.txt'), 'precious');
fs.writeFileSync(path.join(linkBase, '_closed.json'), '{}');
let linkMade = true;
try {
  fs.symlinkSync(outsideDir, path.join(linkBase, 'files'), 'junction');
} catch (e) {
  linkMade = false;
  console.log('SKIP link test (could not create a link here)');
}
if (linkMade) {
  r = run('clean', linkBase, '--apply');
  check('clean refuses a "files" folder that is a link and keeps what it points to', r.status === 1 && fs.existsSync(path.join(outsideDir, 'precious.txt')), r.stdout + r.stderr);
}

// Usage errors.
r = run('bogus');
check('unknown command exits with an error and usage', r.status === 1 && /usage/.test(r.stderr));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
try {
  fs.rmSync(base, { recursive: true, force: true });
} catch (e) {
  console.log('(could not remove the temporary folder: ' + base + ')');
}
process.exit(failed === 0 ? 0 : 1);
