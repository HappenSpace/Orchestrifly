'use strict';
// Reads the result files of security tools (exports from a security team or a scanner) for the Hacker lane and matches each
// finding to the inventory of attack-surface.js (no AI, no network, the standard library only).
//
//   node outside-findings.js read <item folder> <file> [<file> ...]
//       Supported: SARIF (.sarif, .json with "runs"), OWASP ZAP (JSON with "site", XML with <alertitem>), Burp Suite (XML with
//       <issue>), and CSV with a header row (columns id, title or name, severity or risk, url or endpoint or path, parameter or
//       param, file, line). Writes <item>/00b-outside-rows.json (replaces only that file) and prints the counts per file and
//       every file it could not read. Written reports (PDF, Markdown, text) are read by the agent, not by this script.
//
// It keeps only: the tool, the finding's own ID, the title, the severity as given, the path of the URL (WITHOUT the query
// string, which can hold tokens), the parameter NAME, and for code scanners the file and line. Request and response
// evidence is never copied. When <item>/01-inventory.json exists, each row gets the inventory rows it matches (EP# by
// route or page, EP# or H# by file).
// Exit codes: 0 done; 1 a wrong call, a missing item folder, or no file could be read.

const fs = require('fs');
const path = require('path');

function fail(msg) {
  console.error('outside-findings: ' + msg);
  process.exit(1);
}
const readText = (f) => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
const clean = (s, max) => String(s === undefined || s === null ? '' : s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, max || 200);
const tag = (block, name) => {
  const m = new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)</' + name + '>', 'i').exec(block);
  return m ? clean(m[1]) : '';
};
// the path of a URL, without scheme, host, query string and fragment
function urlPath(u) {
  const s = clean(u, 1000);
  if (!s) return '';
  const noScheme = s.replace(/^[a-z]+:\/\/[^/]+/i, '');
  return (noScheme.split(/[?#]/)[0] || '/').slice(0, 300);
}
const SEV = (s) => clean(s, 40);

// ---------------------------------------------------------------- readers
function fromSarif(j) {
  const rows = [];
  for (const run of j.runs || []) {
    const tool = (run.tool && run.tool.driver && run.tool.driver.name) || 'SARIF';
    for (const r of run.results || []) {
      const loc = ((r.locations || [])[0] || {}).physicalLocation || {};
      const file = ((loc.artifactLocation || {}).uri || '').replace(/^file:\/\/\/?/i, '');
      rows.push({ tool, oid: r.ruleId || r.rule && r.rule.id || '', title: clean((r.message || {}).text, 200), severity: SEV(r.level || (r.properties || {}).severity || ''),
        path: '', parameter: '', file: decodeURIComponent(file), line: (loc.region || {}).startLine || null });
    }
  }
  return rows;
}
function fromZapJson(j) {
  const rows = [];
  const sites = Array.isArray(j.site) ? j.site : j.site ? [j.site] : [];
  for (const site of sites) {
    for (const a of site.alerts || []) {
      const inst = a.instances && a.instances.length ? a.instances : [{ uri: '', param: '' }];
      for (const i of inst) rows.push({ tool: 'OWASP ZAP', oid: String(a.pluginid || a.alertRef || ''), title: clean(a.alert || a.name), severity: SEV(a.riskdesc || a.riskcode), path: urlPath(i.uri), parameter: clean(i.param, 100), file: '', line: null });
    }
  }
  return rows;
}
function fromXml(t) {
  const rows = [];
  if (/<alertitem\b/i.test(t)) {
    for (const m of t.matchAll(/<alertitem\b[\s\S]*?<\/alertitem>/gi)) {
      const b = m[0];
      const base = { tool: 'OWASP ZAP', oid: tag(b, 'pluginid'), title: tag(b, 'alert') || tag(b, 'name'), severity: SEV(tag(b, 'riskdesc')), file: '', line: null };
      const insts = [...b.matchAll(/<instance\b[\s\S]*?<\/instance>/gi)].map((x) => x[0]);
      if (!insts.length) rows.push(Object.assign({}, base, { path: urlPath(tag(b, 'uri')), parameter: tag(b, 'param') }));
      for (const i of insts) rows.push(Object.assign({}, base, { path: urlPath(tag(i, 'uri')), parameter: tag(i, 'param').slice(0, 100) }));
    }
  } else if (/<issue\b/i.test(t)) {
    for (const m of t.matchAll(/<issue\b[\s\S]*?<\/issue>/gi)) {
      const b = m[0];
      const loc = tag(b, 'location');
      const param = (/\[([^\]]+?)\s+parameter\]/i.exec(loc) || [])[1] || '';
      rows.push({ tool: 'Burp Suite', oid: tag(b, 'serialNumber') || tag(b, 'type'), title: tag(b, 'name'), severity: SEV(tag(b, 'severity')), path: urlPath(tag(b, 'path')), parameter: param.slice(0, 100), file: '', line: null });
    }
  }
  return rows;
}
function csvRows(t) {
  const out = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out.filter((r) => r.some((x) => x.trim()));
}
function fromCsv(t) {
  const all = csvRows(t);
  if (all.length < 2) return [];
  const head = all[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const c = { id: col('id', 'finding id', 'ref'), title: col('title', 'name', 'finding'), sev: col('severity', 'risk'), url: col('url', 'endpoint', 'path', 'uri'), param: col('parameter', 'param'), file: col('file'), line: col('line') };
  if (c.title < 0) return [];
  return all.slice(1).map((r) => ({ tool: 'CSV', oid: c.id >= 0 ? clean(r[c.id], 60) : '', title: clean(r[c.title]), severity: c.sev >= 0 ? SEV(r[c.sev]) : '', path: c.url >= 0 ? urlPath(r[c.url]) : '',
    parameter: c.param >= 0 ? clean(r[c.param], 100) : '', file: c.file >= 0 ? clean(r[c.file], 300) : '', line: c.line >= 0 && /^\d+$/.test((r[c.line] || '').trim()) ? Number(r[c.line]) : null }));
}
function readOne(f) {
  const t = readText(f);
  const ext = path.extname(f).toLowerCase();
  if (ext === '.csv') return { kind: 'CSV', rows: fromCsv(t) };
  if (ext === '.xml') return { kind: 'XML', rows: fromXml(t) };
  if (ext === '.json' || ext === '.sarif') {
    let j;
    try {
      j = JSON.parse(t);
    } catch (e) {
      return { kind: 'JSON', rows: null, why: 'not valid JSON' };
    }
    if (Array.isArray(j.runs)) return { kind: 'SARIF', rows: fromSarif(j) };
    if (j.site) return { kind: 'OWASP ZAP JSON', rows: fromZapJson(j) };
    return { kind: 'JSON', rows: null, why: 'not a known format (SARIF or ZAP)' };
  }
  return { kind: ext || 'file', rows: null, why: 'not a tool export (written reports are read by the agent)' };
}

// ---------------------------------------------------------------- matching to the inventory
function routeRe(route) {
  const s = String(route || '').toLowerCase().replace(/\/+$/, '');
  if (!s) return null;
  const parts = s.split('/').map((p) => (/^\{.*\}$|^:/.test(p) ? '[^/]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  return new RegExp('(^|/)' + parts.join('/').replace(/^\//, '') + '/?$', 'i');
}
function matchRows(rows, inv) {
  const entries = inv.entries || [];
  const hits = inv.hits || [];
  const res = entries.map((e) => ({ id: e.id, re: routeRe(e.route) }));
  for (const r of rows) {
    const ids = new Set();
    if (r.path) {
      const p = r.path.toLowerCase().replace(/\/+$/, '');
      for (const x of res) if (x.re && x.re.test(p)) ids.add(x.id);
    }
    if (r.file) {
      const f = r.file.replace(/\\/g, '/').toLowerCase();
      for (const x of [...entries, ...hits]) {
        const full = (x.folder + '/' + x.file).toLowerCase();
        const rel = x.file.toLowerCase();
        if (f === full || f === rel || f.endsWith('/' + rel)) ids.add(x.id);
      }
    }
    r.matches = [...ids];
  }
}

// ---------------------------------------------------------------- command
const [action, itemArg, ...files] = process.argv.slice(2);
if (action !== 'read' || !itemArg || !files.length) fail('use  read <item folder> <file> [<file> ...]');
const item = path.resolve(itemArg);
if (!fs.existsSync(item) || !fs.statSync(item).isDirectory()) fail('item folder not found: ' + item);
let rows = [];
const unread = [];
for (const f of files) {
  const abs = path.resolve(f);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    unread.push(path.basename(f) + ': not found');
    continue;
  }
  const r = readOne(abs);
  if (!r.rows) {
    unread.push(path.basename(f) + ': ' + r.why);
    continue;
  }
  console.log(`read: ${path.basename(f)} (${r.kind}): ${r.rows.length} finding(s)`);
  rows = rows.concat(r.rows.map((x) => Object.assign(x, { source: path.basename(f) })));
}
// merge duplicates: the same tool, ID, title, path and parameter
const merged = new Map();
for (const r of rows) {
  const k = [r.tool, r.oid, r.title, r.path, r.parameter, r.file, r.line].join('|').toLowerCase();
  if (merged.has(k)) merged.get(k).count++;
  else merged.set(k, Object.assign(r, { count: 1 }));
}
rows = [...merged.values()];
rows.forEach((r, i) => (r.row = 'OF' + (i + 1)));
const invFile = path.join(item, '01-inventory.json');
let matched = 'no inventory yet (run attack-surface.js inventory first to match)';
if (fs.existsSync(invFile)) {
  matchRows(rows, JSON.parse(readText(invFile)));
  matched = rows.filter((r) => r.matches.length).length + ' of ' + rows.length + ' matched to inventory rows';
}
const out = rows.map((r) => ({ row: r.row, source: r.source, tool: r.tool, id: r.oid, title: r.title, severity: r.severity, path: r.path, parameter: r.parameter, file: r.file, line: r.line, count: r.count, matches: r.matches || [] }));
if (!out.length && unread.length === files.length) {
  for (const u of unread) console.log('not read: ' + u);
  fail('no file could be read');
}
fs.writeFileSync(path.join(item, '00b-outside-rows.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`outside findings: ${out.length} (after merging duplicates); ${matched}`);
for (const u of unread) console.log('not read: ' + u);
console.log('written: ' + path.join(item, '00b-outside-rows.json'));
