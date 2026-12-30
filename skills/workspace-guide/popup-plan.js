#!/usr/bin/env node
// popup-plan.js: copies a stage file into the popup plan file, so the model does not have to write it out again.
// Usage: node popup-plan.js assemble "<plan file>"
// The plan file holds the header, the READ THIS FIRST box, the four lines, a line "---", and then ONE line:
//   {{STAGE FILE: <full path of the stage file>}}
// The script replaces that line with the complete text of the stage file (nothing is shortened).
// It only writes a plan file inside a "plans" folder, and only reads a stage file that is a .md file.
'use strict';
const fs = require('fs');
const path = require('path');

const MARKER = /^\{\{STAGE FILE: (.+?)\}\}[ \t]*$/gm;

function assemble(planFile) {
  if (!planFile || !path.isAbsolute(planFile)) return { ok: false, message: 'The plan file must be a full path.' };
  const parts = path.resolve(planFile).split(path.sep).map((p) => p.toLowerCase());
  if (!parts.includes('plans')) return { ok: false, message: 'The plan file must be inside a "plans" folder.' };
  if (!fs.existsSync(planFile)) return { ok: false, message: 'The plan file does not exist: ' + planFile };
  const text = fs.readFileSync(planFile, 'utf8');
  const found = [...text.matchAll(MARKER)];
  if (found.length === 0) return { ok: false, message: 'No line {{STAGE FILE: <path>}} in the plan file.' };
  let out = text;
  for (const m of found) {
    const f = m[1].trim();
    if (!path.isAbsolute(f) || !/\.md$/i.test(f)) return { ok: false, message: 'The stage file must be a full path to a .md file: ' + f };
    if (!fs.existsSync(f)) return { ok: false, message: 'The stage file does not exist: ' + f };
    const body = fs.readFileSync(f, 'utf8').replace(/\s+$/, '');
    out = out.split(m[0]).join(body);
  }
  fs.writeFileSync(planFile, out.endsWith('\n') ? out : out + '\n');
  return { ok: true, message: 'OK: copied ' + found.length + ' stage file(s) into the plan file (' + Buffer.byteLength(out) + ' bytes).' };
}

module.exports = { assemble };

if (require.main === module) {
  const [cmd, file] = process.argv.slice(2);
  if (cmd !== 'assemble') {
    console.error('Usage: node popup-plan.js assemble "<plan file>"');
    process.exit(2);
  }
  const r = assemble(file);
  (r.ok ? console.log : console.error)(r.message);
  process.exit(r.ok ? 0 : 1);
}
