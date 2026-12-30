'use strict';
// PreToolUse hook for Bash and PowerShell, with the same checks for both. Blocks risky git and pull-request commands,
// deleting or changing protected files, printing secret files and tokens, and commits that contain secret-looking text.
// hooks/shell.js reads the command line into its commands. Best effort: what a script or a program does inside is not seen.
// Does nothing when the project has no project-profile.md.
// Exit code 2 = blocked. Any unexpected error is reported on stderr and does NOT block.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { readInput, loadContext, allProtectedBranches, currentBranch, pathBlockReason, secretFileReason, wholeFolderReason, resolveTarget, isInTemp, block } = require('./lib');
const { parse, nameOf } = require('./shell');

const IGNORED_TARGETS = new Set(['/dev/null', '/dev/stdin', '/dev/stdout', '/dev/stderr', '/dev/tty', 'nul', 'nul:', '$null', '-', 'con']);

// Pull request commands that post, change or close. Reading a pull request and creating one
// (Release, only on the CEO's words) stay allowed.
const PR_WRITE = {
  gh: new Set(['comment', 'review', 'edit', 'close', 'reopen', 'ready']),
  az: new Set(['update', 'set-vote']),
  glab: new Set(['note', 'approve', 'revoke', 'update', 'close', 'reopen', 'merge']),
};
const ACLI_READS = ['jira auth status', 'jira auth login', 'jira auth logout', 'jira auth switch', 'jira workitem view', 'jira workitem search', 'jira workitem attachment list', 'jira workitem comment list', 'jira workitem link list', 'jira project view', 'jira project list'];
const PR_MESSAGE = 'posting on, changing or closing a pull request is the CEO\'s job; the plugin only reads it. Copy what you want to post yourself.';
const TOKEN_MESSAGE = 'printing a sign-in token is not allowed; the tools use the user\'s own sign-in without showing it.';
// gh and glab send a POST when fields are given without a method
function isWriteApi(tokens) {
  const method = tokens.some((x) => /^(-X|--method)/i.test(x));
  if (!method && tokens.some((x) => /^(-f|-F|--field|--raw-field|--input)(=|$)/.test(x))) return true;
  return tokens.some((x, k) => /^(-X|--method)$/i.test(x) && /^(post|patch|put|delete)$/i.test(tokens[k + 1] || '')) || tokens.some((x) => /^(-X|--method=)(post|patch|put|delete)$/i.test(x));
}

// Commands that fetch a file or a page from the internet. Agents never download anything by themselves: the user
// downloads what is missing. Best effort (a script or a program that downloads inside is not seen here).
const DOWNLOADERS = new Set(['curl', 'wget', 'invoke-webrequest', 'iwr', 'invoke-restmethod', 'irm', 'start-bitstransfer', 'bitsadmin']);
// A call to a program on this computer (localhost) is a test of the own work, not a download.
const LOCAL = /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])(?::[^\/@\s]*)?(?:[\/?#]|$)/i;
function isDownload(name, tokens) {
  if (DOWNLOADERS.has(name)) {
    if (tokens.length === 2 && /^(--version|-V|--help|-h)$/.test(tokens[1])) return false;
    const urls = tokens.slice(1).filter((t) => /^[a-z][\w+.-]*:\/\//i.test(t) || LOCAL.test(t));
    // an address without http:// in front, that is not the value of an option
    const VALUE = /^(-[a-zA-Z]*[odHXmwAubcFeTD]|--(output|data[\w-]*|header|request|max-time|write-out|user[\w-]*|cookie[\w-]*|form|connect-timeout|retry[\w-]*|upload-file|json|dump-header|cacert|cert|key))$/;
    if (/^(curl|wget)$/.test(name) && tokens.some((t, i) => i > 0 && /^[\w-]+(\.[\w-]+)+(?=[:/?#]|$)/.test(t) && !LOCAL.test(t) && !VALUE.test(tokens[i - 1]))) return true;
    if (name === 'wget' && tokens.some((t) => /^(-[a-zA-Z]*i|--input-file)/.test(t))) return true;
    const proxy = tokens.some((t) => /^(-x|--proxy|--preproxy|--connect-to|--resolve|-K|--config|-proxy|-L|--location|--location-trusted)/.test(t) || /^-[a-zA-Z]*[LxK]/.test(t) && !/^-X/.test(t));
    return !urls.length || proxy || !urls.every((u) => LOCAL.test(u));
  }
  if (name === 'certutil' && tokens.some((t) => /^-urlcache$/i.test(t))) return true;
  return name === 'gh' && tokens[1] === 'release' && tokens[2] === 'download';
}

const PATH_FLAG = /^-(path|filepath|literalpath|lp|pspath)$/i;
// PowerShell options with a value that is not a file to change
const VALUE_FLAG = /^-(itemtype|type|value|encoding|include|exclude|filter|stream|erroraction|ea|warningaction|delimiter|inputobject|pattern|totalcount|head|tail|first|last|readcount|width|name|credential)$/i;
const COPY = new Set(['cp', 'copy', 'copy-item', 'cpi', 'install']);
const MOVE = new Set(['mv', 'move', 'move-item', 'mi', 'ren', 'rename', 'rename-item', 'rni']);
const DELETE = new Set(['rm', 'del', 'erase', 'rmdir', 'rd', 'ri', 'remove-item', 'unlink', 'shred']);
const PS_WRITE = new Set(['set-content', 'add-content', 'clear-content', 'out-file', 'new-item', 'tee-object', 'export-csv']);
const PS_WRITE_SHORT = new Set(['sc', 'ac', 'clc', 'ni', 'epcsv']); // in Bash these are other programs
const READ = new Set(['cat', 'less', 'more', 'head', 'tail', 'type', 'gc', 'get-content', 'bat', 'strings', 'xxd', 'od', 'nl', 'tac', 'base64', 'awk', 'sed', 'cut', 'sort']);
const SEARCH = new Set(['grep', 'egrep', 'fgrep', 'rg', 'findstr', 'select-string', 'sls', 'awk', 'sed']); // the first word is a pattern

// the files named in a command: the values of -Path and the words that are not options
function filesOf(tokens) {
  const named = [];
  const free = [];
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    if (PATH_FLAG.test(t)) {
      while (tokens[i + 1] && !tokens[i + 1].startsWith('-')) named.push(tokens[++i]);
    } else if (VALUE_FLAG.test(t)) i++;
    else if (!t.startsWith('-') || t === '-') free.push(t);
  }
  return { named, free, all: named.concat(free) };
}

// [IO.File]::WriteAllText("path", ...) and the like in PowerShell: the first two values, a copy or a move has two paths
function dotNetPaths(words) {
  const out = [];
  for (const m of words.join(' ').matchAll(/\[(?:System\.)?IO\.(?:File|Directory)\]::(?:Write|Append|Delete|Move|Copy|Create|Replace|Open(?!Read|Text))(\w*)\(([^)]*)/gi)) {
    const args = [...m[2].matchAll(/"([^"]*)"|'([^']*)'|([^\s,"']+)/g)].map((x) => x[1] || x[2] || x[3] || '');
    out.push(...args.slice(0, /::(?:Move|Copy|Replace)/i.test(m[0]) ? 2 : 1));
  }
  return out;
}

// What a command writes to and what it deletes
function changesOf(name, c) {
  const tokens = c.words;
  const write = c.redirects.slice();
  const remove = [];
  const moved = [];
  const f = filesOf(tokens);
  const after = (re) => tokens.filter((t, i) => i > 0 && re.test(tokens[i - 1]));
  if (COPY.has(name) || MOVE.has(name)) {
    const dest = after(/^-(destination|newname)$/i);
    const all = f.all.filter((x) => !dest.includes(x));
    if (dest.length) write.push(...dest);
    else if (all.length > 1) write.push(all.pop());
    else if (all.length && COPY.has(name)) write.push(all[0]);
    if (MOVE.has(name)) moved.push(...all);
    // Rename-Item gives only the new name: it stays in the folder of the file
    if (/^(ren|rename|rename-item|rni)$/.test(name) && write.length) write.push(path.join(path.dirname(all[0] || '.'), path.basename(write.pop())));
  }
  if (c.ps) write.push(...dotNetPaths(tokens));
  if (name === 'tee' || name === 'truncate' || name === 'touch') write.push(...f.free);
  if (PS_WRITE.has(name) || (c.ps && PS_WRITE_SHORT.has(name))) write.push(...(f.named.length ? f.named : f.free.slice(0, 1)));
  if (DELETE.has(name)) remove.push(...f.all.filter((x) => !/^\/[a-z]$/i.test(x) || !/^(del|erase|rd|rmdir)$/.test(name)));
  if ((name === 'sed' && tokens.some((t) => /^(-[a-zA-Z]*i|--in-place)/.test(t))) || (name === 'perl' && tokens.some((t) => /^-[a-z]*i/.test(t)))) {
    const script = tokens.some((t) => /^(-[a-zA-Z]*e|--expression|-f|--file)/.test(t)) ? after(/^(-[a-zA-Z]*e|--expression|-f|--file)$/) : f.free.slice(0, 1);
    write.push(...f.free.filter((x) => !script.includes(x)));
  }
  if (name === 'find' && (tokens.includes('-delete') || tokens.some((t, i) => /^-exec(dir)?$/.test(t) && DELETE.has(nameOf(tokens[i + 1]))))) {
    const stop = tokens.findIndex((t, i) => i > 0 && t.startsWith('-'));
    // with a filter it deletes some files, without one the folder
    if (!tokens.some((t) => /^-(i?name|i?path|i?regex|newer|mtime|size|empty)/.test(t))) remove.push(...tokens.slice(1, stop));
  }
  if (name === 'curl' || name === 'wget') write.push(...after(/^(-o|--output|-O|--output-document)$/).filter((x) => !(name === 'curl' && tokens[tokens.indexOf(x) - 1] === '-O')));
  if (/^(iwr|invoke-webrequest|irm|invoke-restmethod)$/.test(name)) write.push(...after(/^-outfile$/i));
  if (name === 'dd') tokens.forEach((t) => /^of=/.test(t) && write.push(t.slice(3)));
  const real = (x) => x && !IGNORED_TARGETS.has(x.toLowerCase());
  return { write: write.filter(real), remove: remove.filter(real), moved: moved.filter(real) };
}

// The words of a command with the variables that are known: set earlier in the same command line, or in the environment
function expand(text, scope, ps) {
  return text.replace(/\$env:(\w+)|\$\{(\w+)\}|\$(\w+)/gi, (all, e, a, b) => {
    const n = e || a || b;
    for (let s = scope; s && !e; s = s.parent) if (s.vars && n.toLowerCase() in s.vars) return s.vars[n.toLowerCase()];
    return /^(home|userprofile)$/i.test(n) ? all : (e || (!ps && n !== '_')) && process.env[n] ? process.env[n] : all; // in PowerShell only $env:NAME is the environment
  });
}
// a place that only the shell knows: $x/file with an unknown x
const unknown = (t) => /\$(?!\{?(?:HOME|USERPROFILE)\b|env:)/i.test(t) || /%\w+%/.test(t.replace(/%USERPROFILE%/i, ''));
// Why this place may not be written, or null. Of an unknown place only the name can be judged.
function placeReason(target, cwd, ctx) {
  if (!unknown(target)) return pathBlockReason(resolveTarget(cwd, target), ctx);
  const t = target.replace(/\\/g, '/');
  return /\/\.git(\/|$)/.test(t) ? 'a .git folder must not be edited by agents.' : secretFileReason(path.basename(t));
}

// "git show <commit>:<settings file>" that is printed as it is, without the masking script behind it
const SETTINGS = /^(appsettings[^/]*\.json|web(\.[^/]*)?\.config|app\.config|local\.settings\.json|application[^/]*\.(properties|ya?ml))$/i;
function printsSettings(c, sub, args) {
  if (sub !== 'show' || c.redirects.length) return null;
  const hit = args.map((a) => (/^[^:]*:(.+)$/.exec(a) || [])[1]).filter(Boolean).map((f) => path.basename(f)).find((f) => SETTINGS.test(f) || secretFileReason(f));
  for (let n = c.next; hit && n; n = n.next) if (n.words.some((w) => /mask-secrets\.js$/.test(w)) || n.redirects.length) return null;
  return hit || null;
}

// A file that usually holds secrets and that this command would print
function printsSecretFile(name, c) {
  const f = filesOf(c.words);
  let files = c.inputs.slice();
  if (SEARCH.has(name)) files.push(...f.named, ...(c.words.some((t) => /^(-e|-f|--regexp|--file|--expression|-pattern)$/i.test(t)) ? f.free : f.free.slice(1)));
  else if (READ.has(name)) files.push(...f.all);
  else if (!READ.has(name)) files = [];
  return files.find((x) => secretFileReason(path.basename(x.replace(/\\/g, '/'))));
}

// Secret-looking text. Only ADDED lines of a commit are scanned, and a match is reported
// by file and kind only, never by value.
const PLACEHOLDER = /^(?:your|change|xxx+|\*+|<|\{|\$|%|example|placeholder|dummy|test|sample)/i;
const PATTERNS = [
  { kind: 'private key', re: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/ },
  { kind: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: 'GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { kind: 'Anthropic API key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { kind: 'Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { kind: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: 'JWT-like token', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { kind: 'password in connection string', re: /\b(?:Password|Pwd)=([^;"'\s]{3,})/i, check: 1 },
  {
    kind: 'hard-coded password',
    re: /\b(?:password|passwd|pwd)\w*["']?\s*[:=]\s*["']([^"'\s]{4,})["']/i,
    check: 1,
  },
  {
    kind: 'hard-coded secret or key',
    re: /\b(?:\w*secret|api[_-]?key|access[_-]?token|auth[_-]?token)\w*["']?\s*[:=]\s*["']([A-Za-z0-9+\/=_-]{20,})["']/i,
    check: 1,
  },
];

function main() {
  const input = readInput();
  if (!input) return;
  if (input.tool_name && input.tool_name !== 'Bash' && input.tool_name !== 'PowerShell') return;
  const cmd = input.tool_input && input.tool_input.command;
  if (typeof cmd !== 'string') return;
  const startDir = input.cwd || process.cwd();

  const ctx = loadContext(startDir);
  if (!ctx) return; // not in an Orchestrifly workspace: do nothing
  const protectedBranches = allProtectedBranches(ctx);
  if (/AZURE_DEVOPS_EXT_PAT|SYSTEM_ACCESSTOKEN/i.test(cmd)) block('Azure DevOps tokens must never be set or used in a command; sign in with az login yourself.');

  const added = []; // "git add ... && git commit": the files are not staged yet when this check runs
  const folderOf = (scope) => (!scope ? startDir : scope.cwd || folderOf(scope.parent));
  let commands = null;
  try {
    commands = parse(cmd, input.tool_name === 'PowerShell');
  } catch (e) {
    block('the safety guard cannot read this command. Split it into smaller, simpler commands.');
  }
  for (const c of commands) {
    if (c.set) {
      (c.scope.vars = c.scope.vars || {})[c.set.name.toLowerCase()] = expand(c.set.value, c.scope, c.ps);
      continue;
    }
    for (const k of ['words', 'redirects', 'inputs']) c[k] = c[k].map((w) => expand(w, c.scope, c.ps));
    // -Path:.env is the same as -Path .env
    if (c.ps) c.words = c.words.flatMap((w) => (/^-[a-z]+:[^\\/$]|^-(?:path|literalpath|filepath|destination|outfile):/i.test(w) && !/^-\w+:\$(true|false)$/i.test(w) ? [w.slice(0, w.indexOf(':')), w.slice(w.indexOf(':') + 1)] : [w]));
    const name = nameOf(c.words[0]);
    const tokens = [name, ...c.words.slice(1)];
    const cwd = folderOf(c.scope);
    // for f in a b: the loop is judged by its worst value
    if (name === 'for' && tokens[2] === 'in') {
      const values = tokens.slice(3);
      const bad = (v) => (/^[a-z][\w+.-]*:\/\//i.test(v) ? !LOCAL.test(v) : placeReason(v, cwd, ctx));
      (c.scope.vars = c.scope.vars || {})[tokens[1].toLowerCase()] = values.find(bad) || values[0] || '$(?)';
      continue;
    }
    if (isDownload(name, tokens)) block('downloading from the internet is not allowed for agents. Download nothing. Say in your final message what is missing (what, which version, from where, why) so that the user can download it and give you the path; go on with what is available and report what you could not do.');
    if (/^(cd|chdir|pushd|sl|set-location|push-location)$/.test(name)) {
      const to = filesOf(tokens).all[0];
      if (to && !unknown(to)) c.scope.cwd = resolveTarget(cwd, to);
      continue;
    }

    const change = changesOf(name, c);
    for (const target of change.write) {
      const reason = placeReason(target, cwd, ctx);
      if (reason) block('this command would write to a protected file: ' + reason);
    }
    // a file may be moved in from anywhere (a download into attachments); a protected one stays where it is
    const anywhere = Object.assign({}, ctx, { guard: 'relaxed' });
    for (const target of change.remove.concat(change.moved)) {
      const where = change.moved.includes(target) ? anywhere : ctx;
      if (unknown(target)) {
        const reason = placeReason(target, cwd, ctx);
        if (reason) block('this command would delete or move a protected file or folder: ' + reason);
        continue;
      }
      const glob = target.search(/[*?]/);
      const abs = resolveTarget(cwd, glob < 0 ? target : target.slice(0, glob).replace(/[^\\/]*$/, '') || '.');
      if (isInTemp(abs)) continue; // its own test files, also a test key
      const reason = (glob < 0 ? pathBlockReason(abs, where) : null) || (glob < 0 || /^\*(\.\*)?$/.test(target.slice(glob)) ? wholeFolderReason(abs, ctx) : null);
      if (reason) block('this command would delete or move a protected file or folder: ' + reason);
    }
    const secretFile = printsSecretFile(name, c);
    if (secretFile) block('"' + path.basename(secretFile) + '" usually holds secrets, and this command would print them. Ask the user which setting names it has; never print the values.');

    if (tokens[0] === 'gh') {
      if (tokens[1] === 'pr' && tokens[2] === 'merge') {
        block('merging a pull request is the CEO\'s job, not an agent\'s.');
      }
      // the plugin only reads a pull request; posting on it, changing or closing it is the CEO's job
      if ((tokens[1] === 'pr' || tokens[1] === 'issue') && PR_WRITE.gh.has(tokens[2])) block(PR_MESSAGE);
      if (tokens[1] === 'auth' && (tokens[2] === 'token' || tokens.some((x) => /^(-t|--show-token)$/.test(x)))) block(TOKEN_MESSAGE);
      if (tokens[1] === 'repo' && /^(delete|archive|rename)$/.test(tokens[2] || '')) block('deleting, archiving or renaming a repository is the CEO\'s job.');
      if (tokens[1] === 'api' && isWriteApi(tokens) && tokens.some((x) => /(^|\/)(pulls|issues)(\/|$)/.test(x))) block(PR_MESSAGE);
      continue;
    }
    if (name === 'acli') {
      // the plugin only reads Jira. Allowed: the version, signing in in the browser (the user), the account status,
      // and the reads of work items and projects; everything else (create, edit, transition, assign, comment, delete, ...)
      // and any token sign-in is blocked.
      const words = tokens.slice(1).filter((x) => !x.startsWith('-')).slice(0, 3).join(' ');
      const allowed = tokens.length === 1 || tokens.slice(1).every((x) => /^(--version|-v|--help|-h)$/.test(x)) || ACLI_READS.some((r) => words === r || words.startsWith(r + ' '));
      if (tokens.includes('--token')) block('signing in to Jira with a token is not allowed; sign in yourself in the browser: acli jira auth login --web');
      if (!allowed) block('the plugin only reads Jira; creating, changing, moving, assigning or commenting on a work item is the CEO\'s job.');
      continue;
    }
    if (tokens[0] === 'glab') {
      if (tokens[1] === 'mr' && PR_WRITE.glab.has(tokens[2])) block(PR_MESSAGE);
      if (tokens[1] === 'api' && isWriteApi(tokens)) block(PR_MESSAGE);
      if (tokens[1] === 'auth' && tokens.some((x) => /^(-t|--show-token)$/.test(x))) block(TOKEN_MESSAGE);
      continue;
    }
    if (tokens[0] === 'az') {
      // Azure DevOps sign-in is done by the user; an agent never reads, prints, passes or stores a token or password.
      if (tokens[1] === 'account' && tokens[2] === 'get-access-token') block('printing an Azure access token is not allowed; sign in with az login yourself and let the Orchestrifly ado.js script do the calls.');
      if ((tokens[1] === 'devops' && tokens[2] === 'login') || tokens.includes('--pat')) block('signing in to Azure DevOps with a token is not allowed; use az login yourself (no token on the command line or in a file).');
      if (tokens[1] === 'login' && tokens.some((t) => /^(--password|-p|--service-principal|--client-secret|--federated-token)$/.test(t))) block('az login with a password or secret is not allowed; sign in yourself in the browser.');
      if (tokens[1] === 'rest' && tokens.some((t, k) => /^(--method|-m)$/.test(t) && !/^get$/i.test(tokens[k + 1] || ''))) block('az rest may only read (GET); writes to Azure DevOps go through the Orchestrifly ado.js script with the user\'s approval.');
      if (tokens[1] === 'repos' && tokens[2] === 'pr' && (PR_WRITE.az.has(tokens[3]) || (['reviewer', 'work-item'].includes(tokens[3]) && ['add', 'remove'].includes(tokens[4])) || (tokens[3] === 'policy' && tokens[4] === 'queue'))) block(PR_MESSAGE);
      if (tokens.includes('pr') && tokens.includes('update') && tokens.includes('completed')) {
        block('completing (merging) a pull request is the CEO\'s job, not an agent\'s.');
      }
      continue;
    }
    if (tokens[0] !== 'git') continue;

    let i = 1;
    let gitCwd = cwd;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t === '-C') {
        gitCwd = resolveTarget(cwd, tokens[i + 1] || '.');
        i += 2;
      } else if (t === '-c') {
        if (/^core\.hookspath=/i.test(tokens[i + 1] || '')) block('changing core.hooksPath skips the checks that the team set up for this repository.');
        i += 2;
      } else if (t.startsWith('-')) {
        i += 1;
      } else {
        break;
      }
    }
    const sub = tokens[i];
    const args = tokens.slice(i + 1);
    if ((sub === 'commit' || sub === 'push') && args.some((a, k) => a === '--no-verify' || (sub === 'commit' && /^-[aepqsv]*n/.test(a) && !/^(-m|--message)$/.test(args[k - 1] || '')))) block('--no-verify skips the checks that the team set up for this repository. Run git ' + sub + ' without it; when a check fails, fix the cause or tell the user.');
    const settings = printsSettings(c, sub, args);
    if (settings) block('"' + settings + '" often holds passwords, and this command would print them. End the command with: | node "' + path.join(__dirname, '..', 'skills', 'pr-review', 'mask-secrets.js').replace(/\\/g, '/') + '" --stdin ' + settings);

    switch (sub) {
      case 'push':
        checkPush(args, gitCwd, protectedBranches);
        break;
      case 'merge':
      case 'rebase':
        if (!args.includes('--abort') && !args.includes('--quit')) {
          block('git ' + sub + ' is not allowed for agents; the CEO merges.');
        }
        break;
      case 'reset':
        if (args.includes('--hard')) block('git reset --hard can destroy work.');
        break;
      case 'branch':
        if (args.includes('-D') || (args.some((a) => /^(-d|--delete)$/.test(a)) && args.some((a) => /^(-f|--force)$/.test(a)))) block('git branch -D force-deletes a branch.');
        break;
      case 'restore':
      case 'checkout':
      case 'switch': {
        const onlyIndex = sub === 'restore' && args.some((a) => /^(-S|--staged)$/.test(a)) && !args.some((a) => /^(-W|--worktree)$/.test(a));
        const all = sub !== 'switch' && args.some((a) => /^(\.|\.[\\/]|:[\\/]|\*)$/.test(a));
        const force = sub !== 'restore' && args.some((a) => /^(-f|--force|--discard-changes)$/.test(a));
        if ((all && !onlyIndex) || force) block('git ' + sub + ' here would throw away all uncommitted work, also the user\'s. Name the single files you changed yourself.');
        break;
      }
      case 'stash':
        if (!/^(list|show)$/.test(args[0] || '')) block('git stash takes the user\'s uncommitted work away; it is not allowed for agents.');
        break;
      case 'rm':
      case 'mv':
        for (const f of args.filter((a) => !a.startsWith('-'))) {
          const reason = pathBlockReason(resolveTarget(gitCwd, f), ctx) || (sub === 'rm' && !args.includes('--cached') ? wholeFolderReason(resolveTarget(gitCwd, f), ctx) : null);
          if (reason) block('this command would delete or move a protected file or folder: ' + reason);
        }
        break;
      case 'filter-branch':
      case 'filter-repo':
        block('git ' + sub + ' rewrites the history.');
        break;
      case 'update-ref':
        block('git update-ref changes branches directly.');
        break;
      case 'credential':
        if (args[0] === 'fill') block(TOKEN_MESSAGE);
        break;
      case 'clean':
        if (args.some((a) => a === '--force' || /^-[A-Za-z]*f/.test(a))) block('git clean -f deletes untracked files.');
        break;
      case 'add':
        added.push({ cwd: gitCwd, paths: args.some((a) => /^(-A|--all|-u|--update)$/.test(a)) ? [] : args.filter((a) => !a.startsWith('-')) });
        break;
      case 'commit':
        checkCommit(args, gitCwd, protectedBranches, added.filter((a) => a.cwd === gitCwd));
        break;
      default:
        break;
    }
  }
}

function checkPush(args, cwd, protectedBranches) {
  for (const a of args) {
    if (a.startsWith('--')) {
      if (/^--(force|force-with-lease|mirror|delete)(=|$)/.test(a)) {
        block('force, mirror and delete pushes are not allowed (' + a + ').');
      }
      if (/^--(all|branches)$/.test(a)) block('pushing all branches would also push the protected ones (' + a + ').');
    } else if (/^-[A-Za-z]*[fd][A-Za-z]*$/.test(a)) {
      block('force and delete pushes are not allowed (' + a + ').');
    }
  }
  const positional = args.filter((a) => !a.startsWith('-'));
  const refspecs = positional.slice(1); // positional[0] is the remote
  if (refspecs.length === 0) {
    const cb = currentBranch(cwd);
    if (cb && protectedBranches.has(cb)) block('pushing the protected branch "' + cb + '" is not allowed.');
    return;
  }
  for (const rs of refspecs) {
    if (rs.startsWith('+')) block('force push refspec (+) is not allowed.');
    if (rs.startsWith(':')) block('deleting a remote branch is not allowed.');
    let dest = rs.includes(':') ? rs.split(':')[1] : rs;
    dest = dest.replace(/^refs\/heads\//, '');
    if (dest === 'HEAD') dest = currentBranch(cwd) || dest;
    if (protectedBranches.has(dest)) block('pushing the protected branch "' + dest + '" is not allowed.');
  }
}

// The files that a "git add" of the same command will stage: the changes of tracked files, and new files as a diff
function toBeAdded(cwd, paths, git) {
  const only = paths.length ? ['--', ...paths] : [];
  let text = git(['diff', '-U0', '--no-color', '--no-ext-diff', ...only]) + '\n';
  for (const f of git(['ls-files', '-z', '--others', '--exclude-standard', ...only]).split('\0').filter(Boolean).slice(0, 2000)) {
    const full = path.join(cwd, f);
    const s = fs.lstatSync(full);
    if (!s.isFile() || s.size > 2 * 1024 * 1024) continue;
    const body = fs.readFileSync(full, 'utf8');
    if (body.includes('\0')) continue;
    const lines = body.replace(/\n$/, '').split('\n');
    text += '--- /dev/null\n+++ b/' + f + '\n@@ -0,0 +1,' + lines.length + ' @@\n' + lines.map((l) => '+' + l).join('\n') + '\n';
  }
  return text;
}

function checkCommit(args, cwd, protectedBranches, added) {
  const cb = currentBranch(cwd);
  if (cb && protectedBranches.has(cb)) {
    block('committing on the protected branch "' + cb + '" is not allowed; work on the item branch.');
  }

  const diffArgs = [['diff', '--cached', '-U0', '--no-color', '--no-ext-diff']];
  if (args.includes('--all') || args.some((a) => /^-[A-Za-z]*a/.test(a) && !a.startsWith('--'))) {
    diffArgs.push(['diff', '-U0', '--no-color', '--no-ext-diff']);
  }
  const git = (a) => execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  let text = '';
  try {
    for (const da of diffArgs) text += git(da) + '\n';
    // "git commit <file>" takes the file as it is now
    const named = args.filter((a, i) => !a.startsWith('-') && !/^(-[a-zA-Z]*[mFCct]|--(message|file|author|date|template|reuse-message|reedit-message))$/.test(args[i - 1] || ''));
    if (named.length) text += git(['diff', '-U0', '--no-color', '--no-ext-diff', '--', ...named]) + '\n';
    for (const a of added) text += toBeAdded(cwd, a.paths, git);
  } catch (e) {
    process.stderr.write('Orchestrifly guard: could not scan the commit for secrets (' + e.message.split('\n')[0] + ')\n');
    return;
  }

  const found = new Set();
  let file = '(unknown file)';
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      file = line.replace(/^\+\+\+ (?:b\/)?/, '');
      continue;
    }
    if (!line.startsWith('+')) continue;
    const newLine = line.slice(1);
    for (const p of PATTERNS) {
      const m = newLine.match(p.re);
      if (!m) continue;
      if (p.check && PLACEHOLDER.test(m[p.check])) continue;
      found.add(file + ': ' + p.kind);
    }
  }
  // the rules of the PR review, only the sure ones: SQL values, web.config keys, comments, more kinds of tokens
  try {
    const { mask } = require('../skills/pr-review/mask-secrets');
    const known = new Set(Array.from(found).map((f) => f.slice(0, f.lastIndexOf(': '))));
    for (const x of mask(text, 'commit').found) {
      if (x.strong && x.side === 'added' && !known.has(x.file)) found.add(x.file + ' line ' + x.line + ': ' + x.kind);
    }
  } catch (e) {
    process.stderr.write('Orchestrifly guard: the wider check for secrets did not run (' + e.message.split('\n')[0] + ')\n');
  }
  if (found.size > 0) {
    const list = Array.from(found).slice(0, 10).join('; ');
    block('the commit contains secret-looking text (' + list + '). Remove it, keep secrets out of files, then commit again. Values are not shown on purpose. If it is not a secret, the user can check it and commit it.');
  }
}

try {
  main();
} catch (e) {
  process.stderr.write('Orchestrifly guard: unexpected error, not blocking (' + e.message + ')\n');
}
