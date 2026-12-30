'use strict';
// Tests for skills/workspace-guide/inbox-tidy.js.  Run:  node tests/items/inbox-tidy.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'inbox-tidy.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-tidy-'));
const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' });

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (detail || '')));
}
const put = (inbox, rel, text) => {
  const f = path.join(inbox, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
};
const has = (inbox, rel) => fs.existsSync(path.join(inbox, rel));
const text = (inbox, rel) => fs.readFileSync(path.join(inbox, rel), 'utf8');

// the shape of the real Demo2 inbox, plus an attachment that must go to the longer name
const inbox = path.join(base, 'CR');
put(inbox, 'signup-login-welcome.md', '# Signup\nrequest text');
put(inbox, 'signup-login-welcome-part1.md', '# Part 1');
put(inbox, 'signup-login-welcome-part2.md', '# Part 2');
put(inbox, 'signup-login-welcome-attachments/screen1.png', 'png1');
put(inbox, 'signup.md', '# Signup only');
put(inbox, 'signup-login-welcome-notes.pdf', 'pdf');
put(inbox, 'signup.png', 'png-signup');
put(inbox, '_hidden.md', '# not a request');
put(inbox, 'orphan-part3.md', '# part without a parent');
put(inbox, 'random.png', 'png');

let r = run(inbox);
check('dry run lists the moves and changes nothing', r.status === 0 && /DRY RUN/.test(r.stdout) && /signup-login-welcome\.md\s+->\s+signup-login-welcome[\\/]request\.md/.test(r.stdout) && has(inbox, 'signup-login-welcome.md') && !has(inbox, 'signup-login-welcome/request.md'), r.stdout + r.stderr);

r = run(inbox, '--apply');
check('apply moves the request, the attachments folder and the parts into one folder', r.status === 0 && text(inbox, 'signup-login-welcome/request.md') === '# Signup\nrequest text' && has(inbox, 'signup-login-welcome/attachments/screen1.png') && text(inbox, 'signup-login-welcome/part-1.md') === '# Part 1' && text(inbox, 'signup-login-welcome/part-2.md') === '# Part 2', r.stdout + r.stderr);
check('the old flat files are gone', !has(inbox, 'signup-login-welcome.md') && !has(inbox, 'signup-login-welcome-part1.md') && !has(inbox, 'signup-login-welcome-attachments'), '');
check('a loose attachment goes to the request with the longest matching name', has(inbox, 'signup/attachments/signup.png') && !has(inbox, 'signup-login-welcome/attachments/signup.png'), r.stdout);
check('a loose file that starts with the longer name goes to the longer request, not the shorter one', has(inbox, 'signup-login-welcome/attachments/signup-login-welcome-notes.pdf') && !has(inbox, 'signup/attachments/signup-login-welcome-notes.pdf'), r.stdout);
check('a part without its request, an unmatched file and an underscore entry are left alone', has(inbox, 'orphan-part3.md') && has(inbox, 'random.png') && has(inbox, '_hidden.md') && /left alone: orphan-part3\.md/.test(r.stdout) && /left alone: random\.png/.test(r.stdout), r.stdout);
check('file contents are never changed', text(inbox, 'signup/request.md') === '# Signup only' && text(inbox, 'signup/attachments/signup.png') === 'png-signup', '');

r = run(inbox, '--apply');
check('running it again does nothing more', r.status === 0 && /0 move\(s\) done/.test(r.stdout), r.stdout + r.stderr);

// never overwrite
const inbox2 = path.join(base, 'Bug');
put(inbox2, 'a.md', '# new flat');
put(inbox2, 'a/request.md', '# already a folder');
r = run(inbox2, '--apply');
check('never overwrites: a folder that already has a request is left alone', r.status === 0 && text(inbox2, 'a/request.md') === '# already a folder' && has(inbox2, 'a.md') && /already exists/.test(r.stdout), r.stdout + r.stderr);

// an empty folder named like the request is allowed as the target
const inbox3 = path.join(base, 'Query');
put(inbox3, 'q.md', '# question');
fs.mkdirSync(path.join(inbox3, 'q'), { recursive: true });
r = run(inbox3, '--apply');
check('an empty folder with the same name is used as the target', r.status === 0 && text(inbox3, 'q/request.md') === '# question', r.stdout + r.stderr);

// usage
r = run();
check('no arguments: usage and exit 2', r.status === 2 && /usage/.test(r.stderr), r.stderr);
r = run(inbox, '--bogus');
check('an unknown option: exit 2', r.status === 2, r.stderr);
r = run(path.join(base, 'does-not-exist'));
check('a missing folder: exit 1', r.status === 1, r.stderr);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
