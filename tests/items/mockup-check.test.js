'use strict';
// Tests for skills/workspace-guide/mockup-check.js (the Design lane's mock-up check).  Run:  node tests/items/mockup-check.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, '..', '..', 'skills', 'workspace-guide', 'mockup-check.js');
const base = fs.mkdtempSync(path.join(process.env.ORCHESTRIFLY_TEST_TMP || os.tmpdir(), 'Orchestrifly-mockup-'));
let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + String(detail || '').slice(0, 400)));
}
const run = (file) => {
  const r = spawnSync('node', [script, file], { encoding: 'utf8' });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch (e) {
    json = null;
  }
  return { code: r.status, json, err: r.stderr };
};
const put = (name, text) => {
  const f = path.join(base, name);
  fs.writeFileSync(f, text);
  return f;
};
const PAGE = (body) => '<!doctype html><html><head><meta charset="utf-8"><title>Mock-up</title><style>body{font-family:sans-serif;color:#222}.card{border:1px solid #ccc;padding:8px;background:url(#x)}</style></head><body><section id="login"><h1>Log in</h1><a href="#welcome">Create an account</a>' + (body || '') + '</section></body></html>';

let r = run(put('good.html', PAGE('<button>Log in</button>')));
check('a plain page with inline CSS and an anchor link passes', r.code === 0 && r.json.ok === true && r.json.problems.length === 0, JSON.stringify(r));

const bad = [
  ['a script tag', '<script>alert(1)</script>'],
  ['an event attribute', '<button onclick="x()">Go</button>'],
  ['an iframe', '<iframe src="#a"></iframe>'],
  ['an embed', '<embed src="#a">'],
  ['a link tag', '<link rel="stylesheet" href="a.css">'],
  ['a meta refresh', '<meta http-equiv="refresh" content="0;url=#a">'],
  ['a form with an action', '<form action="#a"><input></form>'],
  ['an https link', '<a href="https://example.invalid/x">x</a>'],
  ['a protocol-less link', '<img src="//example.invalid/a.png">'],
  ['a javascript link', '<a href="javascript:void(0)">x</a>'],
  ['a data link', '<img src="data:text/html;base64,AAAA">'],
  ['a file link', '<img src="file:///c:/x.png">'],
  ['a CSS url to the outside', '<div style="background:url(https://example.invalid/a.png)"></div>'],
  ['a CSS import', '<style>@import "a.css";</style>'],
  ['a secret-like text', '<p>api_key = abcdef123456</p>'],
  ['a CSS expression', '<div style="width:expression(alert(1))"></div>'],
];
for (const [what, body] of bad) {
  r = run(put('bad.html', PAGE(body)));
  check('a page with ' + what + ' is reported', r.code === 0 && r.json && r.json.ok === false && r.json.problems.length >= 1, JSON.stringify(r));
}

r = run(put('big.html', PAGE('<p>' + 'x'.repeat(210 * 1024) + '</p>')));
check('a file over 200 KB is reported', r.code === 0 && r.json && r.json.ok === false && /larger than 200 KB/.test(r.json.problems.join(' ')), JSON.stringify(r).slice(0, 300));

r = run(path.join(base, 'missing.html'));
check('a missing file is refused', r.code === 1 && /does not exist/.test(r.err), JSON.stringify(r));
r = run(put('mockup.txt', PAGE('')));
check('a file that is not .html is refused', r.code === 1 && /\.html/.test(r.err), JSON.stringify(r));
let linked = false;
try {
  fs.symlinkSync(path.join(base, 'good.html'), path.join(base, 'link.html'));
  linked = true;
} catch (e) {
  linked = false; // symbolic links need a privilege on some systems
}
if (linked) {
  r = run(path.join(base, 'link.html'));
  check('a symbolic link is refused', r.code === 1 && /not a plain file/.test(r.err), JSON.stringify(r));
} else {
  console.log('SKIP a symbolic link is refused (this computer cannot create symbolic links without a privilege)');
}
r = spawnSync('node', [script], { encoding: 'utf8' });
check('no argument gives the usage line', r.status === 1 && /usage/.test(r.stderr), r.stderr);
const before = fs.readdirSync(base).sort().join(',');
run(path.join(base, 'good.html'));
check('the check writes nothing', fs.readdirSync(base).sort().join(',') === before);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
try {
  fs.rmSync(base, { recursive: true, force: true });
} catch (e) {
  // leave the folder if it cannot be removed
}
process.exit(failed ? 1 : 0);
