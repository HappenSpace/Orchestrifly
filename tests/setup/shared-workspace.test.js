'use strict';
// Tests for a workspace that holds short paths (relative to the Orchestrifly folder), so it can be checked in and used on
// another computer.  Run:  node tests/setup/shared-workspace.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const hooksDir = path.join(root, 'hooks');
const guide = path.join(root, 'skills', 'workspace-guide');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-shared-'));
const env = Object.assign({}, process.env);
delete env.CLAUDE_PROJECT_DIR;
env.ORCHESTRIFLY_REGISTRY = path.join(base, 'no-registry.json');
env.ORCHESTRIFLY_TEMP_DIR = path.join(base, 'allowed-temp');
fs.mkdirSync(env.ORCHESTRIFLY_TEMP_DIR);

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 400)));
}
const put = (f, t) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, t);
};
const guardWrite = (file, cwd) => spawnSync('node', [path.join(hooksDir, 'guard-write.js')], {
  input: JSON.stringify({ cwd, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: file } }),
  encoding: 'utf8',
  env,
});
const node = (script, args, sealDir) => spawnSync('node', [script, ...args], { encoding: 'utf8', env: Object.assign({}, env, { ORCHESTRIFLY_SEAL_DIR: sealDir }) });

const PROFILE = ['base_branch: main', 'target_branch: main', 'do_not_touch:', '- .gitignore', '',
  'code_folder: src', '  build: dotnet build', '  test: dotnet test', ''].join('\n');

// A project that carries its own Orchestrifly folder, written with short paths only.
function makeProject(dir, shortPaths) {
  const bots = path.join(dir, 'Orchestrifly');
  const profile = path.join(bots, 'projects', 'Shop', 'profile', 'project-profile.md');
  const workItems = path.join(bots, 'projects', 'Shop', 'work-items');
  put(profile, PROFILE);
  put(path.join(workItems, 'TECH_DECISIONS.md'), '# Technology decisions\nkind: web app\n');
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  const p = shortPaths
    ? { name: 'Shop', folder: '..', profile: 'projects/Shop/profile/project-profile.md', workItems: 'projects/Shop/work-items', codeFolders: ['../src'] }
    : { name: 'Shop', folder: dir, profile, workItems, codeFolders: [path.join(dir, 'src')] };
  put(path.join(bots, 'workspace.json'), JSON.stringify({ version: 1, lastProject: 'Shop', guard: 'strict', projects: [p] }, null, 2));
  return { dir, bots, wsFile: path.join(bots, 'workspace.json'), profile };
}

function exercise(label, pr, sealDir) {
  const src = path.join(pr.dir, 'src');
  const outside = path.join(base, 'outside', 'x.js');
  check(label + ': guard allows a write in the code folder', guardWrite(path.join(src, 'a.js'), src).status === 0, guardWrite(path.join(src, 'a.js'), src).stderr);
  check(label + ': guard blocks a write to the project profile', guardWrite(pr.profile, src).status === 2);
  check(label + ': guard blocks a write outside the registered folders', guardWrite(outside, src).status === 2);
  let r = node(path.join(guide, 'seal.js'), ['check', pr.wsFile], sealDir);
  const j = JSON.parse(r.stdout || 'null');
  check(label + ': seal check on a new computer names the 3 files', r.status === 0 && j && j.status === 'unsealed' && j.unsealed.length === 3, r.stdout + r.stderr);
  r = node(path.join(guide, 'seal.js'), ['write', pr.wsFile], sealDir);
  check(label + ': seal write seals the 3 files', r.status === 0 && JSON.parse(r.stdout).sealed.length === 3, r.stdout + r.stderr);
  r = node(path.join(guide, 'seal.js'), ['check', pr.wsFile], sealDir);
  check(label + ': seal check is ok afterwards', r.status === 0 && JSON.parse(r.stdout).status === 'ok', r.stdout);
  r = node(path.join(guide, 'seal.js'), ['commands', pr.wsFile, '--project', 'Shop'], sealDir);
  check(label + ': commands check reads the profile', r.status === 0 && /dotnet build/.test(r.stdout), r.stdout + r.stderr);
  r = node(path.join(guide, 'claude-md.js'), ['workspace', pr.wsFile], sealDir);
  check(label + ': CLAUDE.md block lists the project and its code folder', r.status === 0 && /### Shop/.test(r.stdout) && /Code folders: src(\\n|")/.test(r.stdout), r.stdout + r.stderr);
  return r.stdout;
}

const a = makeProject(path.join(base, 'one', 'Shop'), true);
const outA = exercise('short paths', a, path.join(base, 'seal-a'));

// Another computer: the same folder, copied somewhere else.
const bDir = path.join(base, 'two', 'a-different-place', 'Shop');
fs.mkdirSync(path.dirname(bDir), { recursive: true });
fs.cpSync(a.dir, bDir, { recursive: true });
const b = { dir: bDir, bots: path.join(bDir, 'Orchestrifly'), wsFile: path.join(bDir, 'Orchestrifly', 'workspace.json'), profile: path.join(bDir, 'Orchestrifly', 'projects', 'Shop', 'profile', 'project-profile.md') };
const outB = exercise('copy moved to another place', b, path.join(base, 'seal-b'));
const textOf = (s) => JSON.parse(s).text;
check('the CLAUDE.md text is the same in both places', textOf(outA) === textOf(outB), textOf(outA) + '\n---\n' + textOf(outB));

// Full paths (as written before) still work.
const c = makeProject(path.join(base, 'three', 'Shop'), false);
exercise('full paths (as before)', c, path.join(base, 'seal-c'));

// A short path that points outside the Orchestrifly folder is not sealed as a profile.
const d = makeProject(path.join(base, 'four', 'Shop'), true);
const wsJson = JSON.parse(fs.readFileSync(d.wsFile, 'utf8'));
put(path.join(base, 'four', 'evil', 'project-profile.md'), 'build: rm -rf x\n');
wsJson.projects[0].profile = '../../evil/project-profile.md';
fs.writeFileSync(d.wsFile, JSON.stringify(wsJson, null, 2));
const rd = node(path.join(guide, 'seal.js'), ['check', d.wsFile], path.join(base, 'seal-d'));
const jd = JSON.parse(rd.stdout || 'null');
check('a short path that leaves the Orchestrifly folder is not accepted as a profile', rd.status === 0 && jd && jd.unsealed.length === 2 && !jd.unsealed.some((f) => /evil/.test(f)), rd.stdout + rd.stderr);
const rc = node(path.join(guide, 'seal.js'), ['commands', d.wsFile, '--project', 'Shop'], path.join(base, 'seal-d'));
check('the commands check refuses that profile', rc.status !== 0, rc.stdout + rc.stderr);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
try {
  fs.rmSync(base, { recursive: true, force: true });
} catch (e) {
  // leave the folder if it cannot be removed
}
process.exit(failed ? 1 : 0);
