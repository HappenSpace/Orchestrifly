#!/usr/bin/env node
'use strict';
// SessionStart hook: the "front door". It adds a few short lines to the start of every session so that Claude offers the
// Orchestrifly team when the user's message is software work (a bug, a defect, a change request or an investigation), and
// otherwise leaves normal chat alone. It never blocks, never writes a file and never prints a path or a name.
//   - A workspace is found and front_door is "ask" (the default): the lines that point to the skill front-door, plus one
//     extra line when no project is registered yet, or when the working folder is inside the workspace but in no registered
//     project (the guard blocks changes there, so registering comes first).
//   - front_door is "off" in workspace.json: nothing is printed.
//   - No workspace: one line saying that the plugin is installed but not set up here (offer /orchestrifly:init once, only
//     if the user asks for software work).
// Any error: nothing is printed and the exit code is 0 (a hook problem must never disturb the user).

const { readInput, loadContext, registrationOf, searchUp, defaultWorkspaceFile } = require('./lib');

const READY =
  'Orchestrifly (a team of software-development agents) is active in this workspace. If the user\'s message is software work ' +
  'that needs the full development cycle (a bug, a defect, a change request or new feature, or a question that needs ' +
  'investigation with evidence from the code or data), do NOT start working on it directly: load the skill ' +
  'orchestrifly:front-door with the Skill tool and follow it (it asks the user first and saves nothing before a yes). For ' +
  'anything else (normal chat, explanations, advice, wording, tiny questions) answer as usual and do not mention Orchestrifly. ' +
  'If the user says "just chat" or answers No, stop proposing it for that request.';

const NO_PROJECT =
  ' No project is registered in this workspace yet: if the user asks for software work, first offer to add a project ' +
  '(/orchestrifly:init, "Add a project"); if they decline, do not insist.';

const UNREGISTERED =
  ' The current working folder is not a registered Orchestrifly project, so the safety guard blocks file changes here and the team ' +
  'cannot track work here: if the user asks for software work in it, first offer to register it (/orchestrifly:init, "Add a ' +
  'project"); if they decline, do not insist and do not try to change files here.';

const UNREADABLE =
  ' The Orchestrifly workspace file (workspace.json) cannot be read, so the safety guard is not active in this folder. At the start of your ' +
  'first answer, tell the user this in plain words and that the file needs repair (run /orchestrifly:init to check it).';

const RELAXED =
  ' The safety guard of this workspace is set to relaxed (guard: relaxed in workspace.json), so file changes outside the registered ' +
  'folders are not blocked. At the start of your first answer, tell the user this in one plain sentence.';

const sealChanged = (names) =>
  ' A protected Orchestrifly file was changed outside the plugin since it was last sealed: ' + names + '. At the start of your first ' +
  'answer, tell the user. Do not run any build, test or lint command from the profile until the user has chosen to accept, restore or stop.';

const NOT_REGISTERED_HERE =
  'This folder is not registered in the user\'s default Orchestrifly workspace. Only if the user asks for software work, offer once to add it ' +
  'with /orchestrifly:init ("Add this folder to your Orchestrifly workspace"); otherwise say nothing about it.';

const NOT_SET_UP =
  'Orchestrifly is installed but not set up in this folder. Only if the user asks for software work (a bug, a defect, a change ' +
  'request or an investigation), offer once to set it up with /orchestrifly:init; otherwise say nothing about it.';

// A protected file changed outside the plugin since it was sealed (names only, relative to the Orchestrifly folder).
function sealWarning(ctx) {
  try {
    const seal = require('../skills/workspace-guide/seal');
    const res = seal.doCheck(seal.loadWorkspace(ctx.file));
    if (res.status === 'changed') return sealChanged(res.changed.map((c) => c.file).slice(0, 5).join(', '));
  } catch (e) {
    // a seal problem never disturbs the session
  }
  return '';
}

function main() {
  const input = readInput();
  const cwd = (input && input.cwd) || process.cwd();
  let ctx = null;
  const realWrite = process.stderr.write;
  process.stderr.write = () => true; // the guard warns about an unreadable workspace.json; this hook stays quiet
  try {
    ctx = loadContext(cwd);
  } catch (e) {
    ctx = null;
  } finally {
    process.stderr.write = realWrite;
  }
  let file = null;
  try {
    file = searchUp(cwd);
  } catch (e) {
    file = null;
  }
  let warn = '';
  if (ctx) {
    if (ctx.guard === 'relaxed') warn += RELAXED;
    warn += sealWarning(ctx);
  } else if (file) warn += UNREADABLE;
  let text;
  if (ctx) {
    if (ctx.frontDoor === 'off') {
      if (!warn) return;
      text = warn.trim();
    } else {
      text = READY;
      if (!ctx.projects.length) text += NO_PROJECT;
      else if (registrationOf(cwd, ctx) === 'unregistered') text += UNREGISTERED;
      text += warn;
    }
  } else if (file) {
    text = warn.trim();
  } else {
    text = defaultWorkspaceFile() ? NOT_REGISTERED_HERE : NOT_SET_UP;
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }));
}

try {
  main();
} catch (e) {
  // never disturb the session
}
process.exit(0);
