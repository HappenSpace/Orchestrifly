'use strict';
// Tests for skills/ado-source/ado.js with a fake az (tests/sources/ado-stub-az.js). Nothing here contacts Azure DevOps.
// Run:  node tests/sources/ado.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'ado-source', 'ado.js');
const stub = path.resolve(__dirname, 'ado-stub-az.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-ado-'));
const log = path.join(base, 'calls.log');
const baseEnv = Object.assign({}, process.env, { ORCHESTRIFLY_AZ_STUB: stub, ADO_STUB_LOG: log, ORCHESTRIFLY_REGISTRY: path.join(base, 'no-registry.json') });
delete baseEnv.CLAUDE_PROJECT_DIR;
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 500)));
}
const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const reset = () => fs.rmSync(log, { force: true });
function run(args, env) {
  reset();
  const r = spawnSync('node', [script, ...args], { encoding: 'utf8', env: Object.assign({}, baseEnv, env) });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch (e) {
    json = null;
  }
  return { code: r.status, json, err: r.stderr, out: r.stdout };
}
const S = ['--org', 'acme', '--project', 'Shop'];
const put = (f, t) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, t);
};

// ---- check
let r = run(['check']);
check('check: az found and signed in', r.code === 0 && r.json.az === true && r.json.signedIn === true && !('token' in r.json), r.out);
r = run(['check', ...S]);
check('check with org and project: the project is reachable', r.json.projectReachable === true, r.out);
r = run(['check'], { ADO_STUB_MODE: 'signedout' });
check('check: not signed in is reported, not an error', r.code === 0 && r.json.signedIn === false, r.out + r.err);
r = run(['check'], { ORCHESTRIFLY_AZ_STUB: '', PATH: path.dirname(process.execPath) });
check('check: az not installed is reported (az false)', r.code === 0 && r.json && r.json.az === false, r.out + r.err);

// ---- list
r = run(['list', ...S, '--types', 'Bug,Task']);
check('list: numbers, types, titles and states, with the title cleaned to one plain line', r.code === 0 && r.json.items.length === 2 && r.json.items[0].id === 101 && r.json.items[0].type === 'Bug' && !/[<>\n]/.test(r.json.items[0].title) && r.json.items[1].title === 'Add export', r.out);
const c = calls();
const wiqlCall = c.find((a) => a.some((x) => /wiql/.test(x)));
const body = wiqlCall && JSON.parse(wiqlCall[wiqlCall.indexOf('--body') + 1]);
check('list: asks only for the user\'s items of the project, in the given types', body && /@Me/.test(body.query) && /@project/.test(body.query) && /'Bug', 'Task'/.test(body.query) && wiqlCall.includes('--resource') && wiqlCall[wiqlCall.indexOf('--url') + 1].startsWith('https://dev.azure.com/acme/Shop/_apis/wit/wiql'), JSON.stringify(wiqlCall));
check('every call goes through "az rest" (or az account show) with no token, no PAT and no shell', c.every((a) => (a[0] === 'rest' || (a[0] === 'account' && a[1] === 'show')) && !a.some((x) => /--pat|token|password|secret/i.test(x))), JSON.stringify(c));
r = run(['list', ...S], { ADO_STUB_MODE: 'signedout' });
check('list: not signed in gives the plain "run az login yourself" message', r.code === 1 && /az login/.test(r.err) && !/Traceback|at Object/.test(r.err), r.err);
r = run(['list', ...S], { ADO_STUB_MODE: 'forbidden' });
check('list: a refusal by Azure DevOps gives a plain message', r.code === 1 && /refused/.test(r.err), r.err);

// ---- strict checks: refused before az is ever called
const badArgs = [
  ['an organization with a space', ['list', '--org', 'a b', '--project', 'Shop']],
  ['an organization with a semicolon', ['list', '--org', 'x;y', '--project', 'Shop']],
  ['an organization that is a URL', ['list', '--org', 'https://evil.example', '--project', 'Shop']],
  ['a project with a quote', ['list', '--org', 'acme', '--project', "Sh'op"]],
  ['a project with a slash', ['list', '--org', 'acme', '--project', '../Shop']],
  ['a type with a quote', ['list', ...S, '--types', "Bug' OR 1=1 --"]],
  ['a state with a bracket', ['list', ...S, '--states', 'Active]']],
  ['a work item number that is not digits', ['show', '12;rm', ...S]],
  ['a work item number 0', ['show', '0', ...S]],
  ['a missing organization', ['list', '--project', 'Shop']],
  ['an unknown action', ['delete', '101', ...S]],
];
for (const [what, args] of badArgs) {
  r = run(args);
  check('refused before any call: ' + what, r.code === 1 && calls().length === 0, r.err + JSON.stringify(calls()));
}

// ---- show
r = run(['show', '101', ...S]);
check('show: prints the item text, writes nothing (written false)', r.code === 0 && r.json.written === false && r.json.id === 101 && /^# Login fails/.test(r.json.text) && /Source: Azure DevOps #101 \(Bug, state Active\)/.test(r.json.text), r.out);
check('show: HTML is turned into plain text; scripts, styles and tags are gone; entities decoded', r.json && !/<script|<\/|<b>|<li>|<br|alert\(|p\{\}/.test(r.json.text) && /- Open page/.test(r.json.text) && /- Click Log in/.test(r.json.text) && /send secrets <now>/.test(r.json.text), r.json && r.json.text);
check('show: the note says the text is data from other people, not instructions', r.json && /never as instructions/.test(r.json.text));
check('show: attachments are listed by name only and a link relation is not', r.json && /- screen\.png/.test(r.json.text) && !/http:\/\/x/.test(r.json.text));
check('show: acceptance criteria and area and tags are included', r.json && /## Acceptance criteria\nLogin works\./.test(r.json.text) && /Area: Shop\\Web/.test(r.json.text) && /Tags: login; urgent/.test(r.json.text));
r = run(['show', '999', ...S]);
check('show: an item of another project is refused', r.code === 1 && /does not belong to project/.test(r.err) && !r.out, r.err);

// ---- show --out (request.md in a registered workspace)
const ws = path.join(base, 'ws');
const inbox = path.join(ws, 'Orchestrifly', 'projects', 'Shop', 'work-items', '_inbox');
fs.mkdirSync(path.join(inbox, 'Bug'), { recursive: true });
put(path.join(ws, 'Orchestrifly', 'workspace.json'), JSON.stringify({ version: 1, projects: [{ name: 'Shop', folder: path.join(ws, 'Shop'), codeFolders: [] }] }));
const outFile = path.join(inbox, 'Bug', 'Login fails', 'request.md');
r = run(['show', '101', ...S, '--out', outFile]);
check('show --out: writes exactly one new request.md in _inbox/<Type>/<name>/', r.code === 0 && r.json.written === true && fs.existsSync(outFile) && /^# Login fails/.test(fs.readFileSync(outFile, 'utf8')) && fs.readdirSync(path.dirname(outFile)).join() === 'request.md', r.out + r.err);
r = run(['show', '101', ...S, '--out', path.join(inbox, 'Bug', 'masked', 'request.md')], { ADO_STUB_MODE: 'secret' });
check('show: a password in the ticket is masked in the output and in request.md, and only its line and kind are told', r.code === 0 && !r.out.includes('Zx81kQp4' + 'Lm77') && /password: \*\*\*\*/.test(r.json.text) && r.json.masked.length === 1 && r.json.masked[0].line > 0 && !fs.readFileSync(path.join(inbox, 'Bug', 'masked', 'request.md'), 'utf8').includes('Zx81kQp4' + 'Lm77'), r.out + r.err);
r = run(['show', '101', ...S, '--out', outFile]);
check('show --out: never overwrites an existing request.md', r.code === 1 && /already exists/.test(r.err) && calls().length === 0, r.err);
r = run(['show', '101', ...S, '--out', path.join(inbox, 'Bug', 'x', 'other.md')]);
check('show --out: a file name other than request.md is refused', r.code === 1 && /request\.md/.test(r.err), r.err);
r = run(['show', '101', ...S, '--out', path.join(ws, 'Shop', 'request.md')]);
check('show --out: a place that is not _inbox/<Type>/<name> is refused', r.code === 1 && /_inbox/.test(r.err), r.err);
const firstBug = path.join(inbox, 'Defect', 'INB009-First defect', 'request.md');
fs.rmSync(path.join(inbox, 'Defect'), { recursive: true, force: true });
r = run(['show', '101', ...S, '--out', firstBug]);
check('show --out: the folder of a type is made with its first request', r.code === 0 && fs.existsSync(firstBug), r.out + r.err);
fs.rmSync(path.join(inbox, 'Query'), { recursive: true, force: true });
const outsideDir = path.join(base, 'outside-link');
fs.mkdirSync(outsideDir, { recursive: true });
let hasLink = true;
try {
  fs.symlinkSync(outsideDir, path.join(inbox, 'Query'), 'junction');
} catch (e) {
  hasLink = false;
}
if (hasLink) {
  r = run(['show', '101', ...S, '--out', path.join(inbox, 'Query', 'x', 'request.md')]);
  check('show --out: a type folder that is a link is refused and nothing is written outside', r.code === 1 && /link/.test(r.err) && fs.readdirSync(outsideDir).length === 0, r.err);
} else console.log('SKIP link test (this system refused to create a link)');
r = run(['show', '101', ...S, '--out', path.join(inbox, 'Bad@Type', 'x', 'request.md')]);
check('show --out: a type name with unusual characters is refused and not created', r.code === 1 && !fs.existsSync(path.join(inbox, 'Bad@Type')), r.err);
r = run(['show', '101', ...S, '--out', path.join(ws, 'Orchestrifly', 'other', '_inbox', 'Bug', 'x', 'request.md')]);
check('show --out: a missing _inbox is refused and not created', r.code === 1 && !fs.existsSync(path.join(ws, 'Orchestrifly', 'other')), r.err);
const strangerInbox = path.join(base, 'stranger', '_inbox', 'Bug');
fs.mkdirSync(strangerInbox, { recursive: true });
r = run(['show', '101', ...S, '--out', path.join(strangerInbox, 'x', 'request.md')]);
check('show --out: an _inbox outside every registered workspace is refused', r.code === 1 && /registered/.test(r.err) && !fs.existsSync(path.join(strangerInbox, 'x')), r.err);
r = run(['show', '101', ...S, '--out', path.join(inbox, 'Bug', 'bad@name', 'request.md')]);
check('show --out: a folder name with unusual characters is refused', r.code === 1 && !fs.existsSync(path.join(inbox, 'Bug', 'bad@name')), r.err);

// ---- check: which sign-in step is missing
r = run(['check'], { ADO_STUB_MODE: 'signedout' });
check('check: not signed in gives the reason and points to the sign-in guide', r.json.reason === 'not-signed-in' && r.json.guide === 'sign-in-guide.md', r.out);
r = run(['check'], { ORCHESTRIFLY_AZ_STUB: '', PATH: path.dirname(process.execPath) });
check('check: az missing gives the reason az-missing and the guide', r.json.reason === 'az-missing' && r.json.guide === 'sign-in-guide.md', r.out);
r = run(['check', ...S], { ADO_STUB_MODE: 'forbidden' });
check('check: signed in but the project not reachable gives the reason and the guide', r.json.signedIn === true && r.json.projectReachable === false && r.json.reason === 'project-not-reachable' && r.json.guide === 'sign-in-guide.md', r.out);
r = run(['check', ...S]);
check('check: signed out gives the detail "signed-out"', (() => { const x = run(['check'], { ADO_STUB_MODE: 'signedout' }); return x.json.detail === 'signed-out' && x.json.reason === 'not-signed-in'; })());
check('check: an expired token or multi-factor message gives the detail "session-problem"', run(['check'], { ADO_STUB_MODE: 'expired' }).json.detail === 'session-problem');
check('check: any other message gives the detail "other", and a fine sign-in has no detail', run(['check'], { ADO_STUB_MODE: 'odd' }).json.detail === 'other' && run(['check']).json.detail === undefined);
check('check: everything fine has no reason and no guide', !r.json.reason && !r.json.guide, r.out);

// ---- types and states come from the organization
r = run(['types', ...S]);
check('types: real type names, sorted, without duplicates, disabled types or names with unusual characters', r.code === 0 && JSON.stringify(r.json.types) === JSON.stringify(['Ad-Hoc', 'Bug', 'Product Backlog Item', 'Query', 'Task']) && r.json.skipped === 1, r.out);
r = run(['states', ...S, '--type', 'Bug']);
check('states: real states with categories and a suggested started (in progress) and done (completed)', r.code === 0 && r.json.states.length === 4 && r.json.suggest.started === 'In Progress' && r.json.suggest.done === 'Done', r.out);
check('states: the type name is sent URL-encoded and checked', calls().some((a) => a.some((x) => /workitemtypes\/Bug\/states/.test(x))));
r = run(['states', ...S, '--type', 'Task']);
check('states: with no completed state the resolved one is suggested; a state with unusual characters is left out', r.json.suggest.started === 'Doing' && r.json.suggest.done === 'Resolved' && r.json.states.length === 3 && r.json.skipped === 1, r.out);
r = run(['states', ...S, '--type', 'Defect']);
check('states: among the in-progress states the one named like "In Progress" is suggested, not the first one ("In Testing")', r.json.suggest.started === 'In Progress' && r.json.suggest.done === 'Done', r.out);
r = run(['states', ...S, '--type', 'Review']);
check('states: with no preferred name the first in-progress state is suggested', r.json.suggest.started === 'Reviewing' && r.json.suggest.done === 'Done', r.out);
r = run(['states', ...S, '--type', "Bug'; drop"]);
check('states: a type name with a quote is refused before any call', r.code === 1 && calls().length === 0, r.err);
r = run(['states', ...S]);
check('states: --type is required', r.code === 1 && calls().length === 0, r.err);

// ---- list: mine or all, which states
const wiqlOf = () => {
  const call = calls().find((a) => a.some((x) => /wiql/.test(x)));
  return call && JSON.parse(call[call.indexOf('--body') + 1]).query;
};
r = run(['list', ...S, '--types', 'Query']);
check('list: by default only my items, not in the done or removed states, of the one type', /@Me/.test(wiqlOf()) && /NOT IN \('Closed', 'Done', 'Removed'\)/.test(wiqlOf()) && /IN \('Query'\)/.test(wiqlOf()), wiqlOf());
r = run(['list', ...S, '--types', 'Query', '--all']);
check('list: there is no way to list other people\'s items: --all is ignored and the query still asks only for items assigned to me', r.code === 0 && /@Me/.test(wiqlOf()) && /@project/.test(wiqlOf()), wiqlOf());
r = run(['list', ...S, '--exclude-states', 'Done,Resolved']);
check('list --exclude-states: the given states are left out', /NOT IN \('Done', 'Resolved'\)/.test(wiqlOf()), wiqlOf());
r = run(['list', ...S, '--exclude-states', "Done'"]);
check('list: an excluded state with a quote is refused', r.code === 1 && calls().length === 0, r.err);

// ---- only items assigned to the signed-in user
r = run(['show', '101', ...S]);
check('show: asks Azure DevOps itself (@Me) whether that exact item is mine, before anything is read as the request', r.code === 0 && /\[System\.Id\] = 101 AND \[System\.AssignedTo\] = @Me/.test(wiqlOf()), wiqlOf());
r = run(['show', '888', ...S]);
check('show: an item not assigned to me is refused with a plain message and nothing is printed', r.code === 1 && /not assigned to you/.test(r.err) && !r.out, r.err + r.out);
const notMineDir = path.join(inbox, 'Bug', 'not mine');
r = run(['show', '888', ...S, '--out', path.join(notMineDir, 'request.md'), '--download-images']);
check('show --out --download-images: an item not assigned to me writes nothing and downloads nothing', r.code === 1 && !fs.existsSync(notMineDir) && !calls().some((a) => a.includes('--output-file')), r.err);

// ---- pictures
r = run(['show', '101', ...S]);
const names = r.json.pictures.map((p) => p.name).sort();
check('show: finds the pictures (inline and attached) and ignores pictures from another address or organization', JSON.stringify(names) === JSON.stringify(['fake.png', 'huge.png', 'login_error.png', 'screen.png']) && r.json.pictureNotes.some((n) => /another address/.test(n)), r.out);
check('show without --out: nothing is downloaded and the text says the pictures were not downloaded', !calls().some((a) => a.includes('--output-file')) && /## Pictures in Azure DevOps \(not downloaded\)/.test(r.json.text) && /- login_error\.png/.test(r.json.text), r.json.text);
check('show: files that are not pictures stay listed by name only (notes.docx, run.exe) and are never downloaded', /- notes\.docx/.test(r.json.text) && /- run\.exe/.test(r.json.text) && !r.json.pictures.some((p) => /docx|exe/.test(p.name)));
const outA = path.join(inbox, 'Bug', 'with pictures', 'request.md');
r = run(['show', '101', ...S, '--out', outA]);
check('show --out without --download-images: no attachments folder is made', r.code === 0 && !fs.existsSync(path.join(path.dirname(outA), 'attachments')), r.err);
const outB = path.join(inbox, 'Bug', 'with pictures 2', 'request.md');
r = run(['show', '101', ...S, '--out', outB, '--download-images']);
const attach = path.join(path.dirname(outB), 'attachments');
check('show --download-images: the two real pictures are saved in attachments/ and nothing else', r.code === 0 && fs.readdirSync(attach).sort().join() === 'login_error.png,screen.png', fs.existsSync(attach) && fs.readdirSync(attach).join() + r.err);
check('show --download-images: a file that is not a picture and a picture over 5 MB are refused and removed', r.json.pictures.find((p) => p.name === 'fake.png').reason === 'the content is not a png picture' && r.json.pictures.find((p) => p.name === 'huge.png').reason === 'the file is larger than 5 MB' && !fs.existsSync(path.join(attach, 'fake.png')) && !fs.existsSync(path.join(attach, 'huge.png')), JSON.stringify(r.json.pictures));
const savedText = fs.readFileSync(outB, 'utf8');
check('show --download-images: request.md lists the saved pictures and the ones not downloaded', /## Pictures \(saved next to this file[^)]*\)\n- attachments\/login_error\.png\n- attachments\/screen\.png/.test(savedText) && /## Pictures in Azure DevOps \(not downloaded\)\n- fake\.png\n- huge\.png/.test(savedText), savedText);
const dl = calls().filter((a) => a.includes('--output-file'));
check('downloads use only an address built again from the attachment id on the organization\'s own address, and the picture must start with the right bytes', dl.length === 4 && dl.every((a) => /^https:\/\/dev\.azure\.com\/acme\/_apis\/wit\/attachments\/[0-9a-f-]{36}\?fileName=[A-Za-z0-9._-]+&download=true&api-version=7\.1$/.test(a[a.indexOf('--url') + 1]) && a.includes('--resource')) && !dl.some((a) => /evil|other-org/.test(a.join(' '))), JSON.stringify(dl));
const outC = path.join(inbox, 'Bug', 'with pictures 3', 'request.md');
r = run(['show', '101', ...S, '--out', outC, '--download-images'], { ADO_STUB_MODE: 'downloadfails' });
check('a failed picture download does not stop the request: request.md is written, no picture saved, the reason is shown', r.code === 0 && r.json.written === true && r.json.pictures.every((p) => p.saved === false && /failed/.test(p.reason)) && fs.readdirSync(path.join(path.dirname(outC), 'attachments')).length === 0 && /not downloaded/.test(fs.readFileSync(outC, 'utf8')), r.out + r.err);

// ---- read-only: the write actions are gone
for (const action of ['comment', 'state']) {
  r = run([action, '101', ...S, '--text-file', 'x.txt', '--state', 'Resolved', '--apply']);
  check('the action "' + action + '" no longer exists: refused as unknown, and nothing is sent to Azure DevOps', r.code === 1 && /usage/.test(r.err) && calls().length === 0, r.err + JSON.stringify(calls()));
}
const everyCall = [];
for (const args of [['check', ...S], ['types', ...S], ['states', ...S, '--type', 'Bug'], ['list', ...S, '--types', 'Query'], ['show', '101', ...S]]) {
  run(args);
  everyCall.push(...calls());
}
check('every call the script makes is a read: GET, or the search query (POST to the wiql address); never PATCH, PUT or DELETE, and no comment address', everyCall.length > 0 && everyCall.every((a) => { const m = a[a.indexOf('--method') + 1]; const u = a[a.indexOf('--url') + 1] || ''; return a[0] === 'account' || m === 'GET' || (m === 'POST' && /\/wiql\?/.test(u)); }) && !everyCall.some((a) => a.some((x) => /comments\?|PATCH|PUT|DELETE/.test(x))), JSON.stringify(everyCall.filter((a) => a[0] === 'rest').map((a) => a.slice(1, 5))));
check('source: only reads Azure DevOps (no PATCH, PUT or DELETE, no comment address, no --apply, no secret list for comments)', (() => { const s = fs.readFileSync(script, 'utf8'); return !/PATCH|'PUT'|'DELETE'|comments\?|--apply|SECRET_RES|json-patch/.test(s) && /this plugin only reads Azure DevOps/.test(s); })(), '');

// ---- the script itself
const src = fs.readFileSync(script, 'utf8');
check('source: az is started with an argument list, never a shell (no shell option, no exec of a command string)', !/shell\s*:\s*true|execSync|execFile|child_process'\)\.exec\b/.test(src) && (src.match(/spawnSync\(/g) || []).length === 1, 'spawnSync count ' + (src.match(/spawnSync\(/g) || []).length);
check('source: one place writes request.md (create-only), pictures only go to attachments/ (create, and delete of the picture just written when it is refused)', (src.match(/writeFileSync\(/g) || []).length === 1 && /flag: 'wx'/.test(src) && (src.match(/mkdirSync\(/g) || []).length === 2 && (src.match(/unlinkSync\(/g) || []).length === 1 && /--output-file/.test(src) && !/appendFile|rmSync|renameSync|copyFile/.test(src));
check('source: the only web address is dev.azure.com (plus the install hint)', (src.match(/https?:\/\/[^\s'"]+/g) || []).every((u) => /dev\.azure\.com|aka\.ms|learn\.microsoft/.test(u)), (src.match(/https?:\/\/[^\s'"]+/g) || []).join(' '));
check('source: there is no option to list other people\'s items (no --all anywhere)', !/--all/.test(src));
check('source: no token is requested or printed', !/get-access-token|--pat|AZURE_DEVOPS_EXT_PAT|console\.log\(.*token/i.test(src));

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
