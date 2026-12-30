#!/usr/bin/env node
'use strict';
// Runs every test file (<folder>/<name>.test.js), a few at a time. Run:  node tests/run-all.js
// Exit code 0 when all pass, 1 when any fails. Needs Node.js and git, nothing to install.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const files = fs
  .readdirSync(__dirname, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => fs.readdirSync(path.join(__dirname, d.name)).map((f) => d.name + '/' + f))
  .filter((f) => f.endsWith('.test.js'))
  .sort();
const queue = files.slice();
let checks = 0;
let bad = 0;

function runNext() {
  const file = queue.shift();
  if (!file) return Promise.resolve();
  return new Promise((done) => {
    const child = spawn(process.execPath, [path.join(__dirname, file)], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      const sum = /(\d+) passed, \d+ failed/.exec(out);
      const ok = code === 0 && !!sum;
      checks += sum ? Number(sum[1]) : 0;
      console.log((ok ? 'ok    ' : 'FAIL  ') + file + (sum ? '  ' + sum[0] : '  stopped without a result'));
      if (!ok) {
        bad += 1;
        const lines = out.split('\n').filter((l) => l.trim() && !l.startsWith('PASS'));
        console.log(lines.slice(0, 40).map((l) => '      ' + l.slice(0, 600)).join('\n'));
      }
      done();
    });
  }).then(runNext);
}

const lanes = Math.max(2, Math.min(6, os.cpus().length));
Promise.all(Array.from({ length: lanes }, runNext)).then(() => {
  console.log('\n' + (files.length - bad) + ' of ' + files.length + ' test files passed (' + checks + ' checks)');
  process.exit(bad ? 1 : 0);
});
