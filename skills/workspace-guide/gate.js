#!/usr/bin/env node
'use strict';
// The build and test gate as a script (no AI): it runs the commands of the project profile, exactly as written, in the
// code folders, and writes 04a-build-gate.md. The verdict comes only from exit codes.
//
//   node gate.js run "<item folder>" --profile "<project-profile.md>" [--folders "<name>,<name>"] [--timeout <seconds>]
//                    [--budget <seconds>] [--fresh]
//
//   --folders  the code folders of the profile to run (their code_folder names); default: all of them
//   --timeout  the limit for ONE command (default 540 seconds); a command over the limit is stopped and counts as failed
//   --budget   the time one call may use before it stops between two commands (default 480 seconds). The call then
//              saves what is done and exits 3 ("MORE"): run the same call again and it goes on with the next command.
//   --fresh    forget saved progress and start from the first command
//
//   node gate.js record "<item folder>" --result passed|failed [--note "<text>"]
//   For the choice "I build and test myself" (skill stage-gate): the user built and tested outside the plugin and gave
//   the result. It writes 04a-build-gate.md with "Run by: the CEO", the date, the result and the note (secret-looking
//   values masked); it runs no command. Exit 0 for passed, 1 for failed, 2 for wrong usage.
//
// Exit codes: 0 PASS (every configured command exited 0), 1 FAIL, 2 wrong usage or unreadable profile, 3 MORE (run again).
// It never retries a command, never edits code, and writes only 04a-build-gate.md and its progress file in the item folder.
// The commands must be approved first (seal.js commands); this script does not check that.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const maskSecrets = require('../pr-review/mask-secrets').mask;

const KEYS = ['build', 'test', 'integration_test', 'lint', 'scan', 'quality_tools', 'a11y_check', 'perf_check'];
const REPORT = '04a-build-gate.md';
const STATE = '04a-build-gate.progress.json';
const TAIL_LINES = 25;

function usage(msg) {
  if (msg) console.error('gate: ' + msg);
  console.error('usage: node gate.js run "<item folder>" --profile "<project-profile.md>" [--folders "a,b"] [--timeout <s>] [--budget <s>] [--fresh]');
  console.error('       node gate.js record "<item folder>" --result passed|failed [--note "<text>"]');
  process.exit(2);
}

// The code_folder blocks of a profile: name, path, and the configured and not configured checks, in the profile's order.
function readProfile(text) {
  const blocks = [];
  let cur = null;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const cf = /^code_folder:\s*(.+)$/.exec(line);
    if (cf) {
      cur = { name: cf[1].trim(), path: '', commands: [], missing: [] };
      blocks.push(cur);
      continue;
    }
    if (line && !/^\s/.test(line)) {
      cur = null;
      continue;
    }
    if (!cur) continue;
    const m = /^\s+([a-z_]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    const value = m[2].trim();
    if (m[1] === 'path') cur.path = value;
    if (!KEYS.includes(m[1])) continue;
    if (!value || /^NOT CONFIGURED/i.test(value) || /^<.*>$/.test(value)) cur.missing.push(m[1]);
    else cur.commands.push({ key: m[1], value });
  }
  for (const b of blocks) for (const k of KEYS) if (!b.commands.some((c) => c.key === k) && !b.missing.includes(k)) b.missing.push(k);
  return blocks;
}

// Secrets must not reach the report: the rules of the PR review, then every value after a secret-looking name.
const mask = (s) => maskSecrets(s, 'output').text.replace(/((?:password|passwd|secret|token|api[_-]?key|access[_-]?key|connectionstring)["']?\s*[:=]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***');
function tail(text) {
  // masked before it is cut, so that a key over several lines is seen whole
  const lines = mask(String(text || '').replace(/\r\n/g, '\n')).split('\n').filter((l) => l.trim() !== '');
  return lines.slice(-TAIL_LINES).join('\n');
}

let bashOk = null;
function hasBash() {
  if (bashOk === null) {
    const r = spawnSync('bash', ['-c', 'exit 0'], { encoding: 'utf8' });
    bashOk = !r.error && r.status === 0;
  }
  return bashOk;
}
// Stops the command and everything it started (a shell alone would leave the build or test process running).
function killTree(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    else process.kill(-child.pid, 'SIGKILL');
  } catch (e) {
    try {
      child.kill('SIGKILL');
    } catch (e2) {
      /* already gone */
    }
  }
}
function runCommand(cmd, cwd, timeoutMs) {
  return new Promise((resolve) => {
    const opts = { cwd, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] };
    const started = Date.now();
    const child = hasBash() ? spawn('bash', ['-c', cmd], opts) : spawn(cmd, Object.assign({ shell: true }, opts));
    let out = '';
    let timedOut = false;
    let done = false;
    const keep = (d) => {
      out += d.toString('utf8');
      if (out.length > 400000) out = out.slice(-200000); // only the last lines are reported
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    const finish = (exit, extra) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ exit: timedOut ? null : exit, timedOut, seconds: Math.round((Date.now() - started) / 100) / 10, tail: tail(out + (extra ? '\n' + extra : '')) });
    };
    child.on('error', (e) => finish(null, e.message));
    child.on('close', (code) => finish(code, ''));
  });
}
function git(cwd, args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

function report(itemFolder, profileFile, plan, results, shellName) {
  const failed = results.filter((r) => r.status !== 'pass');
  const verdict = failed.length ? 'FAIL' : 'PASS';
  const L = [];
  L.push('# Build and test gate - ' + path.basename(itemFolder), '');
  L.push('- Stage: Build/test gate', '- Written by: gate.js (a script; the verdict comes only from exit codes)', '- Date: ' + new Date().toISOString().replace('T', ' ').slice(0, 16));
  L.push('- Inputs read: ' + profileFile, '- Status: ready for CEO approval', '');
  L.push('## Verdict', verdict + (failed.length ? ': ' + failed.length + ' of ' + results.length + ' checks failed' : ': all ' + results.length + ' configured checks exited 0'), '');
  L.push('## Environment', '| Code folder | Path | Branch | HEAD | Uncommitted files |', '|---|---|---|---|---|');
  for (const b of plan) {
    const isGit = fs.existsSync(b.path) && git(b.path, ['rev-parse', '--is-inside-work-tree']) === 'true';
    const st = isGit ? git(b.path, ['status', '--short']) || '' : '';
    L.push(`| ${b.name} | ${b.path} | ${isGit ? git(b.path, ['branch', '--show-current']) || '(detached)' : 'without git'} | ${isGit ? git(b.path, ['log', '-1', '--format=%h']) || '-' : '-'} | ${isGit ? st.split('\n').filter(Boolean).length : '-'} |`);
  }
  L.push('', 'Shell: ' + shellName + '. Node ' + process.version + '.', '');
  L.push('## Results', '| Code folder | Check | Command | Exit code | Seconds | Status |', '|---|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.folder} | ${r.key} | \`${mask(r.command).replace(/\|/g, '\\|')}\` | ${r.exit === null ? '-' : r.exit} | ${r.seconds} | ${r.status.toUpperCase()} |`);
  L.push('', '## Failures');
  if (!failed.length) L.push('- (none)');
  for (const r of failed) L.push(`### ${r.folder}: ${r.key} (${r.status === 'timeout' ? 'stopped after the time limit' : 'exit code ' + r.exit})`, '```', r.tail || '(no output)', '```');
  L.push('', '## Output of the checks that passed (last lines)');
  for (const r of results.filter((x) => x.status === 'pass')) L.push(`### ${r.folder}: ${r.key}`, '```', r.tail || '(no output)', '```');
  L.push('', '## NOT CONFIGURED checks');
  const nc = plan.filter((b) => b.missing.length).map((b) => `- ${b.name}: ${b.missing.join(', ')}`);
  L.push(...(nc.length ? nc : ['- (none)']));
  L.push('', '## Open questions', '- (none)', '', '## Unverified');
  L.push('- Test counts are not parsed: read them in the output lines above.', '- Whether a failure existed before this change was not checked.', '');
  L.push('## Summary', `- Verdict: ${verdict}.`, `- ${results.length} checks run in ${plan.length} code folder${plan.length === 1 ? '' : 's'}; ${failed.length} failed.`);
  L.push(`- NOT CONFIGURED: ${nc.length ? plan.filter((b) => b.missing.length).map((b) => b.name + ' (' + b.missing.length + ')').join(', ') : 'none'}.`, '- No command was run twice.', '- Ready for CEO approval.', '');
  fs.writeFileSync(path.join(itemFolder, REPORT), L.join('\n'));
  return verdict;
}

// The choice "I build and test myself": the CEO's own result, recorded as the gate file (no command is run)
function record(itemArg, rest) {
  let result = '';
  let note = '';
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--result' && /^(passed|failed)$/.test(rest[i + 1] || '')) result = rest[++i];
    else if (rest[i] === '--note' && rest[i + 1] !== undefined) note = rest[++i];
    else usage('unknown argument: ' + rest[i]);
  }
  if (!result) usage('record needs --result passed or --result failed');
  const itemFolder = path.resolve(itemArg);
  if (!fs.existsSync(itemFolder) || !fs.statSync(itemFolder).isDirectory()) usage('item folder not found: ' + itemFolder);
  const verdict = result === 'passed' ? 'PASS' : 'FAIL';
  const clean = mask(note.replace(/\r/g, '')).trim();
  const L = ['# Build and test gate - ' + path.basename(itemFolder), ''];
  L.push('- Stage: Build/test gate', '- Written by: gate.js record (the CEO built and tested outside the plugin and gave the result)', '- Run by: the CEO', '- Date: ' + new Date().toISOString().replace('T', ' ').slice(0, 16));
  L.push('- Inputs read: the CEO\'s answer in the chat', '- Status: ready for CEO approval', '');
  L.push('## Verdict', verdict + ': ' + (verdict === 'PASS' ? 'the CEO reports that the build and the tests passed' : 'the CEO reports that the build or the tests failed'), '');
  L.push('## What was run', '- Not by the plugin. The CEO built and tested the code their own way; the plugin ran no command and did not see the output.', '');
  L.push('## The CEO\'s note', clean ? '```\n' + clean + '\n```' : '- (none)', '');
  L.push('## Unverified', '- Which commands were run, on which code version, and their output: only the CEO knows them.', '');
  L.push('## Summary', '- Verdict: ' + verdict + ' (reported by the CEO).', '- No command was run by the plugin.', '- Ready for CEO approval.', '');
  fs.writeFileSync(path.join(itemFolder, REPORT), L.join('\n'));
  console.log(verdict + ': recorded as reported by the CEO; report: ' + path.join(itemFolder, REPORT));
  process.exit(verdict === 'PASS' ? 0 : 1);
}

async function main(argv) {
  const [action, itemArg, ...rest] = argv;
  if (action === 'record' && itemArg) return record(itemArg, rest);
  if (action !== 'run' || !itemArg) usage();
  let profileFile = '';
  let folders = null;
  let timeout = 540;
  let budget = 480;
  let fresh = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--profile' && rest[i + 1]) profileFile = rest[++i];
    else if (rest[i] === '--folders' && rest[i + 1]) folders = rest[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (rest[i] === '--timeout' && /^\d+$/.test(rest[i + 1] || '')) timeout = Number(rest[++i]);
    else if (rest[i] === '--budget' && /^\d+$/.test(rest[i + 1] || '')) budget = Number(rest[++i]);
    else if (rest[i] === '--fresh') fresh = true;
    else usage('unknown argument: ' + rest[i]);
  }
  const itemFolder = path.resolve(itemArg);
  if (!fs.existsSync(itemFolder) || !fs.statSync(itemFolder).isDirectory()) usage('item folder not found: ' + itemFolder);
  if (!profileFile || !fs.existsSync(profileFile)) usage('profile not found: ' + (profileFile || '(missing --profile)'));
  let plan = readProfile(fs.readFileSync(profileFile, 'utf8'));
  if (folders) {
    const unknown = folders.filter((n) => !plan.some((b) => b.name === n));
    if (unknown.length) usage('not a code_folder of the profile: ' + unknown.join(', '));
    plan = plan.filter((b) => folders.includes(b.name));
  }
  if (!plan.length) usage('the profile has no code_folder block');
  const todo = [];
  for (const b of plan) for (const c of b.commands) todo.push({ folder: b.name, cwd: b.path, key: c.key, command: c.value });
  const id = crypto.createHash('sha256').update(JSON.stringify(todo)).digest('hex');
  const stateFile = path.join(itemFolder, STATE);
  let results = [];
  if (!fresh && fs.existsSync(stateFile)) {
    try {
      const s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (s.id === id && Array.isArray(s.results)) results = s.results;
    } catch (e) {
      results = [];
    }
  }
  const started = Date.now();
  let ran = 0;
  // Order inside one code folder: the build alone first, then the tests (one after another) at the same time as the
  // lint, scan and other checks. Folders run one after another. Results are kept by position, so a saved run resumes.
  const slots = results.slice();
  while (slots.length < todo.length) slots.push(null);
  const runOne = async (i) => {
    const t = todo[i];
    let r;
    if (!t.cwd || !fs.existsSync(t.cwd)) r = { exit: null, timedOut: false, seconds: 0, tail: 'code folder not found: ' + (t.cwd || '(no path in the profile)') };
    else r = await runCommand(t.command, t.cwd, timeout * 1000);
    slots[i] = { folder: t.folder, key: t.key, command: t.command, exit: r.exit, seconds: r.seconds, status: r.timedOut ? 'timeout' : r.exit === 0 ? 'pass' : 'fail', tail: r.tail };
    fs.writeFileSync(stateFile, JSON.stringify({ id, results: slots }, null, 1));
    ran++;
    console.log(`${slots[i].status.toUpperCase()} ${t.folder} ${t.key} (${r.seconds}s)`);
  };
  const SERIAL = ['test', 'integration_test', 'perf_check'];
  const groups = [];
  for (const name of [...new Set(todo.map((t) => t.folder))]) {
    const idx = todo.map((t, i) => (t.folder === name ? i : -1)).filter((i) => i >= 0);
    const builds = idx.filter((i) => todo[i].key === 'build');
    const serial = idx.filter((i) => SERIAL.includes(todo[i].key));
    const others = idx.filter((i) => todo[i].key !== 'build' && !SERIAL.includes(todo[i].key));
    for (const i of builds) groups.push([[i]]);
    groups.push([serial, ...others.map((i) => [i])].filter((l) => l.length));
  }
  for (const group of groups) {
    const pending = group.map((lane) => lane.filter((i) => !slots[i])).filter((l) => l.length);
    if (!pending.length) continue;
    // the budget is used up before the next group (and this call ran at least one): save and ask for another call
    if ((Date.now() - started) / 1000 >= budget && ran > 0) {
      fs.writeFileSync(stateFile, JSON.stringify({ id, results: slots }, null, 1));
      console.log(`MORE: ${slots.filter(Boolean).length} of ${todo.length} commands done; run the same call again`);
      process.exit(3);
    }
    await Promise.all(pending.map(async (lane) => { for (const i of lane) await runOne(i); }));
  }
  results = slots;
  const verdict = report(itemFolder, profileFile, plan, results, hasBash() ? 'bash' : 'the default shell');
  if (fs.existsSync(stateFile)) fs.unlinkSync(stateFile);
  console.log(`${verdict}: ${results.filter((r) => r.status !== 'pass').length} of ${results.length} checks failed; report: ${path.join(itemFolder, REPORT)}`);
  process.exit(verdict === 'PASS' ? 0 : 1);
}

if (require.main === module)
  main(process.argv.slice(2)).catch((e) => {
    console.error('gate: ' + (e && e.message ? e.message : e));
    process.exit(2);
  });
module.exports = { readProfile, mask };
