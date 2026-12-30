'use strict';
// Tests for skills/workspace-guide/skills-install.js (check, assemble and install of the draft skills and rules).
// Run:  node tests/setup/skills-install.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'skills-install.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-skills-'));
const env = Object.assign({}, process.env, { ORCHESTRIFLY_REGISTRY: path.join(base, 'no-registry.json') });
delete env.CLAUDE_PROJECT_DIR;
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 600)));
}
const run = (...args) => {
  const r = spawnSync('node', [script, ...args], { encoding: 'utf8', env });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch (e) {
    json = null;
  }
  return { code: r.status, json, err: r.stderr, out: r.stdout };
};
const put = (f, t) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, t);
};
const get = (f) => fs.readFileSync(f, 'utf8');
const listAll = (dir) => {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(p);
    }
  })(dir);
  return out.sort();
};

// a workspace with one project and several registered code folders (every install needs a fresh one)
const ws = path.join(base, 'ws');
const shop = path.join(ws, 'Shop');
const codeNames = ['api', 'api2', 'api3', 'api4', 'api5', 'api6', 'api7'];
const codes = {};
for (const n of codeNames) {
  codes[n] = path.join(shop, n);
  put(path.join(codes[n], 'src', 'Data', 'OrderRepository.cs'), Array.from({ length: 50 }, (_, i) => '// line ' + (i + 1)).join('\n'));
  put(path.join(codes[n], 'src', 'Orders', 'OrderService.cs'), Array.from({ length: 30 }, (_, i) => '// line ' + (i + 1)).join('\n'));
  put(path.join(codes[n], 'src', 'Api', 'OrdersController.cs'), Array.from({ length: 20 }, (_, i) => '// line ' + (i + 1)).join('\n'));
}
const unregistered = path.join(ws, 'Other', 'api');
put(path.join(unregistered, 'src', 'Data', 'OrderRepository.cs'), '// x\n'.repeat(50));
put(path.join(ws, 'Orchestrifly', 'workspace.json'), JSON.stringify({ version: 1, projects: [{ name: 'Shop', folder: shop, codeFolders: codeNames.map((n) => codes[n]) }] }));

const skillText = (name, evidence, extra) => ['---', 'name: ' + name, 'description: When the shop code reads or writes order data.', '---', '# Data access in shop', '## When to use', 'When you add or change a query.', '## How this project does it', 'Repositories wrap the queries (' + evidence.join(', ') + ').', '## Reference examples', '- ' + evidence[0] + ' shows the pattern.', '## Do and do not', '- Use the repository.', '## Not covered / UNVERIFIED', '- Stored procedures.'].concat(extra || []).join('\n') + '\n';
const RULE = (topic, n) => '- RULE-' + topic + '-0' + n + ' MUST DO: use the repository for every query (evidence: src/Data/OrderRepository.cs:5-20; confidence: seen everywhere)';
function drafts(name) {
  const d = path.join(base, 'item-' + name, 'draft');
  put(path.join(d, 'skill-data-access.md'), skillText('shop-data-access', ['src/Data/OrderRepository.cs:5-20', 'src/Orders/OrderService.cs:3']));
  put(path.join(d, 'rules-data-access.md'), RULE('data-access', 1) + '\n' + RULE('data-access', 2).replace('MUST DO', 'MUST NOT').replace('use the repository for every query', 'write SQL in a controller') + '\n');
  put(path.join(d, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-10']).replace('Data access in shop', 'API in shop'));
  return d;
}

// ---- check: good drafts
let d = drafts('good');
let r = run('check', d, codes.api);
check('check: two good drafts pass; the evidence and the rules are counted', r.code === 0 && r.json.ok === true && r.json.topics.length === 2 && r.json.topics.find((t) => t.topic === 'data-access').rules === 2 && r.json.topics.find((t) => t.topic === 'data-access').evidence >= 3, r.out + r.err);

// ---- check: every kind of problem is found
const bad = (title, mutate, expected) => {
  const dd = drafts('bad-' + title.replace(/\W+/g, ''));
  mutate(dd);
  const x = run('check', dd, codes.api);
  const probs = x.json ? [].concat(...x.json.topics.map((t) => t.problems), x.json.problems) : [];
  check('check finds: ' + title, x.code === 0 && x.json.ok === false && probs.some((p) => expected.test(p)), x.out + x.err);
};
bad('a cited file that does not exist', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/Missing.cs:1-5'])), /does not exist in the code folder/);
bad('cited lines beyond the end of the file', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:15-99'])), /cited lines do not exist/);
bad('an evidence path that climbs out of the code folder', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['../api2/src/Api/OrdersController.cs:1-3'])), /not relative|does not exist/);
bad('an absolute path in the text', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-3'], ['See C:\\Users\\someone\\code for more.'])), /absolute path/);
bad('a secret-looking line', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-3'], ['password = hunter2hunter2'])), /secret/);
bad('a skill over 100 lines', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-3'], Array.from({ length: 100 }, (_, i) => 'line ' + i))), /at most 100/);
bad('a missing section', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-3']).replace('## When to use', '## Use')), /"When to use" is missing/);
bad('a name that is not lower case', (dd) => put(path.join(dd, 'skill-api.md'), skillText('Shop API', ['src/Api/OrdersController.cs:1-3'])), /lower case with hyphens/);
bad('a skill without front matter', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-3']).replace(/^---[\s\S]*?---\n/, '')), /front matter/);
bad('a skill that cites no evidence', (dd) => put(path.join(dd, 'skill-api.md'), skillText('shop-api', ['no evidence here'])), /cites no file and line/);
bad('a rule in the wrong form', (dd) => put(path.join(dd, 'rules-data-access.md'), '- always use the repository\n'), /does not have the form/);
bad('more than six rules', (dd) => put(path.join(dd, 'rules-data-access.md'), Array.from({ length: 7 }, (_, i) => RULE('data-access', i + 1)).join('\n') + '\n'), /more than 6 rules/);
bad('a rule that cites a missing file', (dd) => put(path.join(dd, 'rules-data-access.md'), RULE('data-access', 1).replace('src/Data/OrderRepository.cs:5-20', 'src/Nope.cs:1-2') + '\n'), /does not exist in the code folder/);
const big = path.join(base, 'item-big', 'draft');
for (const t of ['a', 'b', 'c', 'd', 'e', 'f']) put(path.join(big, 'skill-' + t + '.md'), skillText('shop-' + t, ['src/Api/OrdersController.cs:1-3'], Array.from({ length: 70 }, () => 'x'.repeat(60))));
r = run('check', big, codes.api);
check('check finds: all skills and rules together over 24,000 bytes', r.code === 0 && r.json.ok === false && r.json.problems.some((p) => /at most 24000/.test(p)), r.out + r.err);
const url = drafts('url');
put(path.join(url, 'skill-api.md'), skillText('shop-api', ['src/Api/OrdersController.cs:1-3'], ['The service listens on http://localhost:8080/api and https://example.com:8443/x.json:3.']));
r = run('check', url, codes.api);
check('check: a web address with a port is not mistaken for evidence', r.code === 0 && r.json.ok === true, r.out + r.err);
r = run('check', path.join(base, 'empty-draft-folder-does-not-exist'), codes.api);
check('check: a missing draft folder is refused', r.code === 1 && /draft folder/.test(r.err), r.err);

// ---- assemble
const codeBefore = JSON.stringify(listAll(codes.api).map((f) => f + ':' + get(f).length));
d = drafts('assemble');
put(path.join(d, 'skill-api.md'), skillText('shop-api', ['src/Api/Missing.cs:1-5']));
const draftBefore = listAll(d).map((f) => path.basename(f));
r = run('assemble', d, codes.api, '--project', 'Shop');
const after = listAll(d).map((f) => path.basename(f));
check('assemble: writes only rules.draft.md and understand-review.md in the draft folder; the code folder is untouched', r.code === 0 && after.filter((f) => !draftBefore.includes(f)).sort().join() === 'rules.draft.md,understand-review.md' && JSON.stringify(listAll(codes.api).map((f) => f + ':' + get(f).length)) === codeBefore, r.out + r.err + after.join());
check('assemble: the rules are renumbered RULE-001 and RULE-002 and only passed topics are used', /- RULE-001 MUST DO:/.test(get(path.join(d, 'rules.draft.md'))) && /- RULE-002 MUST NOT:/.test(get(path.join(d, 'rules.draft.md'))) && !/data-access-0/.test(get(path.join(d, 'rules.draft.md'))), get(path.join(d, 'rules.draft.md')));
const review = get(path.join(d, 'understand-review.md'));
check('assemble: the review file has the table, says FAILED CHECK for the broken topic with its problem, and the sample warning', /\| api \| FAILED CHECK \|/.test(review) && /\| data-access \| passed \|/.test(review) && /does not exist in the code folder/.test(review) && /based on a sample of the files/.test(review) && /## Skill: data-access/.test(review), review);

// ---- install
d = drafts('install');
r = run('install', d, unregistered);
check('install: a code folder that is not registered is refused and nothing is written', r.code === 1 && /not registered/.test(r.err) && !fs.existsSync(path.join(unregistered, '.claude')) && !fs.existsSync(path.join(unregistered, '.Orchestrifly')), r.err);
r = run('install', d, codes.api2, '--topics', 'nothing-like-this');
check('install: an unknown topic is refused and nothing is written', r.code === 1 && /no draft for the topic/.test(r.err) && !fs.existsSync(path.join(codes.api2, '.claude')), r.err);
const failing = drafts('failing');
put(path.join(failing, 'skill-api.md'), skillText('shop-api', ['src/Api/Missing.cs:1-5']));
r = run('install', failing, codes.api2, '--topics', 'data-access,api');
check('install: a topic that did not pass the check is refused and nothing is written', r.code === 1 && /did not pass the check/.test(r.err) && !fs.existsSync(path.join(codes.api2, '.Orchestrifly')), r.err);
r = run('install', d, codes.api2, '--item', 'CR004');
const root2 = codes.api2;
check('install: writes the skills, the rules and the manifest in the registered code folder and nothing else', r.code === 0 && r.json.written.sort().join() === '.Orchestrifly/manifest.json,.Orchestrifly/rules.md,.claude/skills/shop-api/SKILL.md,.claude/skills/shop-data-access/SKILL.md' && listAll(path.join(root2, '.claude')).length === 2 && listAll(path.join(root2, '.Orchestrifly')).length === 2, r.out + r.err);
check('install: the skill files are exact copies of the approved drafts', get(path.join(root2, '.claude', 'skills', 'shop-data-access', 'SKILL.md')) === get(path.join(d, 'skill-data-access.md')) && get(path.join(root2, '.claude', 'skills', 'shop-api', 'SKILL.md')) === get(path.join(d, 'skill-api.md')));
const manifest = JSON.parse(get(path.join(root2, '.Orchestrifly', 'manifest.json')));
check('install: the manifest has the plugin version, the item, the rules path and the skills (no absolute path)', manifest.generatedBy === 'Orchestrifly' && manifest.lastItem === 'CR004' && manifest.rules === '.Orchestrifly/rules.md' && manifest.skills.length === 2 && manifest.pluginVersion && !JSON.stringify(manifest).includes(base), JSON.stringify(manifest));
check('install: rules.md has the renumbered rules', /- RULE-001 MUST DO:/.test(get(path.join(root2, '.Orchestrifly', 'rules.md'))) && /- RULE-002 MUST NOT:/.test(get(path.join(root2, '.Orchestrifly', 'rules.md'))));
const keep = JSON.stringify(listAll(root2).map((f) => f + ':' + get(f).length));
r = run('install', d, codes.api2);
check('install: running it again is refused (an existing file is never overwritten) and nothing changes', r.code === 1 && /already exists/.test(r.err) && JSON.stringify(listAll(root2).map((f) => f + ':' + get(f).length)) === keep, r.err);
r = run('install', d, codes.api3, '--topics', 'api');
check('install: only the approved topics are installed (a subset); no rules file when the approved topic has no rules; the manifest says rules null', r.code === 0 && r.json.skills.join() === 'shop-api' && !fs.existsSync(path.join(codes.api3, '.Orchestrifly', 'rules.md')) && JSON.parse(get(path.join(codes.api3, '.Orchestrifly', 'manifest.json'))).rules === null && !fs.existsSync(path.join(codes.api3, '.claude', 'skills', 'shop-data-access')), r.out + r.err);
put(path.join(codes.api4, '.Orchestrifly', 'manifest.json'), '{}');
r = run('install', d, codes.api4);
check('install: an existing manifest (made earlier) stops the install before any file is written', r.code === 1 && /manifest\.json already exists/.test(r.err) && !fs.existsSync(path.join(codes.api4, '.claude')), r.err);

// ---- links (junctions work on Windows without special rights)
const outside = path.join(base, 'outside');
fs.mkdirSync(outside, { recursive: true });
let linked = true;
try {
  fs.symlinkSync(outside, path.join(codes.api5, '.claude'), 'junction');
} catch (e) {
  linked = false;
}
if (linked) {
  r = run('install', d, codes.api5);
  check('install: a .claude folder that is a link is refused and nothing is written outside', r.code === 1 && /not a plain folder/.test(r.err) && fs.readdirSync(outside).length === 0, r.err);
} else console.log('SKIP link test (this system refused to create a link)');

// ---- the script itself
const src = get(script);
check('source: no network and no program is started', !/child_process|https?:\/\/|\bfetch\(|require\('net'\)|require\('http/.test(src));
check('source: it never deletes, renames or appends; the installed files are created with the "wx" flag (never overwritten)', !/unlinkSync|rmSync|renameSync|appendFile|copyFile/.test(src) && /flag: 'wx'/.test(src));
check('source: the only writes are the two draft files, the install loop and REVIEW.md (created with wx)', (src.match(/writeFileSync\(/g) || []).length === 4 && /fs\.writeFileSync\(target, text, \{ flag: 'wx' \}\)/.test(src), String((src.match(/writeFileSync\(/g) || []).length));
r = run('frobnicate', d, codes.api);
check('an unknown action is refused with the usage line', r.code === 1 && /usage/.test(r.err), r.err);

// ---- install-review: REVIEW.md, the team's review checklist
const rv = drafts('review');
put(path.join(rv, 'review.md'), '# Review checklist (made by Orchestrifly)\n\n- Every API checks the tenant of the caller.\n- Money is decimal, never float.\n');
r = run('install-review', rv, unregistered);
check('install-review: a code folder that is not registered is refused', r.code === 1 && /not registered/.test(r.err) && !fs.existsSync(path.join(unregistered, 'REVIEW.md')), r.err);
r = run('install-review', rv, codes.api3);
check('install-review: writes REVIEW.md at the top of the code folder, an exact copy, and nothing else', r.code === 0 && r.json.written.join() === 'REVIEW.md' && get(path.join(codes.api3, 'REVIEW.md')) === get(path.join(rv, 'review.md')), r.out + r.err);
put(path.join(codes.api2, 'REVIEW.md'), '# Our own checklist\n- written by the team\n');
r = run('install-review', rv, codes.api2);
check('install-review: a REVIEW.md the team already has is kept as it is (refused, not overwritten)', r.code === 1 && /already exists/.test(r.err) && get(path.join(codes.api2, 'REVIEW.md')) === '# Our own checklist\n- written by the team\n', r.err);
const badRv = drafts('review-bad');
put(path.join(badRv, 'review.md'), '# Checklist\n- see C:\\Work\\secret.txt\n- api_key=' + 'AKIA' + 'ABCDEFGHIJKLMNOP\n');
r = run('install-review', badRv, codes.api4);
check('install-review: a draft with an absolute path or a secret-looking value is refused', r.code === 1 && /did not pass the check/.test(r.err) && !fs.existsSync(path.join(codes.api4, 'REVIEW.md')), r.err);
const longRv = drafts('review-long');
put(path.join(longRv, 'review.md'), Array.from({ length: 70 }, (_, i) => '- point ' + i).join('\n'));
r = run('install-review', longRv, codes.api4);
check('install-review: a draft over 60 lines is refused', r.code === 1 && /more than 60 lines/.test(r.err), r.err);
r = run('install-review', drafts('review-none'), codes.api4);
check('install-review: no review.md in the draft folder is refused', r.code === 1 && /no review\.md/.test(r.err), r.err);

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
