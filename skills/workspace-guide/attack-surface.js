'use strict';
// The Hacker lane's inventory, pattern search, ranking and security ledger (no AI, no network, the standard library only).
// It reads code folders and writes only two files in an item folder. It never prints a secret value: for a secret-like hit
// it gives the file, the line and at most the NAME of the setting.
//
//   node attack-surface.js inventory <item folder> --folder <code folder> [--folder <code folder> ...] [--map <security-map.json>]
//       Lists the projects (web, library, exe, service, test), every entry point (page, handler, service, controller action,
//       mapped route, program) with its login rule AS FOUND (required, anonymous, code-check, none-found, n/a), the pattern
//       hits (risky shapes in code and configuration, one row per rule and file), and a module for every row (from the map
//       when given, otherwise proposed from folder, controller, route and project names). Writes <item>/01-inventory.json
//       and <item>/01-inventory.md (it replaces only these two files).
//   node attack-surface.js projects <item folder>
//       The projects with rows, in order (their best module first, web projects up): the short first choice in a big code base.
//   node attack-surface.js modules  <item folder> [--first "<module>,<module>"] [--projects "<project>,<project>"] [--top 15]
//       The modules in the proposed order (kind rank, exposure, data, size; --first puts named modules on top), with reasons.
//       --projects keeps the modules of those projects; --top shows only the first N (plus the always-assessed
//       "Startup and configuration" and "Configuration files" modules and the --first ones).
//   node attack-surface.js foundations <item folder> [--projects "<project>,<project>"]
//       The shared code every area depends on, by topic (login and access filters, base controllers, crypto and tokens,
//       password hashing, files, data access, startup, errors and logging, security headers): the files for stage 2b.
//       --projects also takes in the libraries those projects use.
//   node attack-surface.js registers <item folder>
//       Writes <item>/01-registers.md and 01-registers-entry-points.csv: every project with its status, the anonymous and unprotected entry points (with a
//       Keep / Close / Remove column), the data-access map, the password and crypto map, the upload, secrets and front-end
//       maps, and each pattern across the code. Counts and names only, never a secret value.
//   node attack-surface.js match    <item folder> "<typed name>" ["<typed name>" ...]
//       Matches the user's own module names to the modules and entry points found (JSON).
//   node attack-surface.js next     <item folder> --module "<module>" [--budget 30]
//       The next rows of a module to review, highest risk first, without the rows already in a 03-findings-*.md file.
//       A budget above 50 is refused: more rows means more runs, not a bigger run.
//   node attack-surface.js ledger   <item folder> [--modules "<module>,<module>"] [--by-project]
//       Per module: rows, OK, findings (V#), not reachable, not yet checked. A findings file marks a row with a table line
//       "| EP12 | OK |", "| H7 | V3 |" or "| EP3 | not reachable |".
//
// The login rule and the hits are what the text shows, not a verdict: the agent confirms every row in the code.
// Exit codes: 0 done; 1 a wrong call or a missing folder or file; 2 the ledger found an unknown or conflicting row ID.

const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', 'bin', 'obj', '.git', '.vs', '.idea', 'packages', 'dist', 'build', 'target', '.gradle', 'coverage',
  '.next', '.nuxt', '.cache', '__pycache__', '.venv', 'venv', '.pytest_cache', '.mypy_cache', 'TestResults', 'vendor', 'bower_components']);
const TEXT_EXT = new Set(['.cs', '.vb', '.aspx', '.ascx', '.ashx', '.asmx', '.svc', '.master', '.cshtml', '.vbhtml', '.config', '.json', '.js',
  '.ts', '.jsx', '.tsx', '.mjs', '.cjs', '.py', '.java', '.kt', '.php', '.go', '.rb', '.sql', '.xml', '.csproj', '.vbproj', '.yml', '.yaml',
  '.properties', '.html', '.htm', '.vue', '.svelte', '.sqlproj']);
const SECRET_FILE = /(^|\/)(\.env(\.[^/]*)?|[^/]*\.(pfx|p12|pem|key|jks|keystore)|secrets?(\.[^/]*)?\.json|id_rsa[^/]*)$/i;
// a package.json under a static-files folder is a copied library (wwwroot/js/fullcalendar), not a project
const STATIC_DIR = /(^|\/)(wwwroot|static|assets|lib|libs|js|scripts|plugins|contents?(_[^/]*)?)(\/|$)/i;
const MAX_FILE = 1024 * 1024;
const MD_ROWS = 2000; // above this many rows, 01-inventory.md has the tables only (the rows stay in 01-inventory.json)
const MAX_BUDGET = 50; // one agent run reviews at most this many rows
const MAX_LINE = 2000;
const WEIGHT = { high: 6, medium: 3, low: 1 };
const LOGIN_SCORE = { anonymous: 6, 'none-found': 5, 'code-check': 3, required: 0, 'n/a': 2 };

// ---------------------------------------------------------------- module kinds (the plugin's general vocabulary)
const KINDS = [
  { kind: 'authentication', rank: 1, words: ['auth', 'authentication', 'token', 'session', 'sso', 'oauth', 'openid', 'saml', 'jwt', 'identity'] },
  { kind: 'authorization', rank: 2, words: ['role', 'roles', 'permission', 'permissions', 'policy', 'policies', 'claim', 'claims', 'acl', 'rights'] },
  { kind: 'signup-login', rank: 3, words: ['login', 'logon', 'logout', 'signin', 'signout', 'signup', 'register', 'registration', 'password', 'reset', 'forgot', 'mfa', 'otp', '2fa', 'twofactor', 'captcha'] },
  { kind: 'accounts', rank: 4, words: ['account', 'accounts', 'user', 'users', 'profile', 'member', 'members', 'customer', 'customers'] },
  { kind: 'admin', rank: 5, words: ['admin', 'administration', 'manage', 'management', 'backoffice', 'setting', 'settings'] },
  { kind: 'files', rank: 6, words: ['upload', 'uploads', 'file', 'files', 'document', 'documents', 'download', 'attachment', 'attachments', 'media', 'image', 'images', 'blob'] },
  { kind: 'payments', rank: 7, words: ['pay', 'payment', 'payments', 'transfer', 'transfers', 'transaction', 'transactions', 'wallet', 'order', 'orders', 'invoice', 'invoices', 'billing', 'checkout', 'refund', 'money', 'bank'] },
  { kind: 'apis', rank: 8, words: ['api', 'apis', 'webhook', 'webhooks', 'integration', 'integrations', 'partner', 'partners'] },
  { kind: 'reports', rank: 9, words: ['report', 'reports', 'export', 'exports', 'search', 'dashboard', 'csv', 'excel'] },
  { kind: 'desktop', rank: 10, words: [] },
  { kind: 'libraries', rank: 11, words: [] },
  { kind: 'server', rank: 12, words: [] },
  { kind: 'other', rank: 6.5, words: [] },
];
const KIND_RANK = Object.fromEntries(KINDS.map((k) => [k.kind, k.rank]));
const SENSITIVE = /(pay|transfer|password|reset|forgot|admin|upload|token|login|logon|signin|otp|mfa|wallet|refund|role|permission)/i;
const SYNONYMS = { signin: 'login', logon: 'login', register: 'signup', registration: 'signup', forgot: 'reset', pwd: 'password', pass: 'password',
  payment: 'pay', payments: 'pay', money: 'pay', transfer: 'transfer', transfers: 'transfer', twofactor: 'mfa', '2fa': 'mfa', otp: 'mfa', swagger: 'api', docs: 'api' };

// ---------------------------------------------------------------- pattern rules (risky shapes; a hit is a place to review, never a verdict)
// ext: which files; secret: never print text from the line (at most a setting name); kinds: only in projects of these kinds.
const CODE = /\.(cs|vb|java|kt|py|js|ts|jsx|tsx|mjs|cjs|php|go|rb|aspx|ascx|ashx|asmx|cshtml|vbhtml|vue|svelte)$/i;
const FRONT = /\.(js|jsx|ts|tsx|mjs|vue|svelte|html?)$/i;
const PW_NEAR = (re) => [new RegExp('(password|passwd|pwd)[^\\n]*(' + re + ')', 'i'), new RegExp('(' + re + ')[^\\n]*(password|passwd|pwd)', 'i')];
const DOTNET = /\.(cs|vb|aspx|ascx|ashx|asmx|cshtml|vbhtml)$/i;
const CONFIG = /(\.config|(^|\/)(appsettings[^/]*|config[^/]*|settings[^/]*)\.json)$/i;
const RULES = [
  { id: 'sql-built-from-strings', area: 'E', weight: 'high', ext: CODE, meaning: 'SQL text built by joining strings: check that no user input reaches it (use parameters)',
    re: [/\b(SELECT|INSERT|UPDATE|DELETE)\b[^;\n]*["'`]\s*(\+|&)\s*[\w(]/i, /\b[Ss]tring\.Format\(\s*@?"[^"]*\b(SELECT|INSERT|UPDATE|DELETE)\b/i,
      /\$@?"[^"]*\b(SELECT|INSERT|UPDATE|DELETE)\b[^"]*\{/i, /\bf["'][^"']*\b(SELECT|INSERT|UPDATE|DELETE)\b[^"']*\{/i, /`[^`]*\b(SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{/i] },
  { id: 'dynamic-sql-in-procedure', area: 'E', weight: 'medium', ext: /\.sql$/i, meaning: 'dynamic SQL inside a procedure: check that parameters are not joined into the text',
    re: [/\bEXEC(UTE)?\s*\(\s*@\w+\s*\)/i, /=\s*N?'[^']*\b(SELECT|INSERT|UPDATE|DELETE)\b[^']*'\s*\+\s*@/i] },
  { id: 'unsafe-deserialization', area: 'G', weight: 'high', ext: CODE, meaning: 'a deserializer that can create any type: check what data reaches it',
    re: [/\b(BinaryFormatter|LosFormatter|NetDataContractSerializer|SoapFormatter|ObjectStateFormatter)\b/, /TypeNameHandling\s*[=.:]\s*(TypeNameHandling\.)?(All|Auto|Objects|Arrays)\b/,
      /\bpickle\.loads?\(/, /\byaml\.load\((?![^)]*Loader)/, /\bObjectInputStream\b/] },
  { id: 'xml-external-entities', area: 'E', weight: 'medium', ext: CODE, meaning: 'XML parsing that allows DTDs or external entities',
    re: [/DtdProcessing\s*=\s*DtdProcessing\.Parse/, /ProhibitDtd\s*=\s*false/i, /new\s+XmlUrlResolver\s*\(/] },
  { id: 'debug-on', area: 'J', weight: 'medium', ext: /\.config$/i, meaning: 'compilation debug is on', re: [/<compilation\b[^>]*\bdebug\s*=\s*"true"/i] },
  { id: 'error-details-shown', area: 'J', weight: 'medium', ext: /\.(config|cs)$/i, meaning: 'detailed errors may be shown to callers (check it is not on in production)',
    re: [/<customErrors\b[^>]*\bmode\s*=\s*"Off"/i, /\bUseDeveloperExceptionPage\s*\(/] },
  { id: 'trace-on', area: 'J', weight: 'medium', ext: /\.config$/i, meaning: 'ASP.NET trace is on', re: [/<trace\b[^>]*\benabled\s*=\s*"true"/i] },
  { id: 'directory-browsing', area: 'J', weight: 'low', ext: /\.config$/i, meaning: 'directory browsing is on', re: [/<directoryBrowse\b[^>]*\benabled\s*=\s*"true"/i] },
  { id: 'large-request-limit', area: 'K', weight: 'low', ext: /\.config$/i, meaning: 'a very large request size limit (overload risk)',
    re: [/maxRequestLength\s*=\s*"\d{6,}"/i, /maxAllowedContentLength\s*=\s*"\d{10,}"/i] },
  { id: 'viewstate-mac-off', area: 'C', weight: 'high', ext: /\.(config|aspx|ascx|master|cs|vb)$/i, meaning: 'ViewState protection (MAC) is turned off', re: [/enableViewStateMac\s*=\s*"?false/i] },
  { id: 'machine-key-in-config', area: 'C', weight: 'high', ext: /\.config$/i, secret: true, meaning: 'a fixed machine key is stored in the configuration (anyone with the file can forge cookies and ViewState)',
    re: [/<machineKey\b[^>]*\b(validationKey|decryptionKey)\s*=\s*"(?!AutoGenerate)[^"]+"/i] },
  { id: 'password-in-connection-string', area: 'I', weight: 'high', ext: /\.(config|json)$/i, secret: true, nameRe: /(?:name\s*=\s*"([^"]+)"|"([\w.-]+)"\s*:)/,
    meaning: 'a connection string with a password in the configuration', re: [/connectionString[^\n]*\b(Password|Pwd)\s*=\s*[^;"'\s]+/i, /"[\w.-]+"\s*:\s*"[^"]*\b(Password|Pwd)\s*=\s*[^;"\s]+/i] },
  { id: 'secret-like-setting', area: 'I', weight: 'medium', ext: CONFIG, secret: true, nameRe: /(?:key\s*=\s*"([^"]+)"|"([^"]+)"\s*:)/,
    meaning: 'a setting whose name looks secret has a value in the configuration',
    re: [/<add\s+key\s*=\s*"[^"]*(password|secret|apikey|api_key|token|privatekey|clientsecret)[^"]*"\s+value\s*=\s*"[^"]+"/i, /"[^"]*(password|secret|apikey|api_key|privatekey|clientsecret)[^"]*"\s*:\s*"[^"]+"/i] },
  { id: 'hard-coded-credential', area: 'I', weight: 'high', ext: CODE, secret: true, meaning: 'a password, key or secret written in the code',
    re: [/\b(password|passwd|pwd|secret|apiKey|api_key|clientSecret)\s*=\s*["'][^"'\s]{4,}["']/i] },
  { id: 'api-description-published', area: 'A', weight: 'medium', ext: CODE, meaning: 'an API description (Swagger or OpenAPI) is published: check it is off or behind login in production',
    re: [/\bUseSwagger(UI)?\s*\(/, /\bAddSwaggerGen\s*\(/, /\bSwaggerConfig\.Register\b/, /\.EnableSwagger(Ui)?\s*\(/, /swagger-ui-express/, /\bMapOpenApi\s*\(/] },
  { id: 'file-upload', area: 'G', weight: 'medium', ext: CODE, meaning: 'a file upload: check type, size, storage place and that it can never run',
    re: [/\.SaveAs\s*\(/, /\bIFormFile\b/, /\bHttpPostedFile(Base)?\b/, /\bmulter\s*\(/, /\brequest\.files\b/] },
  { id: 'path-from-input', area: 'G', weight: 'medium', ext: CODE, meaning: 'a file path built from request data (path traversal)',
    re: [/(Path\.Combine|Server\.MapPath|File\.\w+|new\s+FileStream)\s*\([^)]*\b(Request\b|QueryString|Form\[|RouteData|req\.(query|params|body))/, /\bfs\.\w+\s*\([^)]*\breq\.(query|params|body)/] },
  { id: 'redirect-from-input', area: 'F', weight: 'medium', ext: CODE, meaning: 'a redirect to an address taken from the request (open redirect)',
    re: [/\bRedirect\s*\([^)]*\b(Request\b|QueryString|returnUrl|ReturnUrl)/, /\bres\.redirect\s*\([^)]*\breq\.(query|body|params)/] },
  { id: 'link-built-from-request-host', area: 'B', weight: 'high', ext: CODE, meaning: 'an address built from the request host or a forwarded header: a reset or confirmation link must use a configured address',
    re: [/Request\.Url\.(Host|Authority|GetLeftPart)\b/, /Request\.Headers\[\s*"(Host|X-Forwarded-Host|X-Original-Host|Origin|Referer)"\s*\]/i, /\bRequest\.Host\.(Value|Host)\b/,
      /\.Request\.Host\b/, /\breq\.(headers\.host|hostname|get\(\s*['"]host['"]\s*\))/i, /X-Forwarded-Host/i] },
  { id: 'weak-password-hash', area: 'I', weight: 'high', ext: CODE, meaning: 'MD5 or SHA-1 in use: check it is not used for passwords or tokens',
    re: [/\bMD5\.Create\b/, /\bMD5CryptoServiceProvider\b/, /\bSHA1\.Create\b/, /\bSHA1(Managed|CryptoServiceProvider)\b/, /HashPasswordForStoringInConfigFile/, /createHash\(\s*['"](md5|sha1)['"]/i, /\bhashlib\.(md5|sha1)\(/] },
  { id: 'weak-random-for-secret', area: 'I', weight: 'high', ext: CODE, meaning: 'a non-cryptographic random number near a token, code, password or key',
    re: [/(new\s+Random\s*\(|Math\.random\(\)|\brandom\.(random|randint|choice)\()[^\n]*(token|password|otp|code|reset|key|salt|secret)/i, /(token|password|otp|code|reset|key|salt|secret)[^\n]*(new\s+Random\s*\(|Math\.random\(\)|\brandom\.(random|randint|choice)\()/i] },
  { id: 'cookie-protection-off', area: 'C', weight: 'medium', ext: /\.(config|cs|vb|js|ts)$/i, meaning: 'a cookie protection flag is off',
    re: [/httpOnlyCookies\s*=\s*"false"/i, /requireSSL\s*=\s*"false"/i, /\bHttpOnly\s*=\s*false\b/i, /\bSecure\s*=\s*false\b/, /SameSiteMode\.None\b/, /httpOnly\s*:\s*false/] },
  { id: 'cors-any-origin', area: 'F', weight: 'medium', ext: /\.(config|cs|vb|js|ts|py|java)$/i, meaning: 'cross-origin access allowed from any site',
    re: [/\bAllowAnyOrigin\s*\(/, /Access-Control-Allow-Origin["']?\s*[,:=]\s*["']\*["']/i, /\borigin\s*:\s*['"]\*['"]/, /name\s*=\s*"Access-Control-Allow-Origin"\s+value\s*=\s*"\*"/i] },
  { id: 'command-execution', area: 'E', weight: 'high', ext: CODE, meaning: 'a program or shell command is started: check that no request data reaches it',
    re: [/\bProcess\.Start\s*\(/, /require\(\s*['"]child_process['"]\s*\)/, /\bchild_process\.(exec|execSync|spawn)\b/, /\bsubprocess\.(call|run|Popen)\([^)]*shell\s*=\s*True/, /Runtime\.getRuntime\(\)\.exec\b/, /\bos\.system\s*\(/] },
  { id: 'code-from-text', area: 'E', weight: 'high', ext: /\.(js|ts|jsx|tsx|mjs|cjs|py|php)$/i, meaning: 'text is run as code (eval)', re: [/(^|[^.\w])eval\s*\(/, /\bnew\s+Function\s*\(/] },
  { id: 'lockout-off', area: 'B', weight: 'high', ext: CODE, meaning: 'failed logins do not lock or slow down the account (password guessing)', re: [/lockoutOnFailure\s*:\s*false/, /\bshouldLockout\s*:\s*false/] },
  { id: 'request-protection-off', area: 'C', weight: 'medium', ext: /\.(config|aspx|cs|vb|py|java)$/i, meaning: 'request validation or anti-forgery protection is turned off',
    re: [/\[\s*IgnoreAntiforgeryToken/, /validateRequest\s*=\s*"?false/i, /@csrf_exempt\b/, /csrf\(\)\s*\.disable\(\)/] },
  { id: 'html-from-data', area: 'F', weight: 'medium', ext: CODE, meaning: 'HTML written without encoding (cross-site scripting)',
    re: [/\.innerHTML\s*=/, /dangerouslySetInnerHTML/, /\bHtml\.Raw\s*\(/, /\bv-html\b/, /\|\s*safe\b/, /bypassSecurityTrust\w*\(/] },
  { id: 'certificate-check-off', area: 'I', weight: 'high', ext: CODE, meaning: 'TLS certificate checks are turned off',
    re: [/ServerCertificate(Validation|CustomValidation)Callback[^\n]*=>\s*true/, /ServerCertificateValidationCallback\s*\+?=\s*delegate[^\n]*true/, /rejectUnauthorized\s*:\s*false/, /\bverify\s*=\s*False\b/] },
  { id: 'old-tls', area: 'I', weight: 'medium', ext: CODE, meaning: 'an old TLS or SSL version is enabled', re: [/SecurityProtocolType\.(Ssl3|Tls|Tls11)\b(?!\d)/] },
  { id: 'token-validation-off', area: 'C', weight: 'high', ext: CODE, meaning: 'a token check (issuer, audience, lifetime or signature) is turned off',
    re: [/Validate(Issuer|Audience|Lifetime|IssuerSigningKey)\s*=\s*false/, /RequireSignedTokens\s*=\s*false/, /RequireExpirationTime\s*=\s*false/, /algorithms\s*:\s*\[[^\]]*['"]none['"]/i, /verify_signature['"]?\s*:\s*False/] },
  { id: 'fast-hash-for-password', area: 'I', weight: 'high', ext: CODE, meaning: 'a fast hash (SHA-2) near a password: passwords need a slow, salted hash such as Argon2id, bcrypt or PBKDF2',
    re: PW_NEAR('SHA(256|384|512)(\\.Create|\\.HashData|Managed|CryptoServiceProvider)|createHash\\(\\s*[\'"]sha(256|384|512)|hashlib\\.sha(256|512)|ComputeHash\\(') },
  { id: 'hash-in-database', area: 'I', weight: 'medium', ext: /\.sql$/i, meaning: 'a hash made inside the database (HASHBYTES): if it is for passwords it is fast and can be guessed at scale; hash passwords slowly in the application',
    re: [/HASHBYTES\s*\(\s*'(MD2|MD4|MD5|SHA|SHA1|SHA2_256|SHA2_512)'/i] },
  { id: 'password-compared-in-query', area: 'B', weight: 'medium', ext: /\.(sql|cs|vb|java|py|js|ts|php)$/i, meaning: 'a password is compared inside a database query: check it is a slow hash, verified in the application',
    re: [/\bWHERE\b[^\n]*\b(Password|Pwd|PasswordHash)\w*\s*=\s*[@:?$]/i] },
  { id: 'upload-saved-in-web-folder', area: 'G', weight: 'high', ext: CODE, meaning: 'an uploaded file may be saved inside the web site folder: a script file saved there (.aspx, .php, .jsp) can run on the server; keep uploads outside the web root',
    re: [/(\.SaveAs|\.CopyTo(Async)?|File\.WriteAll\w*|new\s+FileStream)\s*\([^\n]*(Server\.MapPath|MapPath\(|WebRootPath|wwwroot)/, /(Server\.MapPath|WebRootPath)\s*\(?[^\n]*["'][^"']*upload/i] },
  { id: 'shell-from-database', area: 'E', weight: 'high', ext: /\.sql$/i, meaning: 'the database can start operating-system commands (xp_cmdshell)', re: [/\bxp_cmdshell\b/i] },
  { id: 'orm-raw-sql', area: 'E', weight: 'medium', ext: CODE, meaning: 'raw SQL through the ORM: check that no input is joined into the text',
    re: [/\b(FromSqlRaw|ExecuteSqlRaw|ExecuteSqlCommand|SqlQuery)\s*\(/, /\$(queryRawUnsafe|executeRawUnsafe)\b/, /\.(raw|query)\(\s*`[^`]*\$\{/] },
  { id: 'token-in-browser-storage', area: 'C', weight: 'medium', ext: FRONT, meaning: 'a token or secret is kept in browser storage, where any injected script can read it (prefer an HttpOnly cookie)',
    re: [/(localStorage|sessionStorage)\.setItem\(\s*['"`][^'"`]*(token|jwt|auth|session|password|secret|refresh)/i, /(localStorage|sessionStorage)\[\s*['"`][^'"`]*(token|jwt|auth)/i] },
  { id: 'secret-in-client-code', area: 'I', weight: 'high', ext: FRONT, kinds: ['frontend', 'mobile'], secret: true, nameRe: /(?:import\.meta\.env|process\.env)\.([A-Z0-9_]+)/,
    meaning: 'a secret-looking setting is read in browser or app code: everything in a front-end bundle is public',
    re: [/\b(import\.meta\.env|process\.env)\.[A-Z0-9_]*(SECRET|PRIVATE|PASSWORD|API_KEY|APIKEY|ACCESS_KEY|TOKEN)[A-Z0-9_]*/] },
  { id: 'source-maps-in-build', area: 'A', weight: 'low', ext: /(^|\/)((vite|webpack|next|vue|rollup)\.config\.[cm]?[jt]s|angular\.json)$/i, meaning: 'source maps are built: in production they hand out the readable front-end source',
    re: [/sourcemap\s*:\s*true/i, /devtool\s*:\s*['"](source-map|eval-source-map|inline-source-map)['"]/, /productionBrowserSourceMaps\s*:\s*true/, /"sourceMap"\s*:\s*true/] },
  { id: 'postmessage-any-target', area: 'F', weight: 'low', ext: FRONT, meaning: 'a message is posted to any window (target "*")', re: [/\.postMessage\([^)]*,\s*['"]\*['"]\s*\)/] },
  { id: 'client-database-connection', area: 'L', weight: 'high', ext: DOTNET, kinds: ['exe'], meaning: 'a desktop program connects straight to the database (its users hold the database access)',
    re: [/new\s+(SqlConnection|OleDbConnection|OracleConnection|MySqlConnection|NpgsqlConnection|OdbcConnection)\s*\(/] },
  { id: 'client-connection-string', area: 'L', weight: 'high', ext: /(^|\/)(app|[^/]*\.exe)\.config$/i, kinds: ['exe'], secret: true, nameRe: /name\s*=\s*"([^"]+)"/,
    meaning: 'a database connection string is shipped with a desktop program', re: [/<add\s+name\s*=\s*"[^"]+"[^>]*connectionString/i] },
];

// ---------------------------------------------------------------- helpers
function fail(code, msg) {
  console.error('attack-surface: ' + msg);
  process.exit(code);
}
const slash = (p) => p.split(path.sep).join('/');
function opt(args, name, many) {
  const out = [];
  for (let i = 0; i < args.length; i++) if (args[i] === name && i + 1 < args.length) out.push(args[++i]);
  return many ? out : out[0];
}
function positional(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) i++;
    else out.push(args[i]);
  }
  return out;
}
function needDir(d, what) {
  if (!d || !fs.existsSync(d) || !fs.statSync(d).isDirectory()) fail(1, what + ' not found: ' + (d || '(missing)'));
  return path.resolve(d);
}
function words(text) {
  return String(text)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1)
    .map((w) => SYNONYMS[w] || (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w))
    .map((w) => SYNONYMS[w] || w);
}
function kindsOf(text, projectKind) {
  const ws = new Set(words(text));
  const found = KINDS.filter((k) => k.words.some((w) => ws.has(SYNONYMS[w] || (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)))).map((k) => k.kind);
  if (projectKind === 'exe' || projectKind === 'service') found.push('desktop');
  if (projectKind === 'library') found.push('libraries');
  return found.length ? [...new Set(found)] : ['other'];
}
const bestRank = (kinds) => Math.min(...kinds.map((k) => KIND_RANK[k] || 6.5));
function globRe(glob) {
  let s = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      s += '.*';
      i++;
    } else if (c === '*') s += '[^/]*';
    else if (c === '?') s += '[^/]';
    else s += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + s + '$', 'i');
}

// ---------------------------------------------------------------- business areas: units (controllers, folders, screens, procedures) grouped across layers
const AREA_LABEL = { authentication: 'Authentication and sessions', authorization: 'Roles and permissions', 'signup-login': 'Sign-up, login and passwords',
  accounts: 'Accounts and users', admin: 'Administration', files: 'Files and documents', payments: 'Payments and money', apis: 'Partner and outside APIs',
  reports: 'Reports and exports' };
// a hit in one of these files is a global setting: it belongs to "Startup and configuration"
const STARTUP_FILE = /(^|\/)(App_Start|Startup|Configurations?|Middlewares?|Extensions|Infrastructure)\/|(^|\/)(Program|Startup|Global\.asax)(\.cs|\.vb)?$|\w(Config|Configuration|Registration|Extensions)\.(cs|vb)$/i;
const AREA_FIXED = ['Test code', 'Configuration files', 'Startup and configuration'];
const GENERIC = new Set(['customer', 'customers', 'client', 'clients', 'back', 'office', 'backoffice', 'front', 'frontend', 'portal', 'web', 'site', 'core', 'base',
  'common', 'shared', 'internal', 'external', 'my', 'crm', 'erp', 'new', 'old', 'legacy', 'service', 'services', 'controller', 'controllers', 'handler', 'handlers',
  'helper', 'helpers', 'index', 'main', 'page', 'pages', 'view', 'views', 'screen', 'screens', 'component', 'components', 'module', 'modules', 'feature', 'features',
  'post', 'pre', 'root', 'sp', 'usp', 'get', 'set', 'add', 'update', 'insert', 'delete', 'list', 'by', 'for', 'and', 'of', 'the', 'to', 'v1', 'v2', 'v3', 'api', 'apis']);
const FE_SKIP = new Set(['components', 'component', 'pages', 'views', 'screens', 'hooks', 'utils', 'helpers', 'src', 'app', 'containers', 'features', 'modules',
  'routes', 'router', 'layouts', 'layout', 'assets', 'styles', 'common', 'shared', 'store', 'redux', 'services', 'api']);
function areaWords(unit) {
  return String(unit)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 || w === '2fa');
}
function areaOf(unit, row) {
  const bare = String(unit).split(' / ').pop();
  if (AREA_FIXED.includes(bare)) return bare;
  if (row.projectKind === 'exe' || row.projectKind === 'service' || row.type === 'windows-service' || row.type === 'program') return 'Background programs and services';
  if (row.projectKind === 'library') return 'Shared libraries';
  const all = areaWords(bare);
  let kept = all.filter((w) => !GENERIC.has(w));
  if (!kept.length && row.file) kept = areaWords(path.basename(row.file).replace(/\.[^.]*$/, '')).filter((w) => !GENERIC.has(w));
  if (!kept.length) kept = all.filter((w) => w === 'api' || w === 'apis');
  const ks = kindsOf(kept.join(' ')).filter((k) => AREA_LABEL[k]);
  if (ks.length) return AREA_LABEL[ks.sort((a, b) => KIND_RANK[a] - KIND_RANK[b])[0]];
  if (row.projectKind === 'database' || /\.sql$/i.test(row.file || '')) return 'Database procedures';
  if (!kept.length) return bare;
  return kept.slice(0, 3).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

// ---------------------------------------------------------------- shared foundations and the registers (counted while reading; no AI)
// a foundation topic: [name, file-name rule, text rule, what a file found by name must also contain]
const PWLINE = /(password|passwd|pwd)[^\n]*(hash|HASHBYTES|bcrypt|pbkdf2|argon|SHA\d|MD5|salt)|(hash|HASHBYTES|bcrypt|pbkdf2|argon|SHA\d|MD5|salt)[^\n]*(password|passwd|pwd)/i;
const FOUNDATIONS = [
  ['Login and access filters', /(Authori[sz]\w*|Authent\w*|Permission\w*|Role\w*|Auth)(Attribute|Filter|Handler|Middleware|Policy|Guard)\.\w+$/i,
    /:\s*(ActionFilterAttribute|AuthorizeAttribute|AuthorizationFilterAttribute|IAuthorizationFilter|IAsyncAuthorizationFilter|AuthorizationHandler\b|AuthenticationHandler\b)|\bcanActivate\s*\(/],
  ['Base controllers and middleware', /(^|\/)Base\w*Controller\.(cs|vb)$|Middleware\.\w+$/i, /\bOnActionExecuting\s*\(|\bapp\.use\(\s*(async\s*)?\(?\s*req\b/],
  ['Crypto and tokens', /(Crypt\w*|Cipher\w*|Encrypt\w*|Decrypt\w*|Token\w*|Jwt\w*|Hash\w*)\.(cs|vb|js|ts|py|java|php)$/i,
    /JwtSecurityTokenHandler|require\(\s*['"]jsonwebtoken|\b(Aes|Rijndael|TripleDES|DES)\w*\.Create\b|RijndaelManaged|createCipheriv/, /Encrypt|Decrypt|ComputeHash|Cipher|HMAC|Sign|Jwt|Aes|Rijndael|createHmac|GetBytes/i],
  ['Password hashing', null, PWLINE],
  ['Files: upload and download', /(Upload\w*|Download\w*|FileHelper\w*|FileService\w*|Blob\w*|Storage\w*|Attachment\w*)\.(cs|vb|js|ts|py|java|php)$/i, /\.SaveAs\s*\(|\bIFormFile\b|\bmulter\s*\(/, /Save|Upload|Stream|Write|Download|Blob|File\./],
  ['Data access', /(DbHelper|DBHelper|DataAccess|DAL|Repository|SqlHelper|DbContext|Dapper)\w*\.(cs|vb|js|ts|py|java|php)$/i, /:\s*DbContext\b/],
  ['Startup and configuration', /(^|\/)(Program|Startup|RouteConfig|WebApiConfig|FilterConfig)\.(cs|vb)$|(^|\/)Global\.asax(\.cs|\.vb)?$|(^|\/)web\.config$|(^|\/)(server|app)\.(js|ts)$/i, null],
  ['Errors and logging', /(Exception\w*|Error\w*)(Filter|Handler|Middleware)\.\w+$|(^|\/)\w*(Logger|Logging)\w*\.(cs|vb|js|ts)$/i, /\bUseExceptionHandler\s*\(|Application_Error\s*\(/],
  ['Security headers and CORS', null, /Content-Security-Policy|X-Frame-Options|Strict-Transport-Security|\bUseCors\s*\(|\bAddCors\s*\(|\bUseHsts\s*\(|\bhelmet\s*\(/i],
];
const DATA_SIGNS = { Dapper: /\busing\s+Dapper\b|\.Query(Async|First\w*|Single\w*|Multiple\w*)?<[^>]+>\s*\(/, 'ADO.NET commands': /new\s+(Sql|OleDb|MySql|Npgsql|Oracle)Command\s*\(|\.CreateCommand\s*\(/,
  'Stored procedure calls': /CommandType\.StoredProcedure/, 'Entity Framework': /:\s*DbContext\b|\bDbSet</, 'ORM raw SQL': /\b(FromSqlRaw|ExecuteSqlRaw|ExecuteSqlCommand)\s*\(|\$(queryRawUnsafe|executeRawUnsafe)\b/,
  'Node, Python or Java ORM': /\b(sequelize|typeorm|prisma|knex|sqlalchemy|mongoose|hibernate)\b/i };
const CRYPTO_SIGNS = { MD5: /\bMD5(\.Create|CryptoServiceProvider)|createHash\(\s*['"]md5|hashlib\.md5/i, 'SHA-1': /\bSHA1(\.Create|Managed|CryptoServiceProvider)|createHash\(\s*['"]sha1|hashlib\.sha1/i,
  'SHA-256/512': /\bSHA(256|384|512)(\.Create|\.HashData|Managed|CryptoServiceProvider)|createHash\(\s*['"]sha(256|384|512)|hashlib\.sha(256|512)/i, 'HASHBYTES (database)': /HASHBYTES\s*\(/i,
  bcrypt: /\bbcrypt\b|BCrypt\.Net/i, PBKDF2: /Rfc2898DeriveBytes|KeyDerivation\.Pbkdf2|pbkdf2/i, Argon2: /argon2/i, 'Framework password hasher': /\bI?PasswordHasher\b|Membership\.(CreateUser|ValidateUser)|UserManager</,
  'Symmetric cipher (AES, DES)': /\b(Aes|Rijndael|TripleDES|DES)(\.Create|Managed|CryptoServiceProvider)\b|createCipheriv/ };
const count = (bag, project, sign) => {
  bag[project] = bag[project] || {};
  bag[project][sign] = (bag[project][sign] || 0) + 1;
};

// ---------------------------------------------------------------- walking
function walk(root) {
  const files = [];
  let skippedBig = 0;
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
    } catch (e) {
      continue;
    }
    for (const e of entries) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) stack.push(r);
        else if (e.name === '.github' || e.name === '.vscode') stack.push(r);
      } else if (e.isFile()) {
        if (SECRET_FILE.test(r)) files.push({ rel: r, secretFile: true });
        else if (TEXT_EXT.has(path.extname(e.name).toLowerCase()) && !/\.min\.js$/i.test(e.name)) {
          const size = fs.statSync(path.join(root, r)).size;
          if (size > MAX_FILE) skippedBig++;
          else files.push({ rel: r });
        }
      }
    }
  }
  files.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  return { files, skippedBig };
}
const readText = (abs) => fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '');
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

// ---------------------------------------------------------------- projects
function findProjects(root, files) {
  const projects = [];
  for (const f of files) {
    const base = path.basename(f.rel);
    const dir = path.posix.dirname(f.rel) === '.' ? '' : path.posix.dirname(f.rel);
    if (/\.(csproj|vbproj)$/i.test(base)) {
      const t = readText(path.join(root, f.rel));
      const name = base.replace(/\.(csproj|vbproj)$/i, '');
      const out = (/<OutputType>\s*(\w+)\s*</i.exec(t) || [])[1] || '';
      let kind = 'library';
      if (/Sdk\s*=\s*"Microsoft\.NET\.Sdk\.Web"/i.test(t) || /349C5851-65DF-11DA-9384-00065B846F21/i.test(t)) kind = 'web';
      else if (/^(exe|winexe)$/i.test(out)) kind = 'exe';
      if (/test/i.test(name) || /Microsoft\.NET\.Test\.Sdk|xunit|nunit|MSTest/i.test(t)) kind = 'test';
      const fwVer = (/<TargetFrameworkVersion>\s*v?([\d.]+)/i.exec(t) || [])[1];
      const fw = (/<TargetFrameworks?>\s*([^<]+)</i.exec(t) || [])[1];
      const stack = fwVer ? '.NET Framework ' + fwVer : fw ? '.NET (' + fw.trim() + ')' : '.NET';
      const refs = [...t.matchAll(/<ProjectReference\s+Include\s*=\s*"([^"]+)"/gi)].map((m) => path.basename(m[1].replace(/\\/g, '/')).replace(/\.(csproj|vbproj)$/i, ''));
      projects.push({ name, dir, kind, stack, refs });
    } else if (base === 'package.json' && !STATIC_DIR.test(dir) && !projects.some((p) => p.dir === dir)) {
      let pj = {};
      try {
        pj = JSON.parse(readText(path.join(root, f.rel)));
      } catch (e) {
        pj = {};
      }
      const deps = Object.assign({}, pj.dependencies || {}, pj.devDependencies || {});
      const has = (n) => Object.prototype.hasOwnProperty.call(deps, n);
      const tool = has('vite') ? ' (Vite)' : has('react-scripts') ? ' (Create React App)' : has('webpack') ? ' (webpack)' : '';
      let kind = 'web';
      let stack = 'Node.js';
      if (has('react-native') || has('expo')) [kind, stack] = ['mobile', 'React Native'];
      else if (has('next')) stack = 'Next.js';
      else if (has('@angular/core')) [kind, stack] = ['frontend', 'Angular'];
      else if (has('react')) [kind, stack] = ['frontend', 'React' + tool];
      else if (has('vue')) [kind, stack] = ['frontend', 'Vue' + tool];
      else if (has('svelte')) [kind, stack] = ['frontend', 'Svelte' + tool];
      projects.push({ name: pj.name || (dir || path.basename(root)), dir, kind, stack, refs: [] });
    } else if (/\.sqlproj$/i.test(base)) {
      projects.push({ name: base.replace(/\.sqlproj$/i, ''), dir, kind: 'database', stack: 'SQL Server database project', refs: [] });
    } else if (base === 'pubspec.yaml' && !projects.some((p) => p.dir === dir)) {
      projects.push({ name: dir || path.basename(root), dir, kind: 'mobile', stack: 'Flutter', refs: [] });
    } else if (base === 'AndroidManifest.xml' && !projects.some((p) => dir === p.dir || dir.startsWith(p.dir + '/'))) {
      const top = dir.replace(/\/(app\/)?src\/main$/, '');
      projects.push({ name: top || path.basename(root), dir: top, kind: 'mobile', stack: 'Android', refs: [] });
    } else if (/^(pom\.xml|build\.gradle|pyproject\.toml|requirements\.txt|composer\.json|go\.mod)$/.test(base) && !projects.some((p) => p.dir === dir)) {
      const stack = { 'pom.xml': 'Java', 'build.gradle': 'Java', 'pyproject.toml': 'Python', 'requirements.txt': 'Python', 'composer.json': 'PHP', 'go.mod': 'Go' }[base];
      projects.push({ name: dir || path.basename(root), dir, kind: 'web', stack, refs: [] });
    }
  }
  // web.config next to a library-type .NET Framework project means a web project (older project files)
  for (const p of projects) if (p.kind === 'library' && files.some((f) => f.rel === (p.dir ? p.dir + '/' : '') + 'Web.config' || f.rel.toLowerCase() === ((p.dir ? p.dir + '/' : '') + 'web.config').toLowerCase())) p.kind = 'web';
  projects.sort((a, b) => b.dir.length - a.dir.length);
  return projects;
}
function projectOf(projects, rel) {
  for (const p of projects) if (!p.dir || rel === p.dir || rel.startsWith(p.dir + '/')) return p;
  return null;
}

// ---------------------------------------------------------------- login rules from web.config files (ASP.NET)
function webConfigRules(root, files) {
  const rules = [];
  for (const f of files.filter((x) => /(^|\/)web\.config$/i.test(x.rel))) {
    const t = readText(path.join(root, f.rel));
    const scope = path.posix.dirname(f.rel) === '.' ? '' : path.posix.dirname(f.rel);
    const rootText = t.replace(/<location\b[\s\S]*?<\/location>/gi, (m) => m.replace(/[^\n]/g, ' '));
    const add = (text, offset, sub) => {
      const a = /<authorization>([\s\S]*?)<\/authorization>/i.exec(text);
      if (!a) return;
      const first = /<(allow|deny)\s+users\s*=\s*"([^"]*)"/i.exec(a[1]);
      if (!first) return;
      const deniesAnon = /<deny\s+users\s*=\s*"[^"]*[?*]/i.test(a[1]);
      const allowsAll = first[1].toLowerCase() === 'allow' && /[*?]/.test(first[2]);
      const value = allowsAll ? 'anonymous' : deniesAnon ? 'required' : null;
      if (!value) return;
      const p = [scope, sub].filter(Boolean).join('/');
      rules.push({ scope: p, value, evidence: f.rel + ':' + lineAt(t, offset + a.index) });
    };
    add(rootText, 0, '');
    for (const m of t.matchAll(/<location\s+path\s*=\s*"([^"]*)"[\s\S]*?<\/location>/gi)) add(m[0], m.index, m[1].replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''));
  }
  return rules;
}
function ruleFor(rules, rel) {
  let best = null;
  for (const r of rules) {
    const inScope = !r.scope || rel === r.scope || rel.startsWith(r.scope + '/');
    if (inScope && (!best || r.scope.length > best.scope.length)) best = r;
  }
  return best;
}

// ---------------------------------------------------------------- entry points
const ACTION_RETURN = /\b(ActionResult|IActionResult|IHttpActionResult|HttpResponseMessage|JsonResult|ViewResult|PartialViewResult|FileResult|ContentResult|RedirectResult|IResult|Task)\b/;
// the project's own login or permission attribute ([Authorized], [RolePermission], [CustomAuth]): "code-check", the agent
// confirms what it really checks; the standard [Authorize] and [AllowAnonymous] are read above it
function customAuth(attrs) {
  for (const m of String(attrs).matchAll(/\[\s*(?:[\w.]+\.)?(\w+)|,\s*(\w+)\s*(?=[(\],])/g)) {
    const n = m[1] || m[2];
    if (n && !/^(Authorize|AllowAnonymous|SessionState)$/.test(n) && /(authori[sz]|authent|permission|role|login|session|secur)/i.test(n)) return n;
  }
  return null;
}
function controllerEntries(text, rel) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let pending = [];
  let cls = null;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    let line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith("'")) continue;
    const inline = /^((?:\[[^\]]*\]\s*)+)(public\b.*)$/i.exec(line); // [Attr] public IActionResult X() on one line
    if (inline) {
      pending.push(inline[1].trim());
      line = inline[2];
    }
    if (!inline && /^\[.*\]$|^\[[A-Za-z]/.test(line) || /^<[A-Z][\w.]*(\(.*\))?>\s*_?$/.test(line)) {
      pending.push(line);
      continue;
    }
    const c = /\bclass\s+(\w+)/i.exec(line);
    if (c) {
      const isCtl = /Controller$/.test(c[1]) || /(:|Inherits)\s*\w*(Api)?Controller(Base)?\b/.test(line);
      cls = isCtl ? { name: c[1], attrs: pending.join(' '), line: i + 1 } : null;
      pending = [];
      continue;
    }
    if (cls) {
      const m = /^public\s+(?:(?:async|virtual|override|static|new)\s+)*([\w<>[\],.?\s]+?)\s+(\w+)\s*\(/.exec(line) || /^Public\s+(?:Async\s+)?(?:Overridable\s+)?Function\s+(\w+)\s*\([^)]*\)\s*As\s+([\w(). ]+)/.exec(line);
      if (m) {
        const vb = /^Public\s/.test(line) && /Function/.test(line);
        const ret = vb ? m[2] : m[1];
        const name = vb ? m[1] : m[2];
        const attrs = pending.join(' ');
        const httpAttr = /\b(Http(Get|Post|Put|Delete|Patch)|Route|AcceptVerbs)\b/.test(attrs);
        if (name !== cls.name && (httpAttr || ACTION_RETURN.test(ret)) && !/\bNonAction\b/.test(attrs)) {
          const ctl = cls.name.replace(/Controller$/, '');
          const prefix = (/\b(?:Route|RoutePrefix)\s*\(\s*"([^"]*)"/.exec(cls.attrs) || [])[1];
          const own = (/\b(?:Http(?:Get|Post|Put|Delete|Patch)|Route)\s*\(\s*"([^"]*)"/.exec(attrs) || [])[1];
          let route = own && own.startsWith('/') ? own : [prefix, own].filter((x) => x !== undefined && x !== '').join('/');
          if (!route) route = ctl + '/' + name;
          route = '/' + route.replace(/\[controller\]/gi, ctl).replace(/\[action\]/gi, name).replace(/^\/+/, '');
          let login = null;
          let evidence = rel + ':' + (i + 1);
          const own2 = customAuth(attrs);
          const cls2 = customAuth(cls.attrs);
          if (/\bAllowAnonymous\b/.test(attrs)) login = 'anonymous';
          else if (/\bAuthorize\b/.test(attrs)) login = 'required';
          else if (own2) [login, evidence] = ['code-check', rel + ':' + (i + 1) + ' [' + own2 + ']'];
          else if (/\bAllowAnonymous\b/.test(cls.attrs)) [login, evidence] = ['anonymous', rel + ':' + cls.line];
          else if (/\bAuthorize\b/.test(cls.attrs)) [login, evidence] = ['required', rel + ':' + cls.line];
          else if (cls2) [login, evidence] = ['code-check', rel + ':' + cls.line + ' [' + cls2 + ']'];
          out.push({ type: 'action', label: ctl + '.' + name, route, line: i + 1, login, evidence, words: ctl + ' ' + name + ' ' + route });
        }
      }
    }
    pending = [];
  }
  return out;
}
function mappedRoutes(text) {
  const out = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /\.(Map(?:Get|Post|Put|Delete|Patch|Methods)?)\s*\(\s*\$?@?"([^"]+)"/.exec(lines[i]);
    if (!m) continue;
    const stmt = lines.slice(i, i + 6).join(' ').split(';')[0];
    const login = /\.AllowAnonymous\s*\(/.test(stmt) ? 'anonymous' : /\.RequireAuthorization\s*\(/.test(stmt) ? 'required' : null;
    out.push({ type: 'route', label: m[1] + ' ' + m[2], route: m[2], line: i + 1, login, evidence: null, words: m[2] });
  }
  return out;
}
function otherRoutes(text, ext) {
  const out = [];
  const lines = text.split(/\r?\n/);
  const AUTHY = /\b(auth\w*|requireAuth|isAuthenticated|ensureAuthenticated|passport\.authenticate|verifyToken|jwt\w*|login_required|permission_required|jwt_required|Depends\([^)]*(user|auth))/i;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    if (/^\.(js|ts|mjs|cjs)$/.test(ext) && (m = /\b(app|router|\w+Router|api)\.(get|post|put|delete|patch|all)\(\s*['"`]([^'"`]+)['"`]\s*,(.*)$/.exec(l))) {
      out.push({ type: 'route', label: m[2].toUpperCase() + ' ' + m[3], route: m[3], line: i + 1, login: AUTHY.test(m[4]) ? 'code-check' : 'none-found', words: m[3] });
    } else if (ext === '.py' && (m = /^\s*@\s*[\w.]+\.(route|get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/.exec(l))) {
      const near = lines.slice(Math.max(0, i - 3), i + 4).join(' ');
      out.push({ type: 'route', label: m[1].toUpperCase() + ' ' + m[2], route: m[2], line: i + 1, login: AUTHY.test(near) ? 'code-check' : 'none-found', words: m[2] });
    } else if (/^\.(java|kt)$/.test(ext) && (m = /@(Get|Post|Put|Delete|Patch|Request)Mapping\b\s*(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?"([^"]*)")?/.exec(l)) && !/^\s*@RequestMapping[^\n]*\n?\s*(public\s+)?class/.test(lines.slice(i, i + 2).join('\n'))) {
      const near = lines.slice(Math.max(0, i - 3), i + 1).join(' ');
      const route = m[2] || '(see the class mapping)';
      out.push({ type: 'route', label: m[1].toUpperCase() + ' ' + route, route, line: i + 1, login: /@(PreAuthorize|Secured|RolesAllowed)\b/.test(near) ? 'required' : 'none-found', words: route });
    }
  }
  return out;
}

// screens of a front end or an app (client routes): the way in for a user; a client-side guard is no protection on its own
function clientRoutes(text) {
  if (!/<Route\b|createBrowserRouter|createRouter|RouterModule|useRoutes|routes\s*[:=]|\bpath\s*:/.test(text)) return [];
  const out = [];
  const lines = text.split(/\r?\n/);
  const GUARD = /(Private|Protected|Auth|Guard|RequireAuth|canActivate|requiresAuth|isLoggedIn|isAuthenticated)/;
  const routerFile = /<Routes\b|createBrowserRouter|createRouter|RouterModule|useRoutes|\broutes\s*[:=]\s*\[/.test(text);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.length > MAX_LINE) continue;
    const m = /<Route\b[^>]*\bpath\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*([\w.$\[\]'"]+)\s*\})/.exec(l) || (routerFile && /^\s*\{?\s*path\s*:\s*(?:"([^"]*)"|'([^']*)'|([A-Za-z_$][\w.$]*))/.exec(l));
    if (!m) continue;
    const route = m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3];
    if (route === undefined || route === '*') continue;
    out.push({ type: 'screen', label: 'screen ' + (route || '(index)'), route: /^[\w.$\[\]'"]+$/.test(route) && !/^\//.test(route) && /[A-Z_.]/.test(route) ? '{' + route + '}' : route,
      line: i + 1, login: 'n/a', evidence: null, note: GUARD.test(l) ? 'client guard only' : null, words: route.replace(/[{}$.\[\]'"_]/g, ' ') });
  }
  return out;
}

// ---------------------------------------------------------------- inventory
function inventory(itemDir, folderArgs, mapFile) {
  const folders = folderArgs.map((f) => needDir(f, 'code folder'));
  const item = path.resolve(itemDir);
  if (!fs.existsSync(item)) fail(1, 'item folder not found: ' + item);
  for (const f of folders) if (item === f || item.startsWith(f + path.sep)) fail(1, 'the item folder is inside a code folder; refusing to write there: ' + item);
  let map = null;
  if (mapFile) {
    try {
      map = JSON.parse(readText(path.resolve(mapFile)));
    } catch (e) {
      fail(1, 'the security map cannot be read as JSON: ' + mapFile);
    }
    if (!map || !Array.isArray(map.modules)) fail(1, 'the security map has no "modules" list: ' + mapFile);
    for (const m of map.modules) m._re = (m.match || []).map(globRe);
  }
  const names = new Map();
  const result = { version: 1, created: new Date().toISOString(), folders: [], projects: [], entries: [], hits: [], skippedBig: 0, secretFiles: [], foundations: [], data: {}, crypto: {} };
  let ep = 0;
  let h = 0;
  for (const root of folders) {
    let fname = path.basename(root);
    if (names.has(fname)) fname = fname + '-' + (names.get(fname) + 1);
    names.set(path.basename(root), (names.get(path.basename(root)) || 0) + 1);
    const { files, skippedBig } = walk(root);
    result.skippedBig += skippedBig;
    const projects = findProjects(root, files);
    const stacks = [...new Set(projects.map((p) => p.stack))];
    const isIis = files.some((f) => /(^|\/)web\.config$/i.test(f.rel));
    result.folders.push({ name: fname, path: root, stack: stacks.length ? stacks.join(', ') : 'unknown', iis: isIis, files: files.length });
    for (const p of projects) result.projects.push({ folder: fname, name: p.name, dir: p.dir, kind: p.kind, stack: p.stack, refs: p.refs, usedBy: 0 });
    const wcRules = webConfigRules(root, files);
    const globalAuth = new Map();
    for (const f of files.filter((x) => !x.secretFile && /\.(cs|vb)$/i.test(x.rel))) {
      const t = readText(path.join(root, f.rel));
      const m = /new\s+AuthorizeFilter\b|Filters\.Add\(\s*new\s+AuthorizeAttribute|FallbackPolicy\s*=|AuthorizeFolder\(\s*"\/"\s*\)/i.exec(t);
      const p = projectOf(projects, f.rel);
      if (m && p && !globalAuth.has(p)) globalAuth.set(p, f.rel + ':' + lineAt(t, m.index));
    }
    const pushEntry = (e, rel, p) => {
      const key = fname + '/' + rel;
      let login = e.login;
      let evidence = e.evidence || (login ? key + ':' + e.line + (e.note ? ' (' + e.note + ')' : '') : null);
      if (!login && p && globalAuth.has(p)) [login, evidence] = ['required', fname + '/' + globalAuth.get(p)];
      if (!login) [login, evidence] = ['none-found', null];
      if (evidence && !evidence.startsWith(fname + '/')) evidence = fname + '/' + evidence;
      result.entries.push({ id: 'EP' + ++ep, folder: fname, file: rel, line: e.line || 1, type: e.type, label: e.label, route: e.route || '', login, evidence,
        project: p ? p.name : '(no project)', projectKind: p ? p.kind : 'unknown', words: (e.words || '') + ' ' + rel });
    };
    for (const f of files) {
      const p = projectOf(projects, f.rel);
      const key = fname + '/' + f.rel;
      if (f.secretFile) {
        result.secretFiles.push(key);
        result.hits.push({ id: 'H' + ++h, rule: 'secret-file-in-repo', area: 'M', weight: 'high', folder: fname, file: f.rel, lines: [1], names: [],
          meaning: 'a file that usually holds secrets or keys is in the code folder (not read)', project: p ? p.name : '(no project)', projectKind: p ? p.kind : 'unknown' });
        continue;
      }
      // test code: no entry points and only the secret rules (a real secret in a test file is still a leak)
      const isTest = (p && p.kind === 'test') || /(^|\/)(tests?|__tests__|specs?)\//i.test(f.rel) || /\.(test|spec)\.[jt]sx?$/i.test(f.rel);
      const ext = path.extname(f.rel).toLowerCase();
      const text = readText(path.join(root, f.rel));
      // entry points
      if (isTest) {
        // none
      } else if (/^\.(aspx|ashx|asmx|svc)$/.test(ext)) {
        const relToProject = p && p.dir ? f.rel.slice(p.dir.length + 1) : f.rel;
        const r = ruleFor(wcRules, f.rel);
        let login = r ? r.value : null;
        let evidence = r ? fname + '/' + r.evidence : null;
        const behind = [f.rel + '.cs', f.rel + '.vb', f.rel].map((x) => path.join(root, x)).find((x) => fs.existsSync(x) && x !== path.join(root, f.rel)) || null;
        const codeText = behind ? readText(behind) : ext === '.ashx' || ext === '.asmx' ? text : '';
        if (login !== 'required' && /IsAuthenticated|IsInRole|Roles\.IsUserInRole|\[\s*Authorize|PrincipalPermission/.test(codeText)) [login, evidence] = ['code-check', key];
        pushEntry({ type: { '.aspx': 'page', '.ashx': 'handler', '.asmx': 'service', '.svc': 'service' }[ext], label: relToProject, route: '/' + relToProject, line: 1, login, evidence, words: relToProject }, f.rel, p);
      } else if (/^\.(cs|vb)$/.test(ext)) {
        if (/\bclass\s+\w+Controller\b|(:|Inherits)\s*\w*(Api)?Controller(Base)?\b/i.test(text)) for (const e of controllerEntries(text, key)) pushEntry(e, f.rel, p);
        if (/\.Map(Get|Post|Put|Delete|Patch|Methods)?\s*\(\s*\$?@?"/.test(text)) for (const e of mappedRoutes(text)) pushEntry(e, f.rel, p);
        const svc = /\bclass\s+(\w+)\s*(:|Inherits)\s*ServiceBase\b/i.exec(text);
        if (svc) pushEntry({ type: 'windows-service', label: svc[1], line: lineAt(text, svc.index), login: 'n/a', evidence: key + ':' + lineAt(text, svc.index), words: svc[1] }, f.rel, p);
      } else if (p && (p.kind === 'frontend' || p.kind === 'mobile') && /^\.(js|jsx|ts|tsx|mjs|vue|svelte)$/.test(ext)) {
        for (const e of clientRoutes(text)) pushEntry(e, f.rel, p);
      } else if (/^\.(js|ts|mjs|cjs|py|java|kt)$/.test(ext)) {
        for (const e of otherRoutes(text, ext)) pushEntry(e, f.rel, p);
      } else if (ext === '.php' && !/(^|\/)(lib|libs|include|includes|src|config|tests?)\//i.test(f.rel)) {
        const login = /\$_SESSION\b[\s\S]{0,400}header\(\s*['"]Location/i.test(text) ? 'code-check' : null;
        pushEntry({ type: 'page', label: f.rel, route: '/' + f.rel, line: 1, login, evidence: login ? key : null, words: f.rel }, f.rel, p);
      }
      // shared foundations and the register counts (not for test code)
      if (!isTest) {
        const pn = p ? p.name : '(no project)';
        for (const [topic, byName, byText, nameNeeds] of FOUNDATIONS) if ((byName && byName.test(f.rel) && (!nameNeeds || nameNeeds.test(text))) || (byText && (CODE.test(f.rel) || /\.(sql|config)$/i.test(f.rel)) && byText.test(text))) result.foundations.push({ topic, folder: fname, file: f.rel, project: pn });
        if (CODE.test(f.rel)) for (const [sign, re] of Object.entries(DATA_SIGNS)) if (re.test(text)) count(result.data, pn, sign);
        if (CODE.test(f.rel) || /\.sql$/i.test(f.rel)) for (const [sign, re] of Object.entries(CRYPTO_SIGNS)) if (re.test(text)) count(result.crypto, pn, sign);
      }
      // pattern hits: one row per rule and file
      const lines = text.split(/\r?\n/);
      for (const rule of RULES) {
        if (!rule.ext.test(f.rel)) continue;
        if (isTest && !rule.secret) continue;
        if (rule.kinds && !(p && rule.kinds.includes(p.kind))) continue;
        const at = [];
        const hitNames = [];
        for (let i = 0; i < lines.length; i++) {
          const l = lines[i];
          if (l.length > MAX_LINE) continue;
          if (rule.re.some((re) => re.test(l))) {
            at.push(i + 1);
            if (rule.nameRe) {
              const nm = rule.nameRe.exec(l);
              const n = nm && (nm[1] || nm[2]);
              if (n && !hitNames.includes(n)) hitNames.push(n);
            }
          }
        }
        if (at.length) result.hits.push({ id: 'H' + ++h, rule: rule.id, area: rule.area, weight: rule.weight, folder: fname, file: f.rel, lines: at.slice(0, 50), more: Math.max(0, at.length - 50),
          names: hitNames.slice(0, 10), meaning: rule.meaning, project: p ? p.name : '(no project)', projectKind: p ? p.kind : 'unknown', testCode: isTest });
      }
    }
    // every project gets at least one row, so no project can drop out of the assessment unseen
    for (const p of projects.filter((x) => x.kind !== 'exe' && x.kind !== 'test')) {
      const has = (r) => r.folder === fname && r.project === p.name;
      if (['frontend', 'mobile', 'database'].includes(p.kind) || (!result.entries.some(has) && !result.hits.some(has)))
        result.entries.push({ id: 'EP' + ++ep, folder: fname, file: p.dir || '.', line: 1, type: 'project', label: p.name, route: '', login: 'n/a',
          evidence: 'the project as a whole: its build, settings, dependencies and the code no rule found', project: p.name, projectKind: p.kind, words: p.name });
    }
    // programs
    for (const p of projects.filter((x) => x.kind === 'exe')) {
      result.entries.push({ id: 'EP' + ++ep, folder: fname, file: p.dir || '.', line: 1, type: 'program', label: p.name, route: '', login: 'n/a', evidence: null,
        project: p.name, projectKind: 'exe', words: p.name });
    }
  }
  // shared libraries: how many projects use each one
  for (const p of result.projects) p.usedBy = result.projects.filter((q) => q.refs.includes(p.name)).length;
  // modules
  const assign = (row, text, routeText, projectKind) => {
    if (map) {
      const key = row.folder + '/' + row.file;
      const hit = map.modules.find((m) => m._re.some((re) => re.test(key) || (routeText && re.test('route:' + routeText))));
      if (hit) {
        row.module = hit.name;
        row.kinds = hit.kinds && hit.kinds.length ? hit.kinds : kindsOf(hit.name, projectKind);
        row.moduleSource = 'map';
        return;
      }
    }
    row.module = text;
    row.kinds = null;
    row.moduleSource = 'proposed';
  };
  const multiProject = new Set(result.projects.map((p) => p.name)).size > 1;
  const proposeName = (row) => {
    const proj = row.project;
    const relToProject = (() => {
      const pr = result.projects.find((p) => p.name === proj && p.folder === row.folder);
      return pr && pr.dir && row.file.startsWith(pr.dir + '/') ? row.file.slice(pr.dir.length + 1) : row.file;
    })();
    let name;
    if (row.projectKind === 'exe' || row.projectKind === 'service' || row.projectKind === 'library') name = proj;
    else if (row.type === 'action') name = row.label.split('.')[0];
    else if (row.route && /^\/?api\//i.test(row.route)) name = 'API ' + (row.route.replace(/^\/?api\//i, '').split(/[/{?]/)[0] || 'root');
    else if (row.type === 'route') name = row.route.replace(/^\//, '').split(/[/{?:]/)[0] || 'root routes';
    else if (row.rule && row.testCode) name = 'Test code';
    else if (row.rule && (CONFIG.test(row.file) || row.rule === 'secret-file-in-repo')) name = 'Configuration files';
    else if (row.rule && (row.startup || STARTUP_FILE.test(row.file))) name = 'Startup and configuration';
    else if (row.type === 'project') name = proj;
    else if (row.type === 'screen' && /[A-Za-z]/.test(row.route)) name = /^\{/.test(row.route) ? row.route.replace(/[{}]/g, '').split('.').pop() : row.route.replace(/^\//, '').split(/[/:?]/)[0];
    else if (row.projectKind === 'database' || /\.sql$/i.test(row.file)) name = path.basename(row.file).replace(/\.sql$/i, '').replace(/^(dbo\.)?(usp|sp)_?/i, '');
    else if (row.projectKind === 'frontend' || row.projectKind === 'mobile') {
      const dirs = relToProject.split('/').slice(0, -1);
      name = [...dirs].reverse().find((x) => !FE_SKIP.has(x.toLowerCase())) || proj;
    } else {
      const parts = relToProject.split('/');
      const skip = ['controllers', 'pages', 'views', 'app_code', 'src', 'app', 'web', 'site', 'public', 'services', 'handlers'];
      const dir = parts.slice(0, -1).find((x) => !skip.includes(x.toLowerCase()));
      name = dir || (parts.length > 1 ? parts[parts.length - 2] : 'root pages');
    }
    return multiProject && name !== proj && proj !== '(no project)' ? proj + ' / ' + name : name;
  };
  for (const e of result.entries) assign(e, proposeName(e), e.route, e.projectKind);
  for (const x of result.hits) {
    // a hit belongs to the module of the entry points in its file; a file that serves several modules (a startup file) gets its own module
    const inFile = result.entries.filter((e) => e.folder === x.folder && e.file === x.file);
    const sameFile = new Set(inFile.map((e) => e.module)).size === 1 ? inFile[0] : null;
    if (inFile.length && !sameFile) x.startup = true;
    if (sameFile && sameFile.moduleSource === 'map') [x.module, x.kinds, x.moduleSource] = [sameFile.module, sameFile.kinds, 'map'];
    else if (map) assign(x, sameFile ? sameFile.module : proposeName(x), '', x.projectKind);
    else [x.module, x.kinds, x.moduleSource] = [sameFile ? sameFile.module : proposeName(x), null, 'proposed'];
  }
  // the unit (controller, folder, screen group, procedure) becomes part of a business area; a map name wins; excluded projects stay counted
  const excluded = map && Array.isArray(map.exclude) ? map.exclude.map(globRe) : [];
  for (const r of [...result.entries, ...result.hits]) {
    r.unit = r.module;
    if (excluded.some((re) => re.test(r.project))) [r.module, r.kinds, r.moduleSource, r.excluded] = ['Excluded projects', ['other'], 'map', true];
    else if (r.moduleSource !== 'map') r.module = areaOf(r.unit, r);
  }
  // kinds of proposed modules: from all the words of their rows
  const byModule = new Map();
  for (const r of [...result.entries, ...result.hits]) {
    if (!byModule.has(r.module)) byModule.set(r.module, []);
    byModule.get(r.module).push(r);
  }
  result.modules = [];
  for (const [name, rows] of byModule) {
    const src = rows.some((r) => r.moduleSource === 'map') ? 'map' : 'proposed';
    let kinds = (rows.find((r) => r.kinds) || {}).kinds;
    if (!kinds) {
      // the kinds of the name, plus a kind shared by enough rows (a few action names must not tag a 200-action controller)
      const pk = rows[0].projectKind;
      const texts = rows.map((r) => ((r.words || '') + ' ' + (r.route || '')).trim()).filter(Boolean);
      const need = texts.length < 4 ? 1 : Math.max(2, Math.ceil(texts.length * 0.2));
      const counts = new Map();
      for (const t of texts) for (const k of kindsOf(t)) counts.set(k, (counts.get(k) || 0) + 1);
      const fromRows = [...counts].filter(([k, n]) => k !== 'other' && n >= need).map(([k]) => k);
      kinds = kindsOf(name.split(' / ').pop() + ' ' + fromRows.map((k) => KINDS.find((x) => x.kind === k).words[0]).join(' '), pk);
      if (ALWAYS.test(name) || rows.every((r) => r.id.startsWith('H') && (CONFIG.test(r.file) || r.rule === 'secret-file-in-repo' || r.startup))) kinds = ['server'];
      if (rows.some((r) => /^\/?api\//i.test(r.route || '') || r.type === 'service') && !kinds.includes('apis')) kinds = kinds.filter((k) => k !== 'other').concat('apis');
    }
    for (const r of rows) r.kinds = kinds;
    const projs = [...new Set(rows.map((r) => r.project))];
    const units = new Set(rows.map((r) => r.unit)).size;
    result.modules.push({ name, project: projs.length === 1 ? projs[0] : '(several)', projects: projs, units, excluded: rows.some((r) => r.excluded) || undefined, kinds, source: src, entries: rows.filter((r) => r.id.startsWith('EP')).length, hits: rows.filter((r) => r.id.startsWith('H')).length,
      open: rows.filter((r) => r.id.startsWith('EP') && (r.login === 'anonymous' || r.login === 'none-found')).length });
  }
  for (const r of result.entries) delete r.words;
  for (const r of [...result.entries, ...result.hits]) {
    delete r.moduleSource;
    delete r.startup;
    delete r.excluded;
  }
  result.modules = orderModules(result);
  fs.writeFileSync(path.join(item, '01-inventory.json'), JSON.stringify(result, null, 1) + '\n');
  fs.writeFileSync(path.join(item, '01-inventory.md'), inventoryMd(result));
  const open = result.entries.filter((e) => e.login === 'anonymous' || e.login === 'none-found').length;
  console.log(`inventory: ${result.folders.length} code folder(s), ${result.projects.length} project(s), ${result.entries.length} entry points (${open} anonymous or with no login rule found), ${result.hits.length} pattern hits, ${result.modules.length} modules`);
  if (result.skippedBig) console.log(`skipped: ${result.skippedBig} file(s) over 1 MB (not read)`);
  console.log('written: ' + path.join(item, '01-inventory.json'));
  console.log('written: ' + path.join(item, '01-inventory.md'));
}

// ---------------------------------------------------------------- ranking
function rowScore(r, moduleKinds) {
  const base = 13 - bestRank(moduleKinds || r.kinds || ['other']);
  if (r.id.startsWith('EP')) return base + (LOGIN_SCORE[r.login] || 0) + (SENSITIVE.test(r.label + ' ' + r.route + ' ' + r.file) ? 3 : 0);
  return base + WEIGHT[r.weight] + (SENSITIVE.test(r.file) ? 2 : 0);
}
const ALWAYS = /(^|\/ )(Startup and configuration|Configuration files)$/;
function orderModules(inv, first) {
  const firstNames = (first || []).map((x) => x.toLowerCase());
  const scored = inv.modules.map((m) => {
    const reasons = ['kind ' + m.kinds.join(' + ') + ' (base rank ' + bestRank(m.kinds) + ')'];
    let s = 13 - bestRank(m.kinds);
    if (m.open > 0) {
      s += 3;
      reasons.push(m.open + ' entry point(s) anonymous or with no login rule found');
    }
    if (m.kinds.some((k) => ['payments', 'accounts', 'signup-login', 'authentication'].includes(k))) {
      s += 2;
      reasons.push('money, accounts or login data');
    }
    if (m.entries >= 20 || m.hits >= 10) {
      s += 1;
      reasons.push('large (' + m.entries + ' entry points, ' + m.hits + ' hits)');
    }
    if (m.excluded) {
      s -= 1000;
      reasons.unshift('excluded by the map (counted, not assessed)');
    }
    if (ALWAYS.test(m.name)) {
      s += 20;
      reasons.unshift('always assessed with its project (global login, API description, CORS, errors, secrets)');
    }
    if (firstNames.includes(m.name.toLowerCase())) {
      s += 100;
      reasons.unshift('named first by the user');
    }
    return Object.assign({}, m, { score: s, reasons });
  });
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored;
}
function loadInv(itemDir) {
  const f = path.join(needDir(itemDir, 'item folder'), '01-inventory.json');
  if (!fs.existsSync(f)) fail(1, 'no 01-inventory.json in the item folder: run "inventory" first');
  return JSON.parse(readText(f));
}
function marks(itemDir) {
  const out = new Map();
  const conflicts = [];
  for (const f of fs.readdirSync(itemDir).filter((x) => /^03-findings-.*\.md$/i.test(x)).sort()) {
    const lines = readText(path.join(itemDir, f)).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const m = /^\|\s*(EP\d+|H\d+)\s*\|\s*(OK|V\d+(?:\s*,\s*V\d+)*|not reachable)\s*\|/i.exec(lines[i]);
      if (!m) continue;
      const v = /^V/i.test(m[2]) ? m[2].toUpperCase().replace(/\s+/g, '') : m[2].toLowerCase() === 'ok' ? 'OK' : 'not reachable';
      const old = out.get(m[1].toUpperCase());
      if (old && old.verdict !== v) conflicts.push(m[1] + ' (' + old.where + ': ' + old.verdict + '; ' + f + ':' + (i + 1) + ': ' + v + ')');
      out.set(m[1].toUpperCase(), { verdict: v, where: f + ':' + (i + 1) });
    }
  }
  return { out, conflicts };
}

// ---------------------------------------------------------------- the md file
const cell = (t) => String(t === undefined || t === null ? '' : t).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
function inventoryMd(inv) {
  const L = [];
  L.push('# Inventory (written by attack-surface.js; do not edit)', '');
  L.push('Created: ' + inv.created + '. The login rule and the hits are what the text shows, not a verdict: every row is confirmed in the code.', '');
  L.push('## Code folders', '', '| Folder | Stack | IIS (web.config found) | Files read |', '|---|---|---|---|');
  for (const f of inv.folders) L.push(`| ${cell(f.name)} | ${cell(f.stack)} | ${f.iis ? 'yes' : 'no'} | ${f.files} |`);
  L.push('', '## Projects', '', '| Folder | Project | Kind | Stack | Used by (projects) |', '|---|---|---|---|---|');
  for (const p of inv.projects) L.push(`| ${cell(p.folder)} | ${cell(p.name)} | ${p.kind} | ${cell(p.stack)} | ${p.usedBy} |`);
  L.push('', '## Modules (proposed order)', '', '| # | Module | Kinds | Source | Entry points | Anonymous or no rule found | Hits |', '|---|---|---|---|---|---|---|');
  inv.modules.forEach((m, i) => L.push(`| ${i + 1} | ${cell(m.name)} | ${m.kinds.join(', ')} | ${m.source} | ${m.entries} | ${m.open} | ${m.hits} |`));
  const big = inv.entries.length + inv.hits.length > MD_ROWS;
  if (big) L.push('', `The rows (${inv.entries.length + inv.hits.length}) are not listed here: they are in 01-inventory.json; "attack-surface.js next" gives a module's rows.`);
  for (const m of big ? [] : inv.modules) {
    L.push('', '## Module: ' + m.name, '');
    const es = inv.entries.filter((e) => e.module === m.name);
    if (es.length) {
      L.push('| ID | Entry point | Type | Route | Login rule as found | Evidence | Where |', '|---|---|---|---|---|---|---|');
      for (const e of es) L.push(`| ${e.id} | ${cell(e.label)} | ${e.type} | ${cell(e.route)} | ${e.login} | ${cell(e.evidence || '-')} | ${cell(e.folder + '/' + e.file + ':' + e.line)} |`);
    }
    const hs = inv.hits.filter((x) => x.module === m.name);
    if (hs.length) {
      if (es.length) L.push('');
      L.push('| ID | Pattern | Area | Weight | Where (lines) | Setting names | Meaning |', '|---|---|---|---|---|---|---|');
      for (const x of hs) L.push(`| ${x.id} | ${x.rule} | ${x.area} | ${x.weight} | ${cell(x.folder + '/' + x.file + ':' + x.lines.join(',') + (x.more ? ' (+' + x.more + ' more)' : ''))} | ${cell(x.names.join(', ') || '-')} | ${cell(x.meaning)} |`);
    }
  }
  if (inv.secretFiles.length) L.push('', '## Files that usually hold secrets (names only, not read)', '', ...inv.secretFiles.map((s) => '- ' + s));
  if (inv.skippedBig) L.push('', `Skipped: ${inv.skippedBig} file(s) over 1 MB were not read.`);
  return L.join('\n') + '\n';
}

// ---------------------------------------------------------------- commands
const argv = process.argv.slice(2);
const action = argv[0];
const rest = argv.slice(1);
const pos = positional(rest);

if (action === 'inventory') {
  const folders = opt(rest, '--folder', true);
  if (!pos[0] || !folders.length) fail(1, 'use  inventory <item folder> --folder <code folder> [--folder ...] [--map <security-map.json>]');
  inventory(pos[0], folders, opt(rest, '--map'));
} else if (action === 'modules') {
  const inv = loadInv(pos[0]);
  const first = (opt(rest, '--first') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const projs = (opt(rest, '--projects') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const top = parseInt(opt(rest, '--top') || '0', 10) || 0;
  const list = orderModules(inv, first).filter((m) => !projs.length || (m.projects || [m.project]).some((p) => projs.includes(String(p).toLowerCase())));
  const shown = top ? list.filter((m, i) => i < top || ALWAYS.test(m.name) || first.some((f) => f.toLowerCase() === m.name.toLowerCase())) : list;
  shown.forEach((m, i) => console.log(`${i + 1}. ${m.name} | ${m.kinds.join(', ')} | ${m.entries} entry points, ${m.open} open, ${m.hits} hits | ${m.units || 1} units in ${(m.projects || [m.project]).length} project(s): ${(m.projects || [m.project]).slice(0, 4).join(', ')}${(m.projects || []).length > 4 ? ' and more' : ''} | ${m.reasons.join('; ')}`));
  if (shown.length < list.length) console.log(`more: ${list.length - shown.length} modules not shown (lower in the order)`);
} else if (action === 'projects') {
  const inv = loadInv(pos[0]);
  const mods = orderModules(inv);
  const out = inv.projects
    .map((p) => {
      const es = inv.entries.filter((e) => e.project === p.name && e.folder === p.folder);
      const hs = inv.hits.filter((x) => x.project === p.name && x.folder === p.folder);
      const ms = mods.filter((m) => (m.projects || [m.project]).includes(p.name));
      const open = es.filter((e) => e.login === 'anonymous' || e.login === 'none-found').length;
      const best = ms.length ? Math.max(...ms.filter((m) => !m.excluded).map((m) => m.score), -1) : -1;
      return { p, modules: ms.length, entries: es.length, open, hits: hs.length, score: es.length + hs.length ? best + (['web', 'frontend', 'mobile'].includes(p.kind) ? 3 : 0) + Math.min(5, open / 20) : -1 };
    })
    .filter((x) => x.entries + x.hits > 0)
    .sort((a, b) => b.score - a.score || b.open - a.open || a.p.name.localeCompare(b.p.name));
  out.forEach((x, i) => console.log(`${i + 1}. ${x.p.name} | ${x.p.kind} | ${x.p.stack} | in ${x.modules} areas, ${x.entries} entry points, ${x.open} open, ${x.hits} hits`));
  const rest2 = inv.projects.length - out.length;
  if (rest2) console.log(`projects with no rows (libraries or empty): ${rest2}`);
} else if (action === 'foundations') {
  const inv = loadInv(pos[0]);
  const projs = (opt(rest, '--projects') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  // the chosen projects and every library they use (directly or through another library)
  for (let i = 0; i < projs.length; i++) for (const p of inv.projects.filter((x) => x.name.toLowerCase() === projs[i])) for (const r of p.refs) if (!projs.includes(r.toLowerCase())) projs.push(r.toLowerCase());
  if (projs.length) console.log('projects: ' + projs.length + ' (the chosen ones and the libraries they use)');
  const rows = (inv.foundations || []).filter((x) => !projs.length || projs.includes(String(x.project).toLowerCase()));
  for (const [topic] of FOUNDATIONS) {
    const list = rows.filter((x) => x.topic === topic);
    console.log(`## ${topic} (${list.length} file(s))`);
    for (const x of list.slice(0, 40)) console.log(`- ${x.folder}/${x.file} (${x.project})`);
    if (list.length > 40) console.log(`more: ${list.length - 40} file(s)`);
  }
} else if (action === 'registers') {
  const itemDir = path.resolve(pos[0] || '');
  const inv = loadInv(itemDir);
  const live = (r) => r.module !== 'Excluded projects';
  const L = ['# Architecture registers (written by attack-surface.js registers; do not edit)', '',
    'Counts and lists from the inventory: no code and no secret values. A count is where to look, not a verdict.', ''];
  L.push('## Projects (every project, with how it is covered)', '', '| Project | Kind | Stack | Entry points | Hits | Areas | Status |', '|---|---|---|---|---|---|---|');
  for (const p of inv.projects) {
    const rows = [...inv.entries, ...inv.hits].filter((r) => r.project === p.name && r.folder === p.folder);
    const areas = [...new Set(rows.map((r) => r.module))];
    const status = areas.includes('Excluded projects') ? 'excluded by the map' : p.kind === 'test' ? 'test code (secrets only)' : rows.length ? 'to assess' : 'no rows';
    L.push(`| ${cell(p.name)} | ${p.kind} | ${cell(p.stack)} | ${rows.filter((r) => r.id.startsWith('EP')).length} | ${rows.filter((r) => r.id.startsWith('H')).length} | ${cell(areas.slice(0, 4).join(', '))}${areas.length > 4 ? ' and more' : ''} | ${status} |`);
  }
  const open = inv.entries.filter((e) => live(e) && (e.login === 'anonymous' || e.login === 'none-found') && e.type !== 'screen' && e.type !== 'project');
  const groups = new Map();
  for (const e of open) {
    const k = e.project + '\u0000' + e.module + '\u0000' + e.unit;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  L.push('', `## Anonymous and unprotected entry points (${open.length}, in ${groups.size} groups)`, '',
    'One line per controller, page folder or route group; the full list is in 01-registers-entry-points.csv (one line each, for a spreadsheet). For the team to decide: Keep (public on purpose), Close (needs a login) or Remove (not used).', '',
    '| Project | Area | Unit | Anonymous | No rule found | Examples | Keep / Close / Remove |', '|---|---|---|---|---|---|---|');
  for (const es of [...groups.values()].sort((a, b) => b.length - a.length))
    L.push(`| ${cell(es[0].project)} | ${cell(es[0].module)} | ${cell(String(es[0].unit).split(' / ').pop())} | ${es.filter((e) => e.login === 'anonymous').length} | ${es.filter((e) => e.login === 'none-found').length} | ${cell(es.slice(0, 3).map((e) => e.route || e.label).join(', '))} | |`);
  const csv = (v) => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
  fs.writeFileSync(path.join(itemDir, '01-registers-entry-points.csv'), ['ID,Project,Area,Unit,Entry point,Route,Login rule as found,Where,Decision (Keep / Close / Remove)']
    .concat(open.map((e) => [e.id, e.project, e.module, String(e.unit).split(' / ').pop(), e.label, e.route, e.login, e.folder + '/' + e.file + ':' + e.line, ''].map(csv).join(','))).join('\r\n') + '\r\n');
  const table = (title, bag, signs, note) => {
    const projects = Object.keys(bag).filter((p) => Object.keys(bag[p]).length).sort();
    L.push('', '## ' + title, '', note, '', '| Project | ' + signs.join(' | ') + ' |', '|---|' + signs.map(() => '---|').join(''));
    for (const p of projects) L.push(`| ${cell(p)} | ${signs.map((s) => bag[p][s] || 0).join(' | ')} |`);
    if (!projects.length) L.push('| (none found) |' + signs.map(() => ' |').join(''));
  };
  const data = JSON.parse(JSON.stringify(inv.data || {}));
  for (const x of inv.hits.filter(live)) {
    const s = { 'sql-built-from-strings': 'SQL built from strings', 'dynamic-sql-in-procedure': 'Dynamic SQL in procedures', 'orm-raw-sql': 'ORM raw SQL' }[x.rule];
    if (s && s !== 'ORM raw SQL') count(data, x.project, s);
  }
  table('Data-access map (files per project)', data, ['SQL built from strings', 'Dynamic SQL in procedures', 'ADO.NET commands', 'Stored procedure calls', 'Dapper', 'Entity Framework', 'ORM raw SQL', 'Node, Python or Java ORM'],
    'Several ways of reaching the database in one system means several places to get the protection right. The standard is one way, with parameters only.');
  table('Password and crypto map (files per project)', inv.crypto || {}, Object.keys(CRYPTO_SIGNS),
    'Passwords need a slow, salted hash (Argon2id, bcrypt or PBKDF2). MD5, SHA-1, SHA-2 and HASHBYTES are fast hashes; a home-made cipher is not a token signature.');
  const groupRule = (title, rules, note) => {
    const hs = inv.hits.filter((x) => live(x) && rules.includes(x.rule));
    const g = new Map();
    for (const x of hs) {
      const k = x.project + '\u0000' + x.rule;
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(x);
    }
    L.push('', `## ${title} (${hs.length} files)`, '', note, '', '| Project | Pattern | Files | Areas | Examples | Setting names |', '|---|---|---|---|---|---|');
    for (const xs of [...g.values()].sort((a, b) => b.length - a.length))
      L.push(`| ${cell(xs[0].project)} | ${xs[0].rule} | ${xs.length} | ${cell([...new Set(xs.map((x) => x.module))].slice(0, 3).join(', '))} | ${cell(xs.slice(0, 2).map((x) => x.file.split('/').pop()).join(', '))} | ${cell([...new Set(xs.flatMap((x) => x.names || []))].slice(0, 6).join(', ') || '-')} |`);
  };
  const listRule = (title, rules, note) => {
    const hs = inv.hits.filter((x) => live(x) && rules.includes(x.rule));
    L.push('', `## ${title} (${hs.length})`, '', note, '', '| ID | Project | Area | Pattern | Where | Setting names |', '|---|---|---|---|---|---|');
    for (const x of hs) L.push(`| ${x.id} | ${cell(x.project)} | ${cell(x.module)} | ${x.rule} | ${cell(x.folder + '/' + x.file)} | ${cell((x.names || []).join(', ') || '-')} |`);
  };
  listRule('Upload map', ['file-upload', 'upload-saved-in-web-folder', 'path-from-input'], 'Every upload needs a type allow-list, a content check, a size limit, a new file name, and a place outside the web site folder where nothing can run.');
  groupRule('Secrets map', RULES.filter((r) => r.secret).map((r) => r.id).concat('secret-file-in-repo'), 'Setting names and files only. The standard: a vault, secret scanning in the build pipeline, and rotation of anything ever committed.');
  groupRule('Front-end map', ['html-from-data', 'token-in-browser-storage', 'secret-in-client-code', 'source-maps-in-build', 'postmessage-any-target', 'code-from-text'], 'Everything in a front end is public. Unsafe HTML and tokens in browser storage turn one script injection into stolen sessions.');
  const byRule = new Map();
  for (const x of inv.hits.filter(live)) {
    if (!byRule.has(x.rule)) byRule.set(x.rule, []);
    byRule.get(x.rule).push(x);
  }
  L.push('', '## Patterns across the code', '', 'The same pattern in many areas is a structural point: fix the shared cause once.', '', '| Pattern | Files | Areas | Projects | Meaning |', '|---|---|---|---|---|');
  for (const [rule, hs] of [...byRule].sort((a, b) => b[1].length - a[1].length)) L.push(`| ${rule} | ${hs.length} | ${new Set(hs.map((x) => x.module)).size} | ${new Set(hs.map((x) => x.project)).size} | ${cell(hs[0].meaning)} |`);
  fs.writeFileSync(path.join(itemDir, '01-registers.md'), L.join('\n') + '\n');
  console.log(`registers: ${inv.projects.length} project(s), ${open.length} anonymous or unprotected entry points, ${byRule.size} patterns`);
  console.log('written: ' + path.join(itemDir, '01-registers.md'));
  console.log('written: ' + path.join(itemDir, '01-registers-entry-points.csv'));
} else if (action === 'match') {
  const inv = loadInv(pos[0]);
  const typed = pos.slice(1);
  if (!typed.length) fail(1, 'use  match <item folder> "<module name>" ["<module name>" ...]');
  const out = typed.map((name) => {
    const want = new Set(words(name));
    const score = (text) => {
      const have = new Set(words(text));
      let s = 0;
      for (const w of want) if (have.has(w)) s++;
      return want.size ? s / want.size : 0;
    };
    const candidates = inv.modules
      .map((m) => {
        const rows = inv.entries.filter((e) => e.module === m.name);
        const s = Math.max(score(m.name) + 0.01, ...rows.map((e) => score(e.label + ' ' + e.route + ' ' + e.file) * 0.8));
        return { module: m.name, kinds: m.kinds, entries: m.entries, hits: m.hits, score: Math.round(s * 100) / 100, sample: rows.slice(0, 3).map((e) => e.label + (e.route ? ' (' + e.route + ')' : '')) };
      })
      .filter((c) => c.score >= 0.3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    return { name, candidates };
  });
  console.log(JSON.stringify(out, null, 2));
} else if (action === 'next') {
  const inv = loadInv(pos[0]);
  const mod = opt(rest, '--module');
  if (!mod) fail(1, 'use  next <item folder> --module "<module>" [--budget 30]');
  const m = inv.modules.find((x) => x.name.toLowerCase() === mod.toLowerCase());
  if (!m) fail(1, 'no such module in the inventory: ' + mod + ' (see "modules")');
  const budget = Math.max(1, parseInt(opt(rest, '--budget') || '30', 10) || 30);
  if (budget > MAX_BUDGET) fail(1, `--budget ${budget} refused: one run reviews at most ${MAX_BUDGET} rows (a bigger run checks each row less well); review more rows in more runs`);
  const done = marks(path.resolve(pos[0])).out;
  const rows = [...inv.entries, ...inv.hits].filter((r) => r.module === m.name && !done.has(r.id));
  rows.sort((a, b) => rowScore(b, m.kinds) - rowScore(a, m.kinds) || Number(a.id.replace(/\D/g, '')) - Number(b.id.replace(/\D/g, '')) || (a.id < b.id ? -1 : 1));
  const take = rows.slice(0, budget);
  console.log(`Module: ${m.name} (${m.kinds.join(', ')}). Rows to review: ${take.length} of ${rows.length} not yet checked.`);
  console.log('| ID | What | Where | Login rule or pattern | Score |');
  console.log('|---|---|---|---|---|');
  for (const r of take) {
    if (r.id.startsWith('EP')) console.log(`| ${r.id} | ${cell(r.type + ' ' + r.label + (r.route ? ' ' + r.route : ''))} | ${cell(r.folder + '/' + r.file + ':' + r.line)} | login: ${r.login}${r.evidence ? ' (' + cell(r.evidence) + ')' : ''} | ${rowScore(r, m.kinds)} |`);
    else console.log(`| ${r.id} | ${cell(r.rule + ': ' + r.meaning)} | ${cell(r.folder + '/' + r.file + ':' + r.lines.join(','))} | ${r.weight}${r.names.length ? '; names: ' + cell(r.names.join(', ')) : ''} | ${rowScore(r, m.kinds)} |`);
  }
  console.log(rows.length > take.length ? `more: ${rows.length - take.length} rows still wait in this module` : 'more: 0');
} else if (action === 'ledger') {
  const itemDir = path.resolve(pos[0] || '');
  const inv = loadInv(itemDir);
  const { out: done, conflicts } = marks(itemDir);
  const known = new Set([...inv.entries, ...inv.hits].map((r) => r.id));
  const unknown = [...done.keys()].filter((id) => !known.has(id));
  const chosen = (opt(rest, '--modules') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const mods = inv.modules.filter((m) => !chosen.length || chosen.includes(m.name.toLowerCase()));
  console.log('| Module | Rows | OK | Findings | Not reachable | Not yet checked |');
  console.log('|---|---|---|---|---|---|');
  let notYet = 0;
  for (const m of mods) {
    const rows = [...inv.entries, ...inv.hits].filter((r) => r.module === m.name);
    const c = { ok: 0, v: 0, nr: 0, no: 0 };
    for (const r of rows) {
      const d = done.get(r.id);
      if (!d) c.no++;
      else if (d.verdict === 'OK') c.ok++;
      else if (d.verdict === 'not reachable') c.nr++;
      else c.v++;
    }
    notYet += c.no;
    console.log(`| ${cell(m.name)} | ${rows.length} | ${c.ok} | ${c.v} | ${c.nr} | ${c.no} |`);
  }
  if (rest.includes('--by-project')) {
    console.log('', '| Project | Kind | Rows | Checked | Not yet checked |', '|---|---|---|---|---|');
    for (const p of inv.projects) {
      const rows = [...inv.entries, ...inv.hits].filter((r) => r.project === p.name && r.folder === p.folder);
      const checked = rows.filter((r) => done.has(r.id)).length;
      console.log(`| ${cell(p.name)} | ${p.kind} | ${rows.length} | ${checked} | ${rows.length - checked}${rows.some((r) => r.module === 'Excluded projects') ? ' (excluded)' : ''} |`);
    }
  }
  if (chosen.length) {
    const others = inv.modules.filter((m) => !chosen.includes(m.name.toLowerCase()));
    const rows = others.reduce((n, m) => n + m.entries + m.hits, 0);
    console.log(`modules not assessed: ${others.length} (${rows} rows)`);
    const missing = chosen.filter((c) => !inv.modules.some((m) => m.name.toLowerCase() === c));
    if (missing.length) console.log('not in the inventory: ' + missing.join(', '));
  }
  console.log('not yet checked: ' + notYet);
  if (unknown.length || conflicts.length) {
    if (unknown.length) console.log('unknown IDs in the findings files: ' + unknown.join(', '));
    if (conflicts.length) console.log('conflicting verdicts: ' + conflicts.join('; '));
    process.exit(2);
  }
} else {
  fail(1, 'use inventory | projects | modules | foundations | registers | match | next | ledger (see the top of this file)');
}
