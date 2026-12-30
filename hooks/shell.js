'use strict';
// Reads a Bash or PowerShell command line into the commands it runs, for the safety guard. Best effort, not a full shell:
// quotes, $( ), ( ), { }, heredocs, here-strings, comments and line continuations are understood, and so are commands inside
// bash -c, powershell -Command, cmd /c, eval and Invoke-Expression. Text in a commit message or a heredoc is not a command.
//   parse(text, isPowerShell) -> [{ words, redirects, inputs, scope, ps, next }]   (words without their quotes; next: the command
//   after a pipe). "S=/tmp/a" and "$S = 'a'" come as { set: { name, value }, scope, words: [] }, in their place in the order.
// A scope is a subshell: { parent }. A "cd" inside it does not reach the commands after it.

const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const MAX_DEPTH = 6;
const nameOf = (word) => String(word || '').replace(/^.*[\\/]/, '').toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, '');

// words that only introduce the real command
function strip(words) {
  let w = words.slice();
  for (;;) {
    const n = nameOf(w[0]);
    if (/^\w+=/.test(w[0] || '') || /^(then|do|else|elif|if|while|until|!|command|builtin|exec|nohup|call)$/.test(n)) w = w.slice(1);
    else if (/^\$[\w:]+$/.test(w[0] || '') && /^[+]?=$/.test(w[1] || '')) w = w.slice(2);
    else if (/^(sudo|env|time|xargs|timeout|stdbuf|nice)$/.test(n)) {
      w = w.slice(1);
      while (w.length && (/^-/.test(w[0]) || (n === 'timeout' && /^\d+[smhd]?$/.test(w[0])))) w = w.slice(1);
    } else return w;
    if (!w.length) return w;
  }
}

function parse(text, ps, parentScope, depth) {
  const src = String(text).replace(/\r\n/g, '\n');
  const out = [];
  const level = depth || 0;
  const esc = ps ? '`' : '\\';
  let i = 0;

  const nested = (code, isPs, scope) => {
    if (level < MAX_DEPTH) out.push(...parse(code, isPs, scope, level + 1));
  };

  // reads commands until `end` (")" or the end of the text)
  function list(end, scope) {
    let cmd = { words: [], redirects: [], inputs: [], scope, ps: !!ps };
    let word = null; // the word so far, or null
    let goesTo = null; // the next word is the file of a redirect
    let docs = []; // heredocs that start on the next line
    const add = (c) => (word = (word === null ? '' : word) + c);
    const endWord = () => {
      if (word === null) return;
      if (goesTo === 'out') cmd.redirects.push(word);
      else if (goesTo === 'in') cmd.inputs.push(word);
      else cmd.words.push(word);
      goesTo = null;
      word = null;
    };
    const endCommand = () => {
      endWord();
      goesTo = null;
      const done = cmd;
      // S=/tmp/a, export S=/tmp/a, $S = 'a': kept, so that "$S/file" can be read later
      const plain = /^(export|local|declare|readonly)$/.test(done.words[0] || '') ? done.words.slice(1) : done.words;
      const pairs = plain.map((x) => /^(\w+)=([\s\S]*)$/.exec(x));
      if (plain.length && pairs.every(Boolean)) for (const m of pairs) out.push({ set: { name: m[1], value: m[2] }, scope, words: [], redirects: [], inputs: [], ps: !!ps });
      const own = /^\$(?:script:|global:|local:)?(\w+)$/i.exec(plain[0] || '');
      const joined = /^\$(?:script:|global:|local:)?(\w+)=([\s\S]*)$/i.exec(plain[0] || ''); // $s="a"
      if (ps && joined) {
        out.push({ set: { name: joined[1], value: plain.length === 1 ? joined[2] : '$(?)' }, scope, words: [], redirects: [], inputs: [], ps: true });
        done.words = joined[2] ? [joined[2], ...plain.slice(1)] : plain.slice(1);
      }
      if (ps && own && plain[1] === '=') out.push({ set: { name: own[1], value: plain.length === 3 ? plain[2] : '$(?)' }, scope, words: [], redirects: [], inputs: [], ps: true });
      cmd = { words: [], redirects: [], inputs: [], scope, ps: !!ps };
      done.words = strip(done.words);
      if (done.words.length || done.redirects.length) out.push(done);
      inner(done);
      return done;
    };
    const inside = () => {
      const from = i;
      list(')', { parent: scope });
      return src.slice(from, i - 1);
    };
    const inner = (c) => {
      const w = c.words;
      const n = nameOf(w[0]);
      if (SHELLS.has(n)) {
        const k = w.findIndex((x, j) => j > 0 && /^-[a-z]*c$/.test(x));
        if (k > 0 && w[k + 1]) nested(w[k + 1], false, { parent: scope });
      } else if (n === 'powershell' || n === 'pwsh') {
        const e = w.findIndex((x) => /^[-/]e(c|nc|ncodedcommand)?$/i.test(x));
        const k = w.findIndex((x) => /^[-/]c(ommand)?$/i.test(x));
        if (e > 0 && w[e + 1]) nested(Buffer.from(w[e + 1], 'base64').toString('utf16le'), true, { parent: scope });
        else if (k > 0) nested(w.slice(k + 1).join(' '), true, { parent: scope });
        else if (w[1] && !/^[-/]/.test(w[1]) && !/\.ps1$/i.test(w[1])) nested(w.slice(1).join(' '), true, { parent: scope });
      } else if (n === 'cmd') {
        const k = w.findIndex((x) => /^\/{1,2}[ck]$/i.test(x));
        if (k > 0) nested(w.slice(k + 1).join(' '), false, { parent: scope });
      } else if (n === 'eval') nested(w.slice(1).join(' '), false, scope);
      else if (n === 'iex' || n === 'invoke-expression') nested(w.slice(1).filter((x) => !/^-command$/i.test(x)).join(' '), true, scope);
    };
    const readDocs = () => {
      for (const d of docs) {
        const from = i;
        let body = '';
        for (;;) {
          const nl = src.indexOf('\n', i);
          const line = src.slice(i, nl < 0 ? src.length : nl);
          i = nl < 0 ? src.length : nl + 1;
          if ((d.tabs ? line.replace(/^\t+/, '') : line) === d.word || nl < 0) break;
          body = src.slice(from, i);
        }
        if (d.shell) nested(body, false, { parent: scope });
      }
      docs = [];
    };

    while (i < src.length) {
      const c = src[i];
      const next = src[i + 1];
      if (end && c === end) {
        i++;
        endCommand();
        return;
      }
      if (c === esc && next !== undefined) {
        if (next !== '\n') add(ps ? next : /[\s"'`$&|;<>()#\\]/.test(next) ? next : c + next);
        i += 2;
        continue;
      }
      if (ps && c === '@' && (next === "'" || next === '"') && src[i + 2] === '\n') {
        const stop = src.indexOf('\n' + next + '@', i + 2);
        add(src.slice(i + 3, stop < 0 ? src.length : stop));
        i = stop < 0 ? src.length : stop + 3;
        continue;
      }
      if (c === "'") {
        const ansi = !ps && word !== null && word.endsWith('$');
        add('');
        for (i++; i < src.length; i++) {
          if (ansi && src[i] === '\\') add(src[++i] || '');
          else if (src[i] !== "'") add(src[i]);
          else if (ps && src[i + 1] === "'") add(src[++i]);
          else break;
        }
        i++;
        continue;
      }
      if (c === '"') {
        add('');
        for (i++; i < src.length && src[i] !== '"'; ) {
          if (src[i] === esc && i + 1 < src.length) {
            add(ps || /["\\$`\n]/.test(src[i + 1]) ? src[i + 1] : src[i] + src[i + 1]);
            i += 2;
          } else if (src[i] === '$' && src[i + 1] === '(') {
            i += 2;
            add('$(' + inside() + ')');
          } else if (!ps && src[i] === '`') {
            const stop = src.indexOf('`', i + 1);
            const code = src.slice(i + 1, stop < 0 ? src.length : stop);
            nested(code, false, { parent: scope });
            add('$(' + code + ')');
            i = stop < 0 ? src.length : stop + 1;
          } else add(src[i++]);
        }
        i++;
        if (ps && src[i] === '"') add('"');
        continue;
      }
      if (!ps && c === '`') {
        const stop = src.indexOf('`', i + 1);
        nested(src.slice(i + 1, stop < 0 ? src.length : stop), false, { parent: scope });
        add('$()');
        i = stop < 0 ? src.length : stop + 1;
        continue;
      }
      if (c === '(') {
        i++;
        const alone = word === null && !cmd.words.length;
        const code = inside();
        if (!alone) add('(' + code + ')');
        continue;
      }
      if (c === '#' && word === null) {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (ps && c === '<' && next === '#') {
        const stop = src.indexOf('#>', i);
        i = stop < 0 ? src.length : stop + 2;
        continue;
      }
      if (c === '\n' || c === ';' || c === '|' || c === ')' || ((c === '{' || c === '}') && word === null) || (c === '&' && next !== '>')) {
        i++;
        const done = endCommand();
        if (c === '|' && next !== '|' && src[i - 2] !== '|') done.next = cmd;
        if (c === '\n' && docs.length) {
          for (const d of docs) d.shell = d.shell || SHELLS.has(nameOf(done.words[0]));
          readDocs();
        }
        continue;
      }
      if (/\s/.test(c)) {
        endWord();
        i++;
        continue;
      }
      if (c === '<' && !ps) {
        if (next === '<' && src[i + 2] !== '<') {
          endWord();
          const m = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([^\s;|&<>()]+))/.exec(src.slice(i, i + 300));
          if (m) {
            docs.push({ tabs: !!m[1], word: m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4], shell: SHELLS.has(nameOf(strip(cmd.words)[0])) });
            i += m[0].length;
            continue;
          }
        }
        endWord();
        while (src[i] === '<') i++;
        if (src[i] !== '&') goesTo = 'in';
        continue;
      }
      if (c === '>' || (c === '&' && next === '>')) {
        if (word !== null && /^(\d+|\*)$/.test(word)) word = null;
        endWord();
        while (src[i] === '>' || src[i] === '&' && src[i + 1] === '>') i++;
        if (src[i] === '|') i++;
        const copy = /^&(\d+|-)/.exec(src.slice(i, i + 5));
        if (copy) i += copy[0].length;
        else {
          if (src[i] === '&') i++;
          goesTo = 'out';
        }
        continue;
      }
      if (ps && c === ',' && word !== null) {
        endWord(); // a list: Remove-Item a, b
        i++;
        continue;
      }
      add(c);
      i++;
    }
    const last = endCommand();
    if (docs.length) for (const d of docs) d.shell = d.shell || SHELLS.has(nameOf(last.words[0]));
  }

  const top = parentScope || { parent: null };
  while (i < src.length) list('', top);
  return out;
}

module.exports = { parse, nameOf };
