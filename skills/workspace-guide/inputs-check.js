#!/usr/bin/env node
'use strict';
// Checks that a stage file's header lists every file of the Required reading list (see the handoff-format skill).
//
//   node inputs-check.js <stage file> <required path> [<required path> ...]
//   a required argument that starts with @ names a text file with one required path per line
//
// Only the "Inputs read" entry in the header (the lines before the first "## " heading) counts. Paths are compared
// without regard to letter case or the difference between \ and /.
// Exit 0: every required path is listed (or the list is empty). Exit 1: one or more are missing (each is printed).
// Exit 2: wrong usage, unreadable file, or the header has no "Inputs read" entry.
// The standard library only.

const fs = require('fs');

const norm = (s) => s.replace(/\\/g, '/').toLowerCase();

function inputsReadEntry(text) {
  const lines = text.split(/\r?\n/);
  const header = [];
  for (let i = 0; i < lines.length; i++) {
    if (i > 0 && /^##\s/.test(lines[i])) break;
    header.push(lines[i]);
  }
  const start = header.findIndex((l) => /^\s*[-*]\s*inputs read\s*:/i.test(l));
  if (start < 0) return null;
  const entry = [header[start]];
  for (let i = start + 1; i < header.length; i++) {
    if (/^\s*[-*]\s*(stage|written by|date|status)\s*:/i.test(header[i])) break;
    entry.push(header[i]);
  }
  return entry.join('\n');
}

function missingPaths(text, required) {
  const entry = inputsReadEntry(text);
  if (entry === null) return null;
  const hay = norm(entry);
  return required.filter((p) => !hay.includes(norm(p)));
}

function main() {
  const [file, ...args] = process.argv.slice(2);
  if (!file) {
    console.error('usage: node inputs-check.js <stage file> <required path> [<required path> ...]');
    process.exit(2);
  }
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    console.error('inputs-check.js: cannot read ' + file);
    process.exit(2);
  }
  const required = [];
  for (const a of args) {
    if (a.startsWith('@')) {
      try {
        for (const l of fs.readFileSync(a.slice(1), 'utf8').split(/\r?\n/)) if (l.trim()) required.push(l.trim());
      } catch (e) {
        console.error('inputs-check.js: cannot read the list ' + a.slice(1));
        process.exit(2);
      }
    } else if (a.trim()) required.push(a.trim());
  }
  const missing = missingPaths(text, required);
  if (missing === null) {
    console.error('inputs-check.js: the header of ' + file + ' has no "Inputs read" entry');
    process.exit(2);
  }
  if (missing.length) {
    for (const m of missing) console.log('MISSING: ' + m);
    process.exit(1);
  }
  console.log('PASS: all ' + required.length + ' required file(s) are listed under "Inputs read"');
}

main();
