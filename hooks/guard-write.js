'use strict';
// PreToolUse hook for Edit and Write. In a workspace with a profile it blocks writes to files that
// usually hold secrets, to .git folders, to the SDLC profiles, to do_not_touch paths (unless the CEO
// approved an exception for that one file), and (guard "strict") to anything outside the project folders,
// the Orchestrifly folder and temp. In snapshot mode it keeps a copy of a file before its first edit.
// Does nothing when no workspace can be found. Exit code 2 = blocked.
// Any unexpected error is reported on stderr and does NOT block.

const { readInput, loadContext, pathBlockReason, resolveTarget, baselineCopy, block } = require('./lib');

function main() {
  const input = readInput();
  if (!input) return;
  const ti = input.tool_input || {};
  const filePath = ti.file_path || ti.path || ti.notebook_path;
  if (typeof filePath !== 'string') return;
  const cwd = input.cwd || process.cwd();

  const ctx = loadContext(cwd);
  if (!ctx) return; // not in an Orchestrifly workspace: do nothing

  const abs = resolveTarget(cwd, filePath);
  const reason = pathBlockReason(abs, ctx);
  if (reason) block(reason);
  baselineCopy(abs, ctx);
}

try {
  main();
} catch (e) {
  process.stderr.write('Orchestrifly guard: unexpected error, not blocking (' + e.message + ')\n');
}
