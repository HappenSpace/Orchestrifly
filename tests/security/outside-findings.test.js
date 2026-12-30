'use strict';
// Tests for outside-findings.js (a security team's or a tool's findings, matched to the inventory).
// Run:  node tests/security/outside-findings.test.js
// Fake tokens are built from pieces so this file itself contains no secret-looking text.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(root, 'skills', 'workspace-guide', 'outside-findings.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-outside-'));

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 700)));
}
const run = (...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
};
const item = path.join(base, 'PEN001-Portal');
const att = path.join(item, 'attachments');
fs.mkdirSync(att, { recursive: true });
const put = (name, text) => {
  fs.writeFileSync(path.join(att, name), text);
  return path.join(att, name);
};
const TOKEN = 'tk' + '_live_' + '93jf' + '82kd';
const COOKIE = 'sess' + 'ion=' + 'ab12' + 'cd34';

const inventory = {
  version: 1,
  entries: [
    { id: 'EP1', folder: 'Portal', file: 'Portal.Web/Controllers/TransferController.cs', route: '/api/Transfer/send', label: 'Transfer.Send' },
    { id: 'EP2', folder: 'Portal', file: 'Portal.Web/Controllers/AccountController.cs', route: '/Account/ResetPassword', label: 'Account.ResetPassword' },
    { id: 'EP3', folder: 'Portal', file: 'Legacy/Admin/Users.aspx', route: '/Admin/Users.aspx', label: 'Admin/Users.aspx' },
    { id: 'EP4', folder: 'Portal', file: 'Portal.Web/Controllers/OrderController.cs', route: '/api/orders/{id}', label: 'Order.Get' },
  ],
  hits: [{ id: 'H1', folder: 'Portal', file: 'Legacy/Admin/Users.aspx.cs', rule: 'sql-built-from-strings' }],
};

const sarifResult = { ruleId: 'csharp.sql-injection', level: 'error', message: { text: 'SQL built from a request value' }, locations: [{ physicalLocation: { artifactLocation: { uri: 'Legacy/Admin/Users.aspx.cs' }, region: { startLine: 4 } } }] };
const sarif = put('code-scan.sarif', JSON.stringify({ version: '2.1.0', runs: [{ tool: { driver: { name: 'Semgrep' } }, results: [sarifResult, sarifResult] }] }));
const zapJson = put('zap.json', JSON.stringify({ site: [{ alerts: [{ pluginid: '40018', alert: 'SQL Injection', riskdesc: 'High (Medium)', instances: [{ uri: 'https://portal.example.test/api/Transfer/send?token=' + TOKEN, param: 'amount', evidence: COOKIE }] },
  { pluginid: '10021', alert: 'X-Content-Type-Options Header Missing', riskdesc: 'Low (Medium)', instances: [{ uri: 'https://portal.example.test/api/orders/77', param: '' }] }] }] }));
const zapXml = put('zap.xml', '<?xml version="1.0"?><OWASPZAPReport><site><alerts><alertitem><pluginid>10202</pluginid><alert>Absence of Anti-CSRF Tokens</alert><riskdesc>Medium (Low)</riskdesc>' +
  '<instances><instance><uri>https://portal.example.test/Account/ResetPassword</uri><param>__RequestVerificationToken</param><evidence>' + COOKIE + '</evidence></instance></instances></alertitem></alerts></site></OWASPZAPReport>');
const burp = put('burp.xml', '<issues><issue><serialNumber>5512</serialNumber><type>2097920</type><name><![CDATA[Password reset poisoning]]></name><host>https://portal.example.test</host>' +
  '<path><![CDATA[/Account/ResetPassword]]></path><location><![CDATA[/Account/ResetPassword [email parameter]]]></location><severity>High</severity><requestresponse><request>Cookie: ' + COOKIE + '</request></requestresponse></issue></issues>');
const csv = put('pentest.csv', 'ID,Title,Severity,URL,Parameter\n"P-4.3","Money transfer without step-up, no limit",High,https://portal.example.test/api/Transfer/send?t=' + TOKEN + ',amount\nP-4.4,Admin page reachable,Medium,/Admin/Users.aspx,\n');
const pdf = put('pentest-report.pdf', '%PDF-1.4 fake');
const bad = put('broken.json', '{ not json');
const other = put('other.json', JSON.stringify({ hello: 'world' }));

// ---- without an inventory
let r = run('read', item, zapJson);
check('without an inventory the rows are read and the output says to run the inventory first', r.code === 0 && /no inventory yet/.test(r.out) && fs.existsSync(path.join(item, '00b-outside-rows.json')), r.out + r.err);

// ---- with an inventory
fs.writeFileSync(path.join(item, '01-inventory.json'), JSON.stringify(inventory));
r = run('read', item, sarif, zapJson, zapXml, burp, csv, pdf, bad, other);
const rows = JSON.parse(fs.readFileSync(path.join(item, '00b-outside-rows.json'), 'utf8'));
const outAll = JSON.stringify(rows) + r.out + r.err;
const row = (pred) => rows.find(pred) || {};
check('all five formats are read and counted', r.code === 0 && /code-scan\.sarif \(SARIF\): 2/.test(r.out) && /zap\.json \(OWASP ZAP JSON\): 2/.test(r.out) && /zap\.xml \(XML\): 1/.test(r.out) && /burp\.xml \(XML\): 1/.test(r.out) && /pentest\.csv \(CSV\): 2/.test(r.out), r.out);
check('unreadable files are named with the reason (a PDF is for the agent; broken and unknown JSON)', /not read: pentest-report\.pdf: not a tool export/.test(r.out) && /not read: broken\.json: not valid JSON/.test(r.out) && /not read: other\.json: not a known format/.test(r.out), r.out);
check('no token, cookie or evidence is copied (query strings are dropped)', !outAll.includes(TOKEN) && !outAll.includes(COOKIE) && !/evidence/i.test(JSON.stringify(rows)), 'a secret leaked');
check('duplicates are merged with a count', row((x) => x.tool === 'Semgrep').count === 2 && rows.filter((x) => x.tool === 'Semgrep').length === 1, JSON.stringify(rows));
check('every row has an OF number', rows.every((x, i) => x.row === 'OF' + (i + 1)));
check('SARIF: the file finding matches the hit row in the same file (H1)', row((x) => x.tool === 'Semgrep').matches.join() === 'H1' && row((x) => x.tool === 'Semgrep').line === 4, JSON.stringify(row((x) => x.tool === 'Semgrep')));
check('ZAP JSON: the URL path (without host and query) matches the route (EP1), the parameter name is kept', row((x) => x.id === '40018').path === '/api/Transfer/send' && row((x) => x.id === '40018').matches.join() === 'EP1' && row((x) => x.id === '40018').parameter === 'amount', JSON.stringify(row((x) => x.id === '40018')));
check('a route template with {id} matches a concrete path (EP4)', row((x) => x.id === '10021').matches.join() === 'EP4', JSON.stringify(row((x) => x.id === '10021')));
check('ZAP XML: matched to the reset page (EP2), severity as given', row((x) => x.id === '10202').matches.join() === 'EP2' && row((x) => x.id === '10202').severity === 'Medium (Low)', JSON.stringify(row((x) => x.id === '10202')));
check('Burp XML: CDATA read, the parameter name taken from the location, matched (EP2)', row((x) => x.tool === 'Burp Suite').title === 'Password reset poisoning' && row((x) => x.tool === 'Burp Suite').parameter === 'email' && row((x) => x.tool === 'Burp Suite').matches.join() === 'EP2', JSON.stringify(row((x) => x.tool === 'Burp Suite')));
check('CSV: quoted cells with commas, own IDs kept, a path without host matched (EP3)', row((x) => x.id === 'P-4.3').title === 'Money transfer without step-up, no limit' && row((x) => x.id === 'P-4.3').matches.join() === 'EP1' && row((x) => x.id === 'P-4.4').matches.join() === 'EP3', JSON.stringify(rows.filter((x) => x.tool === 'CSV')));
check('the output says how many rows matched', /outside findings: 7 \(after merging duplicates\); 7 of 7 matched to inventory rows/.test(r.out), r.out);
check('only 00b-outside-rows.json is written in the item folder', fs.readdirSync(item).sort().join(',') === '00b-outside-rows.json,01-inventory.json,attachments', fs.readdirSync(item).join(','));

// ---- refusals
r = run('read', item, pdf, bad);
check('no readable file: exit 1 and the reasons', r.code === 1 && /no file could be read/.test(r.err) && /not read: pentest-report\.pdf/.test(r.out), r.out + r.err);
r = run('read', path.join(base, 'missing'), csv);
check('a missing item folder is refused', r.code === 1, r.err);
r = run('read', item);
check('no files given is refused', r.code === 1, r.err);
r = run('frobnicate', item, csv);
check('an unknown action is refused', r.code === 1, r.err);

fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
