'use strict';
// Tests for mask-secrets.js (the PR review). Every secret here is made up. Run:  node tests/security/mask-secrets.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const script = path.join(root, 'skills', 'pr-review', 'mask-secrets.js');
const { mask } = require(script);
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-mask-'));

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 500)));
}
const run = (...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
};
// a diff of one file from lines that already have their + - or space
const diff = (file, lines) =>
  ['diff --git a/' + file + ' b/' + file, 'index 1111111..2222222 100644', '--- a/' + file, '+++ b/' + file,
    '@@ -10,' + lines.filter((l) => l[0] !== '+').length + ' +10,' + lines.filter((l) => l[0] !== '-').length + ' @@', ...lines, ''].join('\n');

// ---- values that must go: [what, file, line without its prefix, the secret]
const S = 'Zx81kQp4Lm77';
const gone = [
  ['C# string', 'a.cs', 'const string Password = "' + S + '";', S],
  ['C# verbatim string', 'a.cs', 'var apiKey = @"' + S + '";', S],
  ['password of letters only', 'a.cs', 'var password = "letmein";', 'letmein'],
  ['escaped quote inside', 'a.js', 'const secret = "ab\\"' + S + '";', S],
  ['comparison', 'a.js', "if (token === '" + S + "') {", S],
  ['JSON', 'a.json', '  "SyncApiToken": "' + S + '",', S],
  ['JSON inside a string', 'a.cs', 'var j = "{\\"password\\":\\"' + S + '\\"}";', S],
  ['connection string', 'a.json', '"Default": "Server=x;User Id=sa;Password=' + S + ';Encrypt=true"', S],
  ['connection string under a sensitive name', 'a.json', '"ConnectionString": "Server=x;User Id=sa;Pwd=' + S + ';Encrypt=true"', S],
  ['web.config', 'web.config', '<add key="MerchantSecret" value="' + S + '" />', S],
  ['XML element', 'a.xml', '<Password>' + S + '</Password>', S],
  ['.env', '.env', 'DB_PASSWORD=letmein', 'letmein'],
  ['YAML', 'a.yml', '  client_secret: letmein', 'letmein'],
  ['SQL parameter', 'a.sql', "EXEC dbo.Save @SyncToken = N'" + S + "'", S],
  ['SQL declare', 'a.sql', "DECLARE @Token NVARCHAR(100) = '" + S + "'", S],
  ['SQL update with the name after the value', 'a.sql', "UPDATE Settings SET Value = '" + S + "' WHERE Name = 'SyncApiToken'", S],
  ['SQL insert on one line', 'a.sql', "INSERT INTO Users (Id, Password) VALUES (2, 'letmein')", 'letmein'],
  ['SQL comment', 'a.sql', "-- UPDATE Users SET Password = '" + S + "' WHERE Id = 2", S],
  ['comment without quotes', 'a.cs', '// old password: ' + S, S],
  ['commented-out code', 'a.cs', '//client.Headers.Add("Authorization", "' + S + '");', S],
  ['block comment', 'a.js', ' * token = ' + S, S],
  ['HTML comment', 'a.html', '<!-- apiKey: ' + S + ' -->', S],
  ['bearer header', 'a.http', 'Authorization: Bearer ' + S, S],
  ['address with a password', 'a.txt', 'https://bob:' + S + '@example.com/repo.git', S],
  ['query string', 'a.js', 'fetch("https://example.com/sync?token=' + S + '&x=1")', S],
  ['command option', 'a.md', 'tool login --user bob --password ' + S, S],
  ['known token, no name', 'a.txt', 'use ghp_' + 'a1B2'.repeat(9) + ' here', 'ghp_'],
  ['signed token, no name', 'a.txt', 'x eyJhbGciOiJI.eyJzdWIiOiIx.abcDEF123 y', 'eyJ'],
  ['random value, no name', 'a.cs', 'Call("q8Zr2LwX0vNc7TyB4mKd9PsG");', 'q8Zr2LwX'],
];
for (const [what, file, line, secret] of gone) {
  const bad = ['+', '-', ' '].filter((p) => mask(diff(file, [p + line]), 'x.diff').text.includes(secret));
  check('masked in an added, removed and unchanged line: ' + what, bad.length === 0, 'left with prefix "' + bad.join('" "') + '": ' + mask(diff(file, ['+' + line]), 'x.diff').text.split('\n')[5]);
}

// ---- code that must stay readable
const stays = [
  ['a.cs', 'var password = request.Password;'],
  ['a.cs', 'public Task Run(CancellationToken cancellationToken = default)'],
  ['a.cs', 'var token = tokenService.Create(user, DateTime.UtcNow);'],
  ['a.ts', 'password: string;'],
  ['a.html', '<input type="password" name="password" />'],
  ['a.json', '"PasswordRequired": "Please enter your password",'],
  ['a.json', '"TokenUrl": "https://example.com/oauth/token",'],
  ['a.yml', 'password: ${DB_PASSWORD}'],
  ['a.cs', 'services.AddScoped<IUserService, UserService>();'],
  ['a.sql', "INSERT INTO Country (Code, Name) VALUES ('CH', 'Switzerland')"],
  ['a.cs', '// the password must have 8 characters'],
  ['a.js', "check('the token list', read('04-dev-handoff.md'), 'step-2');"],
  ['a.js', "const words = ['password', 'reset', 'token', 'session'];"],
  ['a.js', "const verdict = ok ? 'pass' : 'fail';"],
];
for (const [file, line] of stays) {
  const d = diff(file, ['+' + line]);
  check('left alone: ' + line, mask(d, 'x.diff').text === d, mask(d, 'x.diff').text.split('\n')[5]);
}

// ---- more than one line
let d = diff('a.sql', ['--- old token: ' + S, "--- SET @Password = '" + S + "'", '+SELECT 1', '-SELECT 2']);
let r = mask(d, 'x.diff');
check('a removed SQL comment (it looks like a file header) is masked, with its file and line', !r.text.includes(S) && r.found[0].file === 'a.sql' && r.found[0].line === 10 && r.found[0].side === 'removed', JSON.stringify(r.found));
d = diff('a.sql', ['+INSERT INTO [dbo].[Users]', '+  ([Id], [UserName],', '+   [Password])', '+VALUES', "+  (2, 'admin', 'letmein'),", "+  (3, 'guest', 'opensesame');", "+INSERT INTO Country (Name) VALUES ('Norway');"]);
r = mask(d, 'x.diff').text;
check('an INSERT over several lines is masked to its end and not further', !/letmein|opensesame/.test(r) && r.includes('Norway'), r);
d = diff('a.pem', ['+-----BEGIN RSA PRIVATE KEY-----', '+MIIEowIBAAKCAQEAabcdefgh', '+c2Vjb25kbGluZW9mdGhla2V5', '+-----END RSA PRIVATE KEY-----', '+after']);
r = mask(d, 'x.diff').text;
check('a private key is masked and the text after it stays', !/MIIE|c2Vjb/.test(r) && r.includes('+after'), r);
r = mask(diff('a.js', ["+const head = '-----BEGIN RSA PRIVATE KEY-----';", '+function next(a) {', '+  return a + 1;', '+}']), 'x.diff').text;
check('the first line of a key inside code does not hide the code after it', r.includes('+function next(a) {') && r.includes('+  return a + 1;'), r);
r = mask(diff('a.js', ["+const k = '-----BEGIN PRIVATE KEY-----\\n' +", "+  'MIIEowIBAAKCAQEAabcdefgh\\n' +", "+  '-----END PRIVATE KEY-----';"]), 'x.diff').text;
check('a private key written as strings in code is masked', !r.includes('MIIE'), r);
r = mask(diff('a.pem', [' c2Vjb25kbGluZW9mdGhla2V5', ' -----END RSA PRIVATE KEY-----']), 'x.diff').text;
check('the end of a private key without its first line is masked', !/c2Vjb/.test(r), r);
r = mask(diff('app.config', ['+<setting name="ApiToken" serializeAs="String">', '+  <value>letmein</value>', '+</setting>']), 'x.diff').text;
check('a setting with its value on the next line is masked', !r.includes('letmein'), r);
r = mask(diff('a.cs', ['+var token = "' + S + '";', '+Log(' + S + ');']), 'x.diff').text;
check('a value found once is masked everywhere in the file', !r.includes(S), r);
r = mask(diff('a.sql', ["+UPDATE Settings SET Value = '6f9619ff-8b86-d011-b42d-00c04fc964ff' WHERE Name = 'SyncApiToken'"]), 'x.diff').text;
check('a token that is a GUID is masked', !r.includes('6f9619ff'), r);
d = diff('a.cs', ['+var token = "' + S + '";\r', '+var ok = 1;\r']) + diff('b.cs', ['-x']);
r = mask(d, 'x.diff');
check('the line count, the line ends and the headers stay', r.text.split('\n').length === d.split('\n').length && r.text.includes('****";\r\n') && r.text.includes('+++ b/b.cs'), r.text);
check('a second run finds nothing more', mask(r.text, 'x.diff').text === r.text && mask(r.text, 'x.diff').found.length === 0, JSON.stringify(mask(r.text, 'x.diff').found));
r = mask('## Description\nThe login is admin, password: ' + S + '\n', 'pr.md');
check('a text file that is not a diff (the PR description) is masked too', !r.text.includes(S) && r.found[0].line === 2, r.text);

// ---- the command
const f = path.join(base, 'pr-1.diff');
fs.writeFileSync(f, Buffer.concat([Buffer.from(diff('a.sql', ["-SET @SyncToken = '" + S + "'"])), Buffer.from([0xe9, 0x0a])]));
let c = run(f);
check('the command masks the file and prints the place and the name, never the value', c.code === 0 && /MASKED 1 value/.test(c.out) && /a\.sql:10 \(removed\).*@SyncToken/.test(c.out) && !(c.out + c.err).includes(S) && !fs.readFileSync(f, 'latin1').includes(S), c.out + c.err);
check('bytes that are not UTF-8 are kept and no temporary file is left', fs.readFileSync(f).includes(Buffer.from([0xe9, 0x0a])) && fs.readdirSync(base).length === 1, fs.readdirSync(base).join());
const u = path.join(base, 'pr-2.diff');
fs.writeFileSync(u, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(diff('a.cs', ['+var token = "' + S + '"; // é']), 'utf16le')]));
c = run(u);
check('a UTF-16 file (PowerShell >) is masked and written as UTF-8', c.code === 0 && /\*\*\*\*"; \/\/ é/.test(fs.readFileSync(u, 'utf8')) && !fs.readFileSync(u, 'utf8').includes(S), c.out + c.err);
c = run(path.join(base, 'missing.diff'), f);
check('a missing file is refused with exit 1 and the other file is still done', c.code === 1 && /was not masked/.test(c.err) && /MASKED 0/.test(c.out), c.out + c.err);
const pipe = (input, ...args) => spawnSync(process.execPath, [script, '--stdin', ...args], { input, encoding: 'utf8' });
let p = pipe(diff('a.cs', ['-var token = "' + S + '";', '+var é = 1;']));
check('--stdin: the masked diff goes to the output, the place to stderr, the value nowhere', p.status === 0 && p.stdout.includes('-var token = "****";') && p.stdout.includes('+var é = 1;') && /a\.cs:10 \(removed\)/.test(p.stderr) && !(p.stdout + p.stderr).includes(S), p.stdout + p.stderr);
p = pipe('DB_PASSWORD=letmein\n', '.env');
check('--stdin <path>: the name of the file decides how it is read', p.stdout === 'DB_PASSWORD=****\n', p.stdout + p.stderr);
p = pipe('x\n'.repeat(400000));
check('--stdin: a big text arrives whole', p.stdout.length === 800000, p.stdout.length);
check('no file: usage, exit 2', run().code === 2);
const many = [];
for (let i = 0; i < 40000; i++) many.push('+var item' + i + ' = Build("name", ' + i + '); // token row');
many.push('+' + 'a.b-c_'.repeat(50000), '+' + '"x",'.repeat(50000));
const t0 = Date.now();
mask(diff('big.js', many), 'x.diff');
check('a big diff and very long lines take seconds, not minutes', Date.now() - t0 < 15000, Date.now() - t0 + ' ms');

fs.rmSync(base, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
