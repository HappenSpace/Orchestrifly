'use strict';
// Tests for skills/workspace-guide/me.js (the personal settings).  Run:  node tests/setup/me.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'me.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-me-'));
const home = path.join(base, 'user-folder');
const file = path.join(home, 'me.json');
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 500)));
}
const run = (...args) => {
  const r = spawnSync('node', [script, ...args], { encoding: 'utf8', env: Object.assign({}, process.env, { ORCHESTRIFLY_SEAL_DIR: home }) });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch (e) {
    json = null;
  }
  return { code: r.status, json, err: r.stderr };
};
const workspace = (name) => {
  const f = path.join(base, name, 'Orchestrifly', 'workspace.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, '{ "version": 1, "projects": [] }\n');
  return f;
};
const a = workspace('a');
const b = workspace('b');
const wsText = fs.readFileSync(a, 'utf8');

let r = run('get', a, '--project', 'Shop');
check('get before any setting: role, notice, part and code are missing and nothing is written', r.code === 0 && r.json.role === null && r.json.notice === 'missing' && r.json.part === null && r.json.code === null && !fs.existsSync(home), JSON.stringify(r));
r = run('set', a, '--role', '  Product   Owner ', '--group', 'planning');
check('set: the role is kept as typed (spaces tidied), with its group; the name is not needed', r.code === 0 && r.json.role === 'Product Owner' && r.json.group === 'planning' && r.json.name === null, JSON.stringify(r));
r = run('set', a, '--name', 'Asha', '--notice', 'allowed', '--project', 'Shop', '--part', 'development', '--code', 'not-here');
check('set: name, notice, part and code are added and the role stays', r.code === 0 && r.json.role === 'Product Owner' && r.json.name === 'Asha' && r.json.notice === 'allowed' && r.json.part === 'development' && r.json.code === 'not-here', JSON.stringify(r));
r = run('get', b, '--project', 'Shop');
check('another workspace: the role is known, the notice, the part and the code are asked again', r.json.role === 'Product Owner' && r.json.notice === 'missing' && r.json.part === null && r.json.code === null, JSON.stringify(r));
r = run('get', a, '--project', 'Other');
check('another project of the same workspace has its own part', r.json.notice === 'allowed' && r.json.part === null, JSON.stringify(r));
r = run('set', a, '--project', '__proto__', '--part', 'lead');
check('a project with an unusual name works like any other', r.code === 0 && r.json.part === 'lead' && run('get', a, '--project', 'Shop').json.part === 'development', JSON.stringify(r));
check('the workspace is never written', fs.readFileSync(a, 'utf8') === wsText && fs.readdirSync(path.dirname(a)).join() === 'workspace.json');
check('only me.json is in the user folder (no temporary file left)', fs.readdirSync(home).join() === 'me.json', fs.readdirSync(home).join());

const before = fs.readFileSync(file, 'utf8');
r = run('set', a, '--role', '   ', '--group', 'planning');
check('an empty role is refused', r.code === 1 && /1 to 60/.test(r.err), r.err);
r = run('set', a, '--role', 'Tester');
check('a role without its group is refused', r.code === 2 && /belong together/.test(r.err), r.err);
r = run('set', a, '--role', 'Tester', '--group', 'kitchen');
check('an unknown group is refused', r.code === 2 && /--group/.test(r.err), r.err);
r = run('set', a, '--notice', 'yes');
check('an unknown notice answer is refused', r.code === 2, r.err);
r = run('set', a, '--part', 'lead');
check('a part without a project is refused', r.code === 2 && /need --project/.test(r.err), r.err);
r = run('set', a, '--color', 'red');
check('an unknown option is refused', r.code === 2, r.err);
r = run('get', path.join(base, 'nothing', 'workspace.json'));
check('a missing workspace.json is refused', r.code === 1, r.err);
check('a refused call changes nothing', fs.readFileSync(file, 'utf8') === before);

// an answer to an older wording of the notice does not count
const old = JSON.parse(before);
for (const k of Object.keys(old.workspaces)) if (old.workspaces[k].notice) old.workspaces[k].notice.version = 1;
fs.writeFileSync(file, JSON.stringify(old));
check('an answer to an older notice counts as missing', run('get', a).json.notice === 'missing');
fs.writeFileSync(file, '{ broken');
r = run('set', a, '--name', 'X');
check('a broken me.json is refused and not overwritten', r.code === 1 && fs.readFileSync(file, 'utf8') === '{ broken', r.err);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
