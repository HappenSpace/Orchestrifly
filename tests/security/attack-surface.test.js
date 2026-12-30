'use strict';
// Tests for attack-surface.js (the Hacker lane's inventory, pattern search, ranking and ledger).
// Run:  node tests/security/attack-surface.test.js
// Fake secrets are built from pieces so this file itself contains no secret-looking text.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(root, 'skills', 'workspace-guide', 'attack-surface.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-attack-'));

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
const code = path.join(base, 'Portal');
const item = path.join(base, 'work-items', '_items', 'PEN', 'PEN001-Portal assessment');
fs.mkdirSync(item, { recursive: true });
function put(rel, text) {
  const f = path.join(code, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}

// ---- fake secret values (never allowed in any output)
const PW = 'Fake' + 'Pass' + 'word' + '7781';
const KEY = 'A1B2' + 'C3D4' + 'E5F6' + '0718' + '293A' + '4B5C';
const ENVTOKEN = 'tok' + 'en_' + 'zz91' + 'qq82';

// ---- a modern web project
put('Portal.Web/Portal.Web.csproj', '<Project Sdk="Microsoft.NET.Sdk.Web"><PropertyGroup><TargetFramework>net8.0</TargetFramework></PropertyGroup><ItemGroup><ProjectReference Include="..\\Shared\\Shared.csproj" /></ItemGroup></Project>\n');
put('Portal.Web/Controllers/AccountController.cs', [
  'namespace Portal.Web.Controllers;',
  '[Authorize]',
  'public class AccountController : Controller',
  '{',
  '    [AllowAnonymous]',
  '    [HttpPost]',
  '    public IActionResult Login(LoginModel m) { return View(); }',
  '',
  '    [AllowAnonymous]',
  '    public async Task<IActionResult> ResetPassword(string email)',
  '    {',
  '        var link = "https://" + Request.Host.Value + "/reset?t=" + token;',
  '        return Ok();',
  '    }',
  '',
  '    public IActionResult Profile() { return View(); }',
  '    private void Helper() { }',
  '}',
].join('\n'));
put('Portal.Web/Controllers/TransferController.cs', [
  '[Route("api/[controller]")]',
  'public class TransferController : ControllerBase',
  '{',
  '    [HttpPost("send")]',
  '    public IActionResult Send(TransferModel m) { return Ok(); }',
  '}',
].join('\n'));
put('Portal.Web/Program.cs', [
  'var app = builder.Build();',
  'app.UseSwagger();',
  'app.MapGet("/api/health", () => "ok");',
  'app.MapPost("/api/transfer/batch", (Batch b) => Results.Ok())',
  '   .RequireAuthorization();',
].join('\n'));
// the project's own login attributes, a class of many report actions, and a copied library under wwwroot (live run, 2026-12-22)
put('Portal.Web/Controllers/ReportsController.cs', [
  'public class ReportsController : Controller',
  '{',
  '    [Authorized]',
  '    public IActionResult Export() { return View(); }',
  '    [SessionState(SessionStateBehavior.ReadOnly)]',
  '    public IActionResult List() { return View(); }',
  '    [Authorized, RolePermission("rep")] public IActionResult Daily() { return View(); }',
  '    public IActionResult Monthly() { return View(); }',
  '    public IActionResult Yearly() { return View(); }',
  '    public IActionResult Summary() { return View(); }',
  '    public IActionResult LoginHistory() { return View(); }',
  '}',
].join('\n'));
put('Portal.Web/wwwroot/js/calendar/package.json', '{ "name": "@cal/core" }\n');
put('Portal.Web/appsettings.json', '{\n  "ConnectionStrings": {\n    "Main": "Server=db;Database=app;User Id=app;Password=' + PW + '"\n  },\n  "PaymentApiKey": "' + KEY + '"\n}\n');
// ---- an old Web Forms site
put('Legacy/Legacy.csproj', '<Project><PropertyGroup><OutputType>Library</OutputType><ProjectTypeGuids>{349C5851-65DF-11DA-9384-00065B846F21};{fae04ec0-301f-11d3-bf4b-00c04f79efbc}</ProjectTypeGuids><TargetFrameworkVersion>v4.7.2</TargetFrameworkVersion></PropertyGroup></Project>\n');
put('Legacy/Web.config', [
  '<configuration>',
  '  <system.web>',
  '    <compilation debug="true" targetFramework="4.7.2" />',
  '    <customErrors mode="Off" />',
  '    <machineKey validationKey="' + KEY + '" decryptionKey="' + KEY + '" />',
  '    <authentication mode="Forms" />',
  '    <authorization>',
  '      <deny users="?" />',
  '    </authorization>',
  '  </system.web>',
  '  <location path="Public">',
  '    <system.web>',
  '      <authorization>',
  '        <allow users="*" />',
  '      </authorization>',
  '    </system.web>',
  '  </location>',
  '</configuration>',
].join('\n'));
put('Legacy/Default.aspx', '<%@ Page Language="C#" %>\n<html></html>\n');
put('Legacy/Public/Help.aspx', '<%@ Page Language="C#" %>\n<html></html>\n');
put('Legacy/Admin/Users.aspx', '<%@ Page Language="C#" CodeBehind="Users.aspx.cs" %>\n');
put('Legacy/Admin/Users.aspx.cs', 'public partial class Users : Page {\n  void Load() {\n    if (!User.IsInRole("Admin")) return;\n    string sql = "SELECT * FROM Users WHERE Name=\'" + Request.QueryString["n"] + "\'";\n  }\n}\n');
put('Legacy/Handlers/Upload.ashx', '<%@ WebHandler Language="C#" Class="Upload" %>\npublic class Upload : IHttpHandler { public void ProcessRequest(HttpContext c) { c.Request.Files[0].SaveAs("x"); } }\n');
// ---- a desktop program, a shared library and a test project
put('Desk/Desk.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>WinExe</OutputType><TargetFramework>net48</TargetFramework></PropertyGroup><ItemGroup><ProjectReference Include="..\\Shared\\Shared.csproj" /></ItemGroup></Project>\n');
put('Desk/MainForm.cs', 'class MainForm { void Go() { var c = new SqlConnection(cs); } }\n');
put('Desk/app.config', '<configuration><connectionStrings>\n<add name="Db" connectionString="Server=db;Password=' + PW + '" />\n</connectionStrings></configuration>\n');
put('Shared/Shared.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>netstandard2.0</TargetFramework></PropertyGroup></Project>\n');
put('Shared/Crypto.cs', 'public static class Crypto { public static byte[] H(byte[] b) { return MD5.Create().ComputeHash(b); } }\n');
put('Portal.Tests/Portal.Tests.csproj', '<Project Sdk="Microsoft.NET.Sdk"><ItemGroup><PackageReference Include="xunit" /></ItemGroup></Project>\n');
put('Portal.Tests/LoginTests.cs', 'public class LoginTests { string password = "' + PW + '"; }\n');
// ---- a Node API, a secret file, a big file
put('api-node/package.json', '{ "name": "api-node" }\n');
put('api-node/server.js', [
  "const cp = require('child_process');",
  "app.get('/admin/users', requireAuth, (req, res) => res.json([]));",
  "app.post('/login', (req, res) => res.send('ok'));",
].join('\n'));
put('api-node/tests/routes.test.js', "app.get('/test-only', (req, res) => res.send('x'));\nconst cp = require('child_process');\nconst password = '" + PW + "';\n");
put('.env', 'TOKEN=' + ENVTOKEN + '\n');
put('Shared/Big.cs', '// big\n' + 'x'.repeat(1024 * 1024 + 10));
// ---- Lane v2 (2026-12-22): a React front end, a database project, a second account controller, an upload into the web folder,
// a login filter and an empty library (every project must show up)
put('portal-app/package.json', '{ "name": "portal-app", "dependencies": { "react": "^19.0.0", "react-router-dom": "^7.0.0" }, "devDependencies": { "vite": "^6.0.0" } }\n');
put('portal-app/src/routes.jsx', [
  'export const routes = [',
  "  { path: '/wallet', element: <Wallet /> },",
  '];',
  'export default function App() { return (<Routes>',
  '  <Route path="/login" element={<Login />} />',
  '  <Route path={ROUTES.ACCOUNT} element={<PrivateRoute><Account /></PrivateRoute>} />',
  '</Routes>); }',
].join('\n'));
put('portal-app/src/account/Profile.jsx', "localStorage.setItem('authToken', t);\nconst k = import.meta.env.VITE_PAYMENT_SECRET_KEY;\nconst d = <div dangerouslySetInnerHTML={{ __html: x }} />;\n");
put('portal-app/vite.config.js', 'export default { build: { sourcemap: true } };\n');
put('Db/Db.sqlproj', '<Project />\n');
put('Db/Procedures/usp_CustomerLogin.sql', "CREATE PROCEDURE usp_CustomerLogin @Password nvarchar(50) AS\nSELECT Id FROM Users WHERE PasswordHash = @Password\nSELECT HASHBYTES('SHA2_512', @Password)\n");
put('Portal.Web/Controllers/CPAccountController.cs', 'public class CPAccountController : Controller\n{\n    public IActionResult Statement() { return View(); }\n}\n');
put('Portal.Web/Controllers/AttachmentController.cs', 'public class AttachmentController : Controller\n{\n    public IActionResult Save(HttpPostedFileBase file) { file.SaveAs(Server.MapPath("~/uploads/" + file.FileName)); return View(); }\n}\n');
put('Portal.Web/Filters/SessionAuthAttribute.cs', 'public class SessionAuthAttribute : ActionFilterAttribute { }\n');
put('EmptyLib/EmptyLib.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0</TargetFramework></PropertyGroup></Project>\n');
put('EmptyLib/Empty.cs', 'public class Empty { }\n');

function treeHash(dir) {
  const h = crypto.createHash('sha256');
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name);
      h.update(path.relative(dir, p));
      if (e.isDirectory()) walk(p);
      else h.update(fs.readFileSync(p));
    }
  };
  walk(dir);
  return h.digest('hex');
}
const before = treeHash(code);

// ================================================================ inventory
let r = run('inventory', item, '--folder', code);
check('inventory runs and reports its counts', r.code === 0 && /inventory: 1 code folder\(s\), \d+ project\(s\), \d+ entry points/.test(r.out), r.out + r.err);
check('the code folder is unchanged (the script only reads it)', treeHash(code) === before);
check('only 01-inventory.json and 01-inventory.md are written in the item folder', fs.readdirSync(item).sort().join(',') === '01-inventory.json,01-inventory.md', fs.readdirSync(item).join(','));
const inv = JSON.parse(fs.readFileSync(path.join(item, '01-inventory.json'), 'utf8'));
const md = fs.readFileSync(path.join(item, '01-inventory.md'), 'utf8');
const all = JSON.stringify(inv) + md + r.out + r.err;
check('no secret value appears in any output (connection string password, machine key, api key, .env token)', !all.includes(PW) && !all.includes(KEY) && !all.includes(ENVTOKEN), 'a secret leaked');
check('a file over 1 MB is skipped and counted', inv.skippedBig === 1 && /skipped: 1 file/.test(r.out), r.out);

const ent = (label) => inv.entries.find((e) => e.label === label);
const proj = (name) => inv.projects.find((p) => p.name === name) || {};
check('projects: web (SDK), web (old project type GUID), exe, library, test, Node', proj('Portal.Web').kind === 'web' && proj('Legacy').kind === 'web' && proj('Desk').kind === 'exe' && proj('Shared').kind === 'library' && proj('Portal.Tests').kind === 'test' && proj('api-node').stack === 'Node.js', JSON.stringify(inv.projects));
check('stack: .NET and .NET Framework versions are read', /\.NET \(net8\.0\)/.test(proj('Portal.Web').stack) && proj('Legacy').stack === '.NET Framework 4.7.2', JSON.stringify(inv.projects));
check('a shared library counts the projects that use it', proj('Shared').usedBy === 2, JSON.stringify(proj('Shared')));
check('IIS is noted when a web.config exists', inv.folders[0].iis === true);

check('controller: [AllowAnonymous] on the action wins over [Authorize] on the class', ent('Account.Login') && ent('Account.Login').login === 'anonymous', JSON.stringify(ent('Account.Login')));
check('controller: an action with no attribute takes the class [Authorize]', ent('Account.Profile') && ent('Account.Profile').login === 'required', JSON.stringify(ent('Account.Profile')));
check('controller: a private method is not an entry point', !ent('Account.Helper'));
check('controller: no rule at all is "none-found", with the route from the class and the action', ent('Transfer.Send') && ent('Transfer.Send').login === 'none-found' && ent('Transfer.Send').route === '/api/Transfer/send', JSON.stringify(ent('Transfer.Send')));
check('mapped route without a rule is "none-found"; with RequireAuthorization on the next line it is "required"', ent('MapGet /api/health').login === 'none-found' && ent('MapPost /api/transfer/batch').login === 'required', JSON.stringify(inv.entries.filter((e) => e.type === 'route')));
const legacy = (f) => inv.entries.find((e) => e.file === 'Legacy/' + f);
check('Web Forms: the root web.config <deny users="?"> makes a page "required", with the web.config line as evidence', legacy('Default.aspx').login === 'required' && /Portal\/Legacy\/Web\.config:\d+/.test(legacy('Default.aspx').evidence), JSON.stringify(legacy('Default.aspx')));
check('Web Forms: a <location> with <allow users="*"> makes its pages "anonymous"', legacy('Public/Help.aspx').login === 'anonymous', JSON.stringify(legacy('Public/Help.aspx')));
check('Web Forms: a handler (.ashx) is an entry point under the same rule', legacy('Handlers/Upload.ashx').type === 'handler' && legacy('Handlers/Upload.ashx').login === 'required');
check('a desktop program is an entry point with login n/a', ent('Desk') && ent('Desk').type === 'program' && ent('Desk').login === 'n/a');
check('Node: a route with an auth middleware is "code-check", one without is "none-found"', ent('GET /admin/users').login === 'code-check' && ent('POST /login').login === 'none-found', JSON.stringify(inv.entries.filter((e) => e.file.startsWith('api-node'))));
check('test code gives no entry points and only secret hits (a test project and a tests folder)', !inv.entries.some((e) => /^Portal\.Tests\/|\/tests\//.test(e.file)) && inv.hits.filter((x) => /^Portal\.Tests\/|\/tests\//.test(x.file)).map((x) => x.rule).sort().join() === 'hard-coded-credential,hard-coded-credential' && inv.hits.filter((x) => x.testCode).every((x) => /Test code$/.test(x.module)), JSON.stringify(inv.hits.filter((x) => /^Portal\.Tests\/|\/tests\//.test(x.file))));

const hit = (rule, file) => inv.hits.find((x) => x.rule === rule && (!file || x.file === file));
check('hit: a link built from the request host (the reset-link case)', !!hit('link-built-from-request-host', 'Portal.Web/Controllers/AccountController.cs') && hit('link-built-from-request-host').lines.includes(12));
check('hit: Swagger published', !!hit('api-description-published', 'Portal.Web/Program.cs'));
check('hit: a password in a connection string gives the setting name only', !!hit('password-in-connection-string', 'Portal.Web/appsettings.json') && hit('password-in-connection-string', 'Portal.Web/appsettings.json').names.includes('Main'));
check('hit: a secret-like setting gives the setting name only', !!hit('secret-like-setting', 'Portal.Web/appsettings.json') && hit('secret-like-setting', 'Portal.Web/appsettings.json').names.includes('PaymentApiKey'));
check('hits: web.config debug on, error details shown, fixed machine key', !!hit('debug-on', 'Legacy/Web.config') && !!hit('error-details-shown', 'Legacy/Web.config') && !!hit('machine-key-in-config', 'Legacy/Web.config'));
check('hit: SQL built from strings in a code-behind file', !!hit('sql-built-from-strings', 'Legacy/Admin/Users.aspx.cs'));
check('hit: a file upload in a handler', !!hit('file-upload', 'Legacy/Handlers/Upload.ashx'));
check('hits: a desktop program connects to the database and ships a connection string (name only)', !!hit('client-database-connection', 'Desk/MainForm.cs') && hit('client-connection-string', 'Desk/app.config').names.join() === 'Db');
check('hit: MD5 in the shared library', !!hit('weak-password-hash', 'Shared/Crypto.cs'));
check('hit: child_process in the Node API', !!hit('command-execution', 'api-node/server.js'));
check('hit: the .env file is listed by name and never read', !!hit('secret-file-in-repo', '.env') && inv.secretFiles.includes('Portal/.env'));
check('one hit row per rule and file (not per line)', inv.hits.filter((x) => x.rule === 'secret-like-setting' && x.file === 'Portal.Web/appsettings.json').length === 1);
check('the client rules apply only to desktop programs', !inv.hits.some((x) => x.rule === 'client-database-connection' && !x.file.startsWith('Desk/')));

// ---- modules
const mod = (part) => inv.modules.find((m) => m.name.includes(part));
check('modules are business areas grouped from controller, folder and project names', !!mod('Accounts and users') && !!mod('Payments and money') && !!mod('Administration') && !!mod('Background programs and services') && !!mod('Shared libraries'), inv.modules.map((m) => m.name).join(' | '));
check('area kinds: Accounts has login rows, Payments is payments, programs are desktop, Shared is a library', mod('Accounts').kinds.includes('signup-login') && mod('Payments').kinds.includes('payments') && mod('Background programs').kinds.includes('desktop') && mod('Shared').kinds.includes('libraries'), JSON.stringify(inv.modules.map((m) => [m.name, m.kinds])));
check('config-only hits form a Configuration module of kind server', inv.modules.some((m) => /Configuration/.test(m.name) && m.kinds.includes('server')), JSON.stringify(inv.modules.map((m) => [m.name, m.kinds])));
check('configuration and secret-file hits are named "Configuration files", never "root pages"', !inv.modules.some((m) => /root pages/.test(m.name) && m.entries === 0) && inv.hits.find((x) => x.rule === 'secret-file-in-repo').module === 'Configuration files' && /Configuration files$/.test(hit('secret-like-setting').module), JSON.stringify(inv.modules.map((m) => m.name)));
check('a hit in a file that serves several modules (a startup file) goes to "Startup and configuration", not to one of them', /Startup and configuration$/.test(hit('api-description-published').module) && inv.modules.find((x) => x.name === hit('api-description-published').module).kinds.includes('server'), hit('api-description-published').module);
check('every row has a module and kinds', [...inv.entries, ...inv.hits].every((x) => x.module && Array.isArray(x.kinds) && x.kinds.length));
check('the md file has the summary, the modules table and a section per module', /## Code folders/.test(md) && /## Modules \(proposed order\)/.test(md) && /## Module: .*Account/.test(md) && /## Files that usually hold secrets/.test(md));

r = run('modules', item);
const order = r.out.trim().split('\n');
check('modules: login and payment modules come before the shared library', r.code === 0 && order.findIndex((l) => /Account/.test(l)) < order.findIndex((l) => /\. Shared/.test(l)) && order.findIndex((l) => /Payments/.test(l)) < order.findIndex((l) => /\. Shared/.test(l)), r.out);
const transferName = mod('Payments').name;
r = run('modules', item, '--first', transferName);
check('modules --first puts the named module on top, with the reason', r.code === 0 && r.out.split('\n')[0].includes(transferName) && /named first by the user/.test(r.out.split('\n')[0]), r.out);
check('modules: "Startup and configuration" and "Configuration files" are marked always assessed', /Startup and configuration \|.*always assessed/.test(order.join('\n')) && /Configuration files \|.*always assessed/.test(order.join('\n')), r.out);
r = run('modules', item, '--top', '1');
check('modules --top 1: one module plus the always-assessed ones, and how many are not shown', r.code === 0 && /^1\. /.test(r.out) && /always assessed/.test(r.out) && /more: \d+ modules not shown/.test(r.out) && !/\. Shared \|/.test(r.out), r.out);
r = run('modules', item, '--projects', 'Desk');
check('modules --projects keeps only the areas with rows of those projects', r.code === 0 && r.out.trim().split('\n').length === 1 && /\. Background programs and services \|/.test(r.out), r.out);
r = run('projects', item);
check('projects: the projects with rows, a web or front-end project first', r.code === 0 && /^1\. [\w.-]+ \| (web|frontend)/.test(r.out) && /Desk \| exe/.test(r.out), r.out);
check('a package.json under wwwroot (a copied library) is not a project', !proj('@cal/core').name, JSON.stringify(inv.projects.map((p) => p.name)));
check('the project\'s own login attribute is "code-check" with its name; [SessionState] is not one', ent('Reports.Export').login === 'code-check' && /\[Authorized\]$/.test(ent('Reports.Export').evidence) && ent('Reports.List').login === 'none-found' && ent('Reports.Daily').login === 'code-check', JSON.stringify(inv.entries.filter((e) => e.label.startsWith('Reports.'))));
check('module kinds: one "LoginHistory" action does not make a report area a login area', mod('Reports').kinds.includes('reports') && !mod('Reports').kinds.includes('signup-login'), JSON.stringify(mod('Reports')));

// ---- Lane v2: every project, front ends, database projects, business areas, foundations, registers
check('a React app is a front-end project with its tool', proj('portal-app').kind === 'frontend' && proj('portal-app').stack === 'React (Vite)', JSON.stringify(proj('portal-app')));
const screens = inv.entries.filter((e) => e.type === 'screen' && e.project === 'portal-app');
check('front end: its screens are entry points (literal, constant and route-list paths); a client guard is noted, not trusted', screens.some((e) => e.route === '/login') && screens.some((e) => e.route === '{ROUTES.ACCOUNT}' && /\(client guard only\)$/.test(e.evidence)) && !/guard/.test(screens.find((e) => e.route === '/login').evidence) && screens.every((e) => e.login === 'n/a'), JSON.stringify(screens));
check('front end: a screen joins the business area of its route (/wallet: Payments, ROUTES.ACCOUNT: Accounts)', screens.find((e) => e.route === '/wallet').module === 'Payments and money' && screens.find((e) => e.route === '{ROUTES.ACCOUNT}').module === 'Accounts and users', JSON.stringify(screens.map((e) => [e.route, e.module])));
check('front end: a token in browser storage, a secret read in browser code (name only) and source maps are found', !!hit('token-in-browser-storage', 'portal-app/src/account/Profile.jsx') && hit('secret-in-client-code').names.includes('VITE_PAYMENT_SECRET_KEY') && !!hit('source-maps-in-build', 'portal-app/vite.config.js'));
check('a .sqlproj is a database project; a hash made in a procedure and a password compared in a query are found', proj('Db').kind === 'database' && !!hit('hash-in-database', 'Db/Procedures/usp_CustomerLogin.sql') && !!hit('password-compared-in-query', 'Db/Procedures/usp_CustomerLogin.sql'));
check('a procedure goes to the business area of its name (CustomerLogin: sign-up and login), across layers', hit('hash-in-database').module === 'Sign-up, login and passwords', hit('hash-in-database').module);
check('every project has at least one row: front end, database and an empty library get a project row', ['portal-app', 'Db', 'EmptyLib'].every((n) => inv.entries.some((e) => e.type === 'project' && e.project === n)), JSON.stringify(inv.entries.filter((e) => e.type === 'project')));
check('areas: AccountController and CPAccountController are one area, "Accounts and users", with two units', ent('Account.Login').module === 'Accounts and users' && ent('CPAccount.Statement').module === 'Accounts and users' && ent('Account.Login').unit !== ent('CPAccount.Statement').unit && mod('Accounts and users').units >= 2, JSON.stringify([ent('Account.Login'), ent('CPAccount.Statement')]));
check('an upload saved inside the web folder is found and goes to "Files and documents"', !!hit('upload-saved-in-web-folder', 'Portal.Web/Controllers/AttachmentController.cs') && hit('upload-saved-in-web-folder').module === 'Files and documents', JSON.stringify(hit('upload-saved-in-web-folder')));
r = run('foundations', item, '--projects', 'Portal.Web');
check('foundations: the shared code by topic, with the libraries the chosen project uses', r.code === 0 && /projects: 2 /.test(r.out) && /## Login and access filters \(\d+/.test(r.out) && /SessionAuthAttribute\.cs/.test(r.out) && /## Crypto and tokens[^#]*Shared\/Crypto\.cs/.test(r.out) && /## Startup and configuration[^#]*Program\.cs/.test(r.out) && !/portal-app/.test(r.out), r.out);
r = run('registers', item);
const regs = fs.existsSync(path.join(item, '01-registers.md')) ? fs.readFileSync(path.join(item, '01-registers.md'), 'utf8') : '';
const regCsv = fs.existsSync(path.join(item, '01-registers-entry-points.csv')) ? fs.readFileSync(path.join(item, '01-registers-entry-points.csv'), 'utf8') : '';
check('registers: every project with its status, the anonymous entry points grouped with a decision column, and the full list as CSV', r.code === 0 && /\| portal-app \| frontend \| React \(Vite\)/.test(regs) && /\| EmptyLib \| library/.test(regs) && /## Anonymous and unprotected entry points \(\d+, in \d+ groups\)/.test(regs) && /Keep \/ Close \/ Remove \|/.test(regs) && /^ID,Project,Area,Unit/.test(regCsv) && /"Transfer\.Send"/.test(regCsv), regs.slice(0, 1500));
check('registers: the data-access, password and crypto, upload, secrets and front-end maps and the patterns across the code', /## Data-access map/.test(regs) && /\| Db \| 0 \| 0 \| 0 \| 1 \|/.test(regs) && /## Upload map \(\d+\)[\s\S]*upload-saved-in-web-folder/.test(regs) && /## Secrets map[\s\S]*VITE_PAYMENT_SECRET_KEY/.test(regs) && /## Front-end map[\s\S]*token-in-browser-storage/.test(regs) && /## Patterns across the code/.test(regs), regs.slice(regs.indexOf('## Data-access'), regs.indexOf('## Data-access') + 1500));
check('registers: no secret value in either file', !(regs + regCsv).includes(PW) && !(regs + regCsv).includes(KEY) && !(regs + regCsv).includes(ENVTOKEN));
r = run('ledger', item, '--by-project');
check('ledger --by-project: rows and checked rows for every project', r.code === 0 && /\| portal-app \| frontend \| \d+ \| 0 \| \d+ \|/.test(r.out) && /\| Db \| database \|/.test(r.out), r.out);

// ---- match the user's own names
r = run('match', item, 'Password reset', 'Money transfer', 'Nothing like this');
let m = [];
try {
  m = JSON.parse(r.out);
} catch (e) {
  m = [];
}
check('match: "Password reset" finds the Account module', r.code === 0 && m[0] && m[0].candidates[0] && /Account/.test(m[0].candidates[0].module), r.out);
check('match: "Money transfer" finds the Payments area', m[1] && m[1].candidates[0] && /Payments/.test(m[1].candidates[0].module), r.out);
check('match: a name with no match returns no candidates', m[2] && m[2].candidates.length === 0, r.out);

// ---- next and the budget
const acct = mod('Account').name;
r = run('next', item, '--module', acct, '--budget', '2');
const rowsShown = r.out.split('\n').filter((l) => /^\| (EP|H)\d+ \|/.test(l));
check('next: the budget limits the rows and says how many wait', r.code === 0 && rowsShown.length === 2 && /more: \d+ rows still wait/.test(r.out), r.out);
check('next: an anonymous entry point ranks above a required one', (() => {
  const all2 = run('next', item, '--module', acct).out.split('\n').filter((l) => /^\| EP\d+ \|/.test(l));
  return all2.findIndex((l) => /login: anonymous/.test(l)) < all2.findIndex((l) => /login: required/.test(l));
})());
r = run('next', item, '--module', acct, '--budget', '51');
check('next: a budget above 50 is refused (more rows means more runs)', r.code === 1 && /at most 50 rows/.test(r.err), r.out + r.err);
r = run('next', item, '--module', 'No Such Module');
check('next: an unknown module is refused', r.code === 1 && /no such module/.test(r.err), r.out + r.err);

// ---- the ledger
const acctRows = [...inv.entries, ...inv.hits].filter((x) => x.module === acct).map((x) => x.id);
const total = inv.entries.length + inv.hits.length;
r = run('ledger', item);
check('ledger: with no findings file every row is "not yet checked"', r.code === 0 && new RegExp('not yet checked: ' + total + '$', 'm').test(r.out), r.out);
fs.writeFileSync(path.join(item, '03-findings-account.md'), '# Findings\n\n| Row | Verdict | Note |\n|---|---|---|\n' + acctRows.map((id, i) => `| ${id} | ${i === 0 ? 'V1' : i === 1 ? 'not reachable' : 'OK'} | x |`).join('\n') + '\n');
r = run('ledger', item, '--modules', acct);
check('ledger: a findings file marks rows as finding, not reachable and OK', r.code === 0 && new RegExp('\\| ' + acct.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + ' \\| ' + acctRows.length + ' \\| ' + (acctRows.length - 2) + ' \\| 1 \\| 1 \\| 0 \\|').test(r.out) && /not yet checked: 0/.test(r.out), r.out);
check('ledger --modules says how many modules and rows were not assessed', /modules not assessed: \d+ \(\d+ rows\)/.test(r.out), r.out);
r = run('next', item, '--module', acct);
check('next: rows already in a findings file are not shown again', r.code === 0 && /Rows to review: 0 of 0/.test(r.out), r.out);
fs.writeFileSync(path.join(item, '03-findings-other.md'), '| EP99999 | OK |\n');
r = run('ledger', item);
check('ledger: an unknown row ID exits 2 and names it', r.code === 2 && /unknown IDs in the findings files: EP99999/.test(r.out), r.out);
fs.writeFileSync(path.join(item, '03-findings-other.md'), '| ' + acctRows[2] + ' | V7 |\n');
r = run('ledger', item);
check('ledger: two different verdicts for one row exit 2 and name both places', r.code === 2 && /conflicting verdicts: /.test(r.out) && r.out.includes(acctRows[2]), r.out);
fs.rmSync(path.join(item, '03-findings-other.md'));

// ---- a confirmed module map
const mapFile = path.join(base, 'work-items', 'security-map.json');
fs.writeFileSync(mapFile, JSON.stringify({ version: 1, modules: [{ name: 'Money transfer', kinds: ['payments'], match: ['**/TransferController.cs', 'route:/api/transfer/**'] }] }));
r = run('inventory', item, '--folder', code, '--map', mapFile);
const inv2 = JSON.parse(fs.readFileSync(path.join(item, '01-inventory.json'), 'utf8'));
const mt = inv2.modules.find((x) => x.name === 'Money transfer');
check('map: entry points matched by file or route go to the confirmed module', r.code === 0 && mt && mt.source === 'map' && mt.entries === 2 && inv2.entries.filter((e) => e.module === 'Money transfer').map((e) => e.label).sort().join() === 'MapPost /api/transfer/batch,Transfer.Send', JSON.stringify(inv2.entries.filter((e) => e.module === 'Money transfer')));
check('map: the other rows keep proposed modules', inv2.modules.some((x) => x.source === 'proposed' && /Account/.test(x.name)));
fs.writeFileSync(mapFile, JSON.stringify({ version: 1, exclude: ['Legacy'], modules: [] }));
r = run('inventory', item, '--folder', code, '--map', mapFile);
const inv3 = JSON.parse(fs.readFileSync(path.join(item, '01-inventory.json'), 'utf8'));
const lastMod = run('modules', item).out.trim().split('\n').pop();
check('map exclude: an excluded project\'s rows stay counted in "Excluded projects", listed last', r.code === 0 && inv3.entries.filter((e) => e.project === 'Legacy').every((e) => e.module === 'Excluded projects') && /Excluded projects \|.*excluded by the map/.test(lastMod), lastMod);
fs.writeFileSync(mapFile, '{ not json');
r = run('inventory', item, '--folder', code, '--map', mapFile);
check('map: a broken map file is refused', r.code === 1 && /cannot be read/.test(r.err), r.err);

// ---- refusals
r = run('inventory', path.join(code, 'Legacy'), '--folder', code);
check('inventory refuses to write inside a code folder', r.code === 1 && /inside a code folder/.test(r.err) && treeHash(code) === before, r.err);
r = run('inventory', item, '--folder', path.join(base, 'missing'));
check('inventory refuses a missing code folder', r.code === 1, r.err);
r = run('inventory', item);
check('inventory without --folder is refused', r.code === 1, r.err);
r = run('ledger', path.join(base, 'work-items'));
check('ledger without an inventory says to run it first', r.code === 1 && /run "inventory" first/.test(r.err), r.err);
r = run('frobnicate');
check('an unknown action is refused', r.code === 1, r.err);

fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
