'use strict';
// Tests for skills/workspace-guide/lanes.js (My lanes).  Run:  node tests/items/lanes.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const dirOf = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-lanes-'));
const wi = path.join(base, 'Shop', 'work-items');
const file = path.join(wi, 'my-lanes.json');
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(JSON.stringify(detail) || '').slice(0, 500)));
}
const script = (name, ...args) => {
  const r = spawnSync('node', [path.join(dirOf, name), ...args], { encoding: 'utf8' });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch (e) {
    json = null;
  }
  return { code: r.status, json, out: r.stdout, err: r.stderr };
};
const run = (action, ...args) => script('lanes.js', action, wi, ...args);
const def = (name, prefix, kind, stages) => ['--name', name, '--prefix', prefix, '--kind', kind, '--stages', stages];
for (const d of ['_inbox', '_items/CR']) fs.mkdirSync(path.join(wi, ...d.split('/')), { recursive: true });
fs.mkdirSync(path.join(base, 'Shop', 'profile'), { recursive: true });
fs.writeFileSync(path.join(base, 'Shop', 'profile', 'project-profile.md'), 'types:\n- CR | prefix CR | lane CR\n- User Story | prefix STO | lane CR | source User Story\n');

let r = run('list');
check('no lanes yet, nothing is written', r.code === 0 && r.json.lanes.length === 0 && !fs.existsSync(file), r);
r = run('check', ...def('Support check', 'sup', 'change', 'plan'));
check('check says yes and writes nothing', r.code === 0 && r.json.saved === false && r.json.prefix === 'SUP' && !fs.existsSync(file), r);
r = run('save', ...def('Support check', 'sup', 'change', 'plan'));
check('save: a lane with only the plan; the other stages stay open for somebody else', r.code === 0 && r.json.runsLike === 'CR' && r.json.warnings.length === 0 && r.json.rows.skipped.length === 0 && r.json.rows.notStarted.length === 6, r);
r = run('save', ...def('Hot fix', 'HOT', 'problem', 'build,develop,plan'));
check('save: the stages are put in order; it says what is lost; the tests are owed', r.code === 0 && r.json.stages.join() === 'plan,develop,build' && r.json.runsLike === 'Fix' && r.json.rows.skipped.join() === 'design' && r.json.rows.owed.join() === 'test' && r.json.rows.notStarted.join() === 'review,deploy' && r.json.warnings.length === 3, r);
r = run('save', ...def('Test cases first', 'TCF', 'change', 'plan,test'));
check('save: test cases without development; nothing is marked as skipped', r.code === 0 && r.json.rows.skipped.length === 0 && r.json.rows.owed.length === 0 && /only the test cases/.test(r.json.warnings[0]), r);
r = run('save', ...def('Full with release', 'FUL', 'change', 'plan,design,develop,build,review,test,deploy'));
check('save: all stages, no warnings, nothing left out', r.code === 0 && r.json.warnings.length === 0 && Object.values(r.json.rows).every((x) => !x.length), r);
r = run('get', 'hot');
check('get by the prefix or the name, in any case', r.json.name === 'Hot fix' && run('get', 'support', 'CHECK').json.prefix === 'SUP', r);

const before = fs.readFileSync(file, 'utf8');
for (const [why, args, msg] of [
  ['development without a design', def('A lane', 'ALA', 'change', 'plan,develop'), /needs the design/],
  ['a lane without the plan', def('A lane', 'ALA', 'change', 'design,develop'), /starts with plan/],
  ['a review without development', def('A lane', 'ALA', 'change', 'plan,design,review'), /review needs the development/],
  ['a deploy without development', def('A lane', 'ALA', 'problem', 'plan,deploy'), /deploy needs the development/],
  ['a question with more stages', def('A lane', 'ALA', 'question', 'plan,design'), /ends with its answer/],
  ['a stage that does not exist', def('A lane', 'ALA', 'change', 'plan,paint'), /no stage "paint"/],
  ['an unknown kind', def('A lane', 'ALA', 'party', 'plan'), /kind/],
  ['a prefix of the plugin', def('A lane', 'BUG', 'change', 'plan'), /used already/],
  ['a prefix of the project', def('A lane', 'STO', 'change', 'plan'), /used already/],
  ['a prefix of another lane', def('A lane', 'SUP', 'change', 'plan'), /used already/],
  ['a prefix with digits', def('A lane', 'A1', 'change', 'plan'), /2 to 6 letters/],
  ['a name of the project', def('user story', 'ALA', 'change', 'plan'), /type of this project/],
  ['a word the plugin uses', def('Review', 'ALA', 'change', 'plan'), /uses already/],
  ['a name that looks like an item', def('CR001', 'ALA', 'change', 'plan'), /uses already/],
  ['a name that climbs out', def('../x', 'ALA', 'change', 'plan'), /2 to 40 letters/],
  ['the same name again', def('HOT FIX', 'ALA', 'problem', 'plan'), /saved already/],
]) {
  r = run('save', ...args);
  check('refused: ' + why, r.code === 1 && msg.test(r.err), r);
}
check('a refused lane changes nothing', fs.readFileSync(file, 'utf8') === before);
r = run('save', ...def('hot fix', 'HOT', 'problem', 'plan,develop,build,review'), '--replace');
check('--replace changes the stages and keeps the name as it was', r.code === 0 && run('get', 'HOT').json.stages.length === 4 && run('get', 'HOT').json.name === 'Hot fix' && run('list').json.lanes.length === 4, r);
r = run('save', ...def('hot fix', 'HOX', 'problem', 'plan'), '--replace');
check('the prefix of a saved lane cannot change', r.code === 1 && /prefix of a saved lane stays/.test(r.err), r);
fs.mkdirSync(path.join(wi, '_items', 'Old lane', 'OLD001-x'), { recursive: true });
check('folders and prefixes of earlier items are not used again', run('save', ...def('Old lane', 'NEW', 'change', 'plan')).code === 1 && run('save', ...def('Other lane', 'OLD', 'change', 'plan')).code === 1);

// ---- an item of a lane works with the checks that exist
const item = path.join(wi, '_items', 'Hot fix', 'HOT001-Login fails');
fs.mkdirSync(path.join(item, 'source'), { recursive: true });
fs.writeFileSync(path.join(item, 'source', 'request.md'), '# Login fails\n');
fs.writeFileSync(path.join(item, '01-requirement.md'), '# Problem\n\n- R1 The login works again.\n');
fs.writeFileSync(path.join(item, 'DECISIONS.md'), '| Date | Q | A |\n|---|---|---|\n| d | ok? | yes |\n');
fs.writeFileSync(path.join(item, 'STATUS.md'), '# STATUS\n\n- Number: HOT001   Type: Hot fix   Lane: Fix\n- Path: express\n\n## Stages\n| Stage | File | State | Approved by CEO (date) | Hash |\n|---|---|---|---|---|\n| Problem | 01-requirement.md | in progress | | |\n| Design and plan (TL) | 02-design-and-plan.md | skipped by CEO (not in the lane Hot fix) | | |\n| Development | 04-dev-handoff.md | not started | | |\n| Build/test gate | 04a-build-gate.md | not started | | |\n| Code review | 04b-code-review.md | not started | | |\n| QA execution | 06-test-report.md | owed | | |\n| Release | 07-release-notes.md | not started | | |\n');
script('stage-close.js', 'record', item, 'requirement', '--rows', '1', '--approve');
check('the stage check knows the lane: develop is ready after the plan, build is not', script('stage-ready.js', item, 'develop').code === 0 && script('stage-ready.js', item, 'build').code === 1);
r = script('tests-owed.js', 'add', item);
check('the owed tests list takes its number', r.code === 0 && /HOT001 \(R1\)/.test(r.out), r);
r = script('handover.js', 'make', item, '--role', 'Support');
check('it can be handed over; the prefix stays', r.code === 0 && r.json.first === 'HOT001' && r.json.waitingFor === 'Development', r);

r = run('remove', 'SUP');
check('remove takes only the saved lane away; items stay', r.code === 0 && run('get', 'SUP').code === 1 && fs.existsSync(item), r);
fs.writeFileSync(file, JSON.stringify({ version: 1, lanes: [{ name: 'Bad', prefix: 'BAD', kind: 'change', stages: ['plan', 'develop'] }] }));
check('a lane that was changed by hand into an order that cannot work is refused', run('get', 'BAD').code === 1);
fs.writeFileSync(file, '{ broken');
r = run('save', ...def('A lane', 'ALA', 'change', 'plan'));
check('a broken my-lanes.json is refused and not overwritten', r.code === 1 && fs.readFileSync(file, 'utf8') === '{ broken', r);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
