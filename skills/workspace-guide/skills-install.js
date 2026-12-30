#!/usr/bin/env node
'use strict';
// Checks, assembles and installs the draft skills and rules of "Understand this project" (no AI, no network).
//   node skills-install.js check    <draft folder> <code folder>
//   node skills-install.js assemble <draft folder> <code folder> --project <name>
//   node skills-install.js install  <draft folder> <code folder> [--topics a,b] [--item CR003]
//   node skills-install.js install-review <draft folder> <code folder>
//             after the user's approval copies <draft folder>/review.md into the registered code folder as REVIEW.md
//             (the team's review checklist): at most 60 lines and 4000 bytes, no secret-looking text, no absolute
//             path. It never overwrites: a REVIEW.md that the team already has is kept as it is.
// A draft folder holds skill-<topic>.md and rules-<topic>.md files written by the project analyst.
//   check:    format and size, that every cited path:line exists in the code folder, no secret-looking text, no absolute path.
//   assemble: writes rules.draft.md and understand-review.md in the draft folder (nothing else).
//   install:  after the user's approval copies the approved drafts into the registered code folder as
//             .claude/skills/<name>/SKILL.md, .Orchestrifly/rules.md and .Orchestrifly/manifest.json. It never overwrites an
//             existing file, refuses links and a code folder that is not registered, and writes nothing else.
// Prints one JSON line.

const fs = require('fs');
const path = require('path');

class Refuse extends Error {}
const refuse = (m) => {
  throw new Refuse(m);
};

const SKILL_LINES = 100;
const SKILL_BYTES = 6000;
const TOTAL_BYTES = 24000;
const RULES_MAX = 6;
const TOPIC_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const EVIDENCE_RE = /([A-Za-z0-9_@.][A-Za-z0-9_@.\-\/]*\.[A-Za-z0-9]+):(\d+)(?:-(\d+))?/g;
const RULE_RE = /^- RULE-[a-z0-9-]+-\d+ (MUST DO|MUST NOT): (.+) \(evidence: (.+); confidence: (seen everywhere|seen in some places)\)$/;
const SECRET_RES = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bsk-[A-Za-z0-9_-]{20,}/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /(password|passwd|secret|api[_-]?key|token|pat)\s*[:=]\s*\S{6,}/i, /AccountKey=|SharedAccessSignature=|Server=.*Password=/i];
const ABSOLUTE_RE = /(^|[\s(`"'])([A-Za-z]:[\\/]|\/(Users|home|var|etc|opt)\/)/;

const key = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const inside = (child, parent) => {
  const c = key(child);
  const p = key(parent);
  return c === p || c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
};
const lstat = (f) => {
  try {
    return fs.lstatSync(f);
  } catch (e) {
    return null;
  }
};
const isPlainFile = (f) => {
  const s = lstat(f);
  return !!s && s.isFile() && !s.isSymbolicLink();
};
const isRealDir = (f) => {
  const s = lstat(f);
  return !!s && s.isDirectory() && !s.isSymbolicLink();
};

function folders(draftArg, codeArg) {
  const draft = path.resolve(draftArg || '');
  const code = path.resolve(codeArg || '');
  if (!draftArg || !isRealDir(draft)) refuse('the draft folder does not exist, is not a folder, or is a link');
  if (!codeArg || !isRealDir(code)) refuse('the code folder does not exist, is not a folder, or is a link');
  return { draft, code };
}

// Every cited path:lines must exist inside the code folder (a plain file, not a link) and the lines must exist.
function checkEvidence(text, code, problems) {
  const noUrls = text.replace(/https?:\/\/\S+/g, ' ');
  let m;
  let count = 0;
  EVIDENCE_RE.lastIndex = 0;
  while ((m = EVIDENCE_RE.exec(noUrls))) {
    const rel = m[1];
    const a = Number(m[2]);
    const b = m[3] ? Number(m[3]) : a;
    count++;
    if (rel.includes('..') || path.isAbsolute(rel)) {
      problems.push('evidence path is not relative: ' + rel);
      continue;
    }
    const f = path.join(code, rel);
    if (!inside(f, code) || !isPlainFile(f)) {
      problems.push('cited file does not exist in the code folder: ' + rel);
      continue;
    }
    let lines = 0;
    try {
      if (fs.statSync(f).size > 4 * 1024 * 1024) continue;
      lines = fs.readFileSync(f, 'utf8').split('\n').length;
    } catch (e) {
      problems.push('cited file cannot be read: ' + rel);
      continue;
    }
    if (a < 1 || b < a || b > lines) problems.push('cited lines do not exist: ' + rel + ':' + a + (m[3] ? '-' + b : '') + ' (the file has ' + lines + ' lines)');
  }
  return count;
}

function textProblems(text, problems) {
  if (SECRET_RES.some((re) => re.test(text))) problems.push('the text looks like it contains a secret');
  if (text.split('\n').some((l) => ABSOLUTE_RE.test(l))) problems.push('the text contains an absolute path');
}

function readDraft(f) {
  if (!isPlainFile(f)) refuse('a draft is not a plain file: ' + path.basename(f));
  return fs.readFileSync(f, 'utf8');
}

function frontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!m) return null;
  const get = (k) => {
    const x = m[1].match(new RegExp('^' + k + ':\\s*(.+)$', 'm'));
    return x ? x[1].trim() : '';
  };
  return { name: get('name'), description: get('description') };
}

function checkSkill(file, code) {
  const problems = [];
  const text = readDraft(file);
  const bytes = Buffer.byteLength(text);
  const lines = text.split('\n').length;
  const fm = frontMatter(text);
  if (!fm) problems.push('the front matter (--- name and description ---) is missing');
  else {
    if (!NAME_RE.test(fm.name)) problems.push('the name must be lower case with hyphens');
    if (!fm.description || fm.description.length > 300) problems.push('the description is missing or longer than 300 characters');
  }
  for (const h of ['## When to use', '## How this project does it']) if (!text.includes(h)) problems.push('the section "' + h.slice(3) + '" is missing');
  if (lines > SKILL_LINES) problems.push('the skill has ' + lines + ' lines (at most ' + SKILL_LINES + ')');
  if (bytes > SKILL_BYTES) problems.push('the skill is ' + bytes + ' bytes (at most ' + SKILL_BYTES + ')');
  textProblems(text, problems);
  const evidence = checkEvidence(text, code, problems);
  if (!evidence) problems.push('the skill cites no file and line as evidence');
  return { name: fm ? fm.name : '', lines, bytes, evidence, problems, text };
}

function checkRules(file, code) {
  const problems = [];
  if (!file || !isPlainFile(file)) return { count: 0, bytes: 0, problems, lines: [] };
  const text = readDraft(file);
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim());
  if (lines.length > RULES_MAX) problems.push('more than ' + RULES_MAX + ' rules');
  lines.forEach((l, i) => {
    if (!RULE_RE.test(l)) problems.push('rule line ' + (i + 1) + ' does not have the form "- RULE-<topic>-NN MUST DO|MUST NOT: ... (evidence: path:lines; confidence: ...)"');
  });
  textProblems(text, problems);
  const evidence = checkEvidence(text, code, problems);
  if (lines.length && !evidence) problems.push('the rules cite no file and line as evidence');
  return { count: lines.length, bytes: Buffer.byteLength(text), problems, lines };
}

function check(draft, code) {
  const names = fs.readdirSync(draft).sort();
  const topics = [];
  let total = 0;
  for (const f of names) {
    const m = /^skill-(.+)\.md$/.exec(f);
    if (!m) continue;
    const topic = m[1];
    if (!TOPIC_RE.test(topic)) {
      topics.push({ topic, ok: false, skill: { problems: ['the topic name is not allowed'] }, rules: { count: 0, problems: [] } });
      continue;
    }
    const skill = checkSkill(path.join(draft, f), code);
    const rules = checkRules(path.join(draft, 'rules-' + topic + '.md'), code);
    total += skill.bytes + rules.bytes;
    topics.push({ topic, ok: !skill.problems.length && !rules.problems.length, skill, rules });
  }
  const problems = [];
  if (!topics.length) problems.push('the draft folder has no skill-<topic>.md file');
  if (total > TOTAL_BYTES) problems.push('all skills and rules together are ' + total + ' bytes (at most ' + TOTAL_BYTES + '); merge or drop topics');
  return { ok: !problems.length && topics.every((t) => t.ok), topics, totalBytes: total, problems };
}

const brief = (c) => ({ ok: c.ok, totalBytes: c.totalBytes, problems: c.problems, topics: c.topics.map((t) => ({ topic: t.topic, ok: t.ok, name: t.skill.name || null, lines: t.skill.lines || null, evidence: t.skill.evidence || 0, rules: t.rules.count, problems: (t.skill.problems || []).concat(t.rules.problems || []) })) });

// All rules of the given topics as numbered lines RULE-001 ...
function renumber(c, topics) {
  const out = [];
  for (const t of c.topics) if (topics.includes(t.topic)) for (const l of t.rules.lines) out.push(l.replace(/^- RULE-[a-z0-9-]+-\d+ /, ''));
  return out.map((l, i) => '- RULE-' + String(i + 1).padStart(3, '0') + ' ' + l);
}

function assemble(draft, code, project) {
  const c = check(draft, code);
  const good = c.topics.filter((t) => t.ok).map((t) => t.topic);
  const rules = renumber(c, good);
  fs.writeFileSync(path.join(draft, 'rules.draft.md'), '# Rules (draft)\n\n' + (rules.length ? rules.join('\n') + '\n' : 'No rules were found that are clearly consistent in the code.\n'));
  const rows = c.topics.map((t) => '| ' + t.topic + ' | ' + (t.ok ? 'passed' : 'FAILED CHECK') + ' | ' + (t.skill.lines || '-') + ' | ' + (t.skill.evidence || 0) + ' | ' + t.rules.count + ' |');
  let review = '# Understand this project - review' + (project ? ' (' + String(project).replace(/[^A-Za-z0-9 ._-]/g, '') + ')' : '') + '\n\n';
  review += 'These drafts are based on a sample of the files and may miss things. Nothing is written into your code folder until you approve.\n\n';
  review += '| Topic | Check | Lines | Evidence | Rules |\n|---|---|---|---|---|\n' + rows.join('\n') + '\n\nAll skills and rules together: ' + c.totalBytes + ' bytes (at most ' + TOTAL_BYTES + ').\n';
  const failed = c.topics.filter((t) => !t.ok);
  if (failed.length) review += '\n## Problems found by the check\n' + failed.map((t) => '- ' + t.topic + ': ' + (t.skill.problems || []).concat(t.rules.problems || []).join('; ')).join('\n') + '\n';
  review += '\n## Rules (draft)\n' + (rules.length ? rules.join('\n') : 'None.') + '\n';
  for (const t of c.topics) if (t.skill.text) review += '\n## Skill: ' + t.topic + '\n\n' + t.skill.text.replace(/\s*$/, '\n');
  fs.writeFileSync(path.join(draft, 'understand-review.md'), review);
  return { ok: c.ok, reviewFile: 'understand-review.md', rulesFile: 'rules.draft.md', passed: good, failed: failed.map((t) => t.topic) };
}

// The code folder must be registered as a code folder of a workspace (found upward from it, or in the registry).
function registeredCodeFolder(code) {
  let ctx = null;
  const realErr = process.stderr.write;
  process.stderr.write = () => true;
  try {
    ctx = require(path.join(__dirname, '..', '..', 'hooks', 'lib')).loadContext(code);
  } catch (e) {
    ctx = null;
  } finally {
    process.stderr.write = realErr;
  }
  if (!ctx) refuse('no Orchestrifly workspace was found for this folder');
  if (!ctx.projects.some((p) => (p.codeFolders || []).some((c) => key(c) === key(code)))) refuse('this folder is not registered as a code folder of a project');
}

function pluginVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '.claude-plugin', 'plugin.json'), 'utf8')).version || 'unknown';
  } catch (e) {
    return 'unknown';
  }
}

function install(draft, code, topicsArg, item) {
  registeredCodeFolder(code);
  const c = check(draft, code);
  const wanted = topicsArg ? String(topicsArg).split(',').map((s) => s.trim()).filter(Boolean) : c.topics.filter((t) => t.ok).map((t) => t.topic);
  if (!wanted.length) refuse('no topic to install');
  for (const w of wanted) {
    const t = c.topics.find((x) => x.topic === w);
    if (!t) refuse('there is no draft for the topic "' + w + '"');
    if (!t.ok) refuse('the draft for the topic "' + w + '" did not pass the check: ' + (t.skill.problems || []).concat(t.rules.problems || []).join('; '));
  }
  const approved = c.topics.filter((t) => wanted.includes(t.topic));
  const names = approved.map((t) => t.skill.name);
  if (new Set(names).size !== names.length) refuse('two drafts have the same skill name');
  const rules = renumber(c, wanted);
  const skillsDir = path.join(code, '.claude', 'skills');
  const botsDir = path.join(code, '.Orchestrifly');
  for (const d of [path.join(code, '.claude'), skillsDir, botsDir]) {
    const s = lstat(d);
    if (s && (!s.isDirectory() || s.isSymbolicLink())) refuse(path.relative(code, d) + ' is not a plain folder (or is a link); nothing was changed');
  }
  const targets = approved.map((t) => ({ file: path.join(skillsDir, t.skill.name, 'SKILL.md'), text: t.skill.text, rel: '.claude/skills/' + t.skill.name + '/SKILL.md' }));
  if (rules.length) targets.push({ file: path.join(botsDir, 'rules.md'), text: '# Project rules (made by Orchestrifly, ' + new Date().toISOString().slice(0, 10) + ')\n\n' + rules.join('\n') + '\n', rel: '.Orchestrifly/rules.md' });
  const manifest = { version: 1, generatedBy: 'Orchestrifly', pluginVersion: pluginVersion(), updated: new Date().toISOString().slice(0, 10), lastItem: /^[A-Za-z0-9-]{1,20}$/.test(item || '') ? item : '', rules: rules.length ? '.Orchestrifly/rules.md' : null, skills: approved.map((t) => ({ name: t.skill.name, path: '.claude/skills/' + t.skill.name + '/SKILL.md' })) };
  targets.push({ file: path.join(botsDir, 'manifest.json'), text: JSON.stringify(manifest, null, 2) + '\n', rel: '.Orchestrifly/manifest.json' });
  for (const t of targets) if (lstat(t.file)) refuse(t.rel + ' already exists; nothing was changed (an existing file is never overwritten)');
  for (const t of targets) {
    fs.mkdirSync(path.dirname(t.file), { recursive: true });
    fs.writeFileSync(t.file, t.text, { flag: 'wx' });
  }
  return { written: targets.map((t) => t.rel), skills: names, rules: rules.length };
}

// The team's review checklist: REVIEW.md at the top of the code folder, never overwritten.
const REVIEW_LINES = 60;
const REVIEW_BYTES = 4000;
function installReview(draft, code) {
  registeredCodeFolder(code);
  const src = path.join(draft, 'review.md');
  if (!lstat(src)) refuse('there is no review.md in the draft folder');
  const text = readDraft(src);
  const problems = [];
  if (!text.trim()) problems.push('review.md is empty');
  if (text.split('\n').length > REVIEW_LINES) problems.push('review.md has more than ' + REVIEW_LINES + ' lines');
  if (Buffer.byteLength(text) > REVIEW_BYTES) problems.push('review.md is larger than ' + REVIEW_BYTES + ' bytes');
  textProblems(text, problems);
  if (problems.length) refuse('review.md did not pass the check: ' + problems.join('; '));
  const target = path.join(code, 'REVIEW.md');
  if (lstat(target)) refuse('REVIEW.md already exists in the code folder; it is kept as it is (an existing file is never overwritten)');
  fs.writeFileSync(target, text, { flag: 'wx' });
  return { written: ['REVIEW.md'] };
}

function main() {
  const argv = process.argv.slice(2);
  const [action, draftArg, codeArg] = argv;
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i > -1 ? argv[i + 1] : undefined;
  };
  if (!['check', 'assemble', 'install', 'install-review'].includes(action)) refuse('usage: skills-install.js check <draft folder> <code folder> | assemble <draft folder> <code folder> --project <name> | install <draft folder> <code folder> [--topics a,b] [--item CR003] | install-review <draft folder> <code folder>');
  const { draft, code } = folders(draftArg, codeArg);
  let result;
  if (action === 'check') result = brief(check(draft, code));
  else if (action === 'assemble') result = assemble(draft, code, opt('--project'));
  else if (action === 'install-review') result = installReview(draft, code);
  else result = install(draft, code, opt('--topics'), opt('--item'));
  process.stdout.write(JSON.stringify(result) + '\n');
}

try {
  main();
} catch (e) {
  process.stderr.write('skills-install: ' + (e instanceof Refuse ? e.message : 'unexpected error, nothing was changed') + '\n');
  process.exit(1);
}
