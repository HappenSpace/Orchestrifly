# Hardening baselines for the report (IIS and ASP.NET, SQL Server, Windows hosts)
Read by the ethical-hacker in phase REPORT, for the "Hardening checklists" section. Write only the lines that apply to the
project's stack, mark each as "seen in the repo", "not in the repo: check on the server" or "not applicable". Setting
names only, never values. Exact options differ between versions: say "check the documentation for your version" where it matters.

## IIS and ASP.NET
- `compilation debug="false"`; `customErrors mode="RemoteOnly"` or `On` with a generic page; `trace enabled="false"`; directory browsing off.
- `httpCookies httpOnlyCookies="true" requireSSL="true"`; forms authentication `requireSSL="true"`, a short timeout, sliding expiration chosen on purpose.
- `machineKey`: generated per application, kept out of the repo (protected configuration or a secret store); `enableViewStateMac` never false.
- Request filtering: allowed verbs only, blocked file extensions (.config, .bak, .cs and similar), limits for URL, query string and content length; WebDAV removed where not needed.
- Remove version headers (`X-AspNet-Version`, `X-Powered-By`, the Server header); add security headers (CSP, HSTS, X-Content-Type-Options, frame protection, Referrer-Policy).
- Dynamic IP restrictions for repeated requests from one address; application initialisation and recycling set on purpose.
- The app pool runs under its own low-right identity; the web root is read-only for it; uploads go outside the web root.
- HTTPS only, with a current TLS configuration and old protocols off at the operating system level.
- Swagger or OpenAPI, ELMAH, trace.axd and other diagnostic handlers off in production, or limited to staff networks.

## SQL Server
- One login per application, with only the rights it needs (no `sa`, no `db_owner`, no `sysadmin`); `sa` disabled or renamed with a strong password.
- Windows or managed identities where possible; no passwords in configuration files in the repo.
- `xp_cmdshell` and other risky features off unless a reviewed need exists.
- The database port is not reachable from the internet; encryption of connections on; backups encrypted, kept offline and tested.
- Auditing of logins, failed logins and permission changes.

## Windows hosts
- Patches applied on a schedule; unsupported operating system versions replaced.
- Remote desktop and management ports not reachable from the internet (VPN or a jump host, with MFA).
- Local administrator rights limited; separate admin accounts; no shared accounts.
- Services run with least privilege; their paths are quoted and their folders are not writable by users.
- Logs (security, application, IIS) shipped to a central store; alerts on new admin accounts and failed-login spikes.
- Endpoint protection on, with its alerts read by someone.
