# Checklist area 4: desktop programs and services, shared libraries, supply chain, AI risks
Read by the ethical-hacker for desktop, service and library modules, for the supply chain once per assessment, and for
any module that uses or offers AI features. Every finding cites its check ID (for example `CK-L02`).

## L. Desktop programs (EXE), Windows services and shared libraries
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-L01 | No secrets, keys or connection strings inside the program or its config (a .NET program can be opened and read by anyone who has it) | app.config, settings, constants (names only) | Nothing secret in the client; the client calls an API that holds the secrets |
| CK-L02 | The program does not connect straight to the database with a shared login | data access in the client | An API between client and database, with per-user rights |
| CK-L03 | Permission decisions are made on the server, not in the client | client-side role checks, hidden buttons | Server-side checks |
| CK-L04 | Updates and installers are signed and checked before they run; downloads use HTTPS | updater code, installer config | Code signing and signature checks |
| CK-L05 | DLLs load from safe, fixed paths; service paths are quoted; services do not run as SYSTEM with writable folders | service install scripts, load code | Least privilege; protected folders |
| CK-L06 | Local files do not hold passwords or tokens in plain text | local storage code | The Windows credential store, or nothing stored |
| CK-L07 | Local communication (named pipes, ports, WCF net.tcp, remoting) requires authentication | IPC code | Authenticated channels; no legacy remoting |
| CK-L08 | A weakness in a shared library is reported once, with every project that uses it (01-inventory "Used by") | the library and its callers | One fix in the library closes all of them |

## M. Supply chain and dependencies
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-M01 | Packages and frameworks with known vulnerabilities, and end-of-life versions (old .NET Framework, old UI libraries, old JavaScript libraries) | project files, package lists, the profile's dependency audit result | Upgrade plan; the audit in the gate |
| CK-M02 | Packages come from known feeds; internal package names cannot be taken by a public package | NuGet.config, .npmrc | Scoped or private feeds, pinned sources |
| CK-M03 | Build pipelines use least-privilege secrets and reviewed steps | pipeline files | Protected pipeline secrets and reviews |
| CK-M04 | Secrets in git history (a removed secret still counts as leaked: rotate it) | read-only `git log` search for secret-like names, never printing values | Rotate every secret found; history scan in the gate |
| CK-M05 | Files that usually hold secrets (.env, keys, certificates) are not in the repo | 01-inventory "Files that usually hold secrets" | Remove, rotate, ignore |

## P. Risks from AI
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-P01 | Controls do not depend on attackers being slow or human: rate limits on the server, MFA, verified help-desk resets, a fast patch process | login, reset, support flows | Server-side limits and MFA; never CAPTCHA alone |
| CK-P02 | AI features (chatbots, assistants, document AI): text from users, documents or web pages cannot change the AI's instructions or make it act (prompt injection) | AI calls, prompt building, tool use | Treat all such text as data; least-privilege tools; human approval for actions |
| CK-P03 | AI output is never used as HTML, SQL, commands or code without encoding or checks | code that uses model output | Treat AI output as untrusted input |
| CK-P04 | AI features have usage limits and cost limits per user | AI endpoints | Rate and cost limits |
| CK-P05 | AI features do not reveal other users' data, system prompts or secrets | prompt contents, retrieval scopes | Per-user data scopes; no secrets in prompts |
| CK-P06 | Packages added recently exist, are the intended ones and are maintained (AI tools sometimes suggest names that do not exist, and attackers register them) | new package references | A package allow-list and review |

## R. Front ends (React, Angular, Vue and others) and mobile apps
Everything shipped to a browser or a phone is public: anyone can read the bundle, change the requests and skip the screens.
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-R01 | No secret, private key or server API key is in the front-end code or its build settings (`VITE_`, `REACT_APP_`, `NEXT_PUBLIC_` values end up in the bundle) | env usage, constants, config files (names only) | Secrets stay on the server; the front end calls an API that holds them |
| CK-R02 | A screen guard (PrivateRoute, canActivate) is only for comfort: every API the screen calls checks the login, the user type and the ownership on the server | route guards and the API they call | Server-side checks on every API |
| CK-R03 | Login tokens are not kept in localStorage or sessionStorage | storage calls, the HTTP client setup | An HttpOnly, Secure, SameSite cookie; short-lived tokens |
| CK-R04 | No HTML from data is written unescaped (`dangerouslySetInnerHTML`, `v-html`, `innerHTML`, `bypassSecurityTrust`) | components that show text from users or the server | The framework's normal binding; a sanitizer (DOMPurify) when HTML is needed; a CSP |
| CK-R05 | Source maps and debug builds are not published in production | the build config and the deploy output | Source maps off, or kept private |
| CK-R06 | API base addresses, feature switches and hidden admin screens in the bundle do not reveal more than needed | config, route lists, menus | Admin screens in a separate app or behind the server's check |
| CK-R07 | Messages between windows check the sender, and the app sends to a fixed origin | postMessage and message listeners | A fixed target origin; check `event.origin` |
| CK-R08 | Packages of the front end have no known weaknesses and the lock file is used in the build | package.json, the lock file, the pipeline | `npm audit` or the same in CI; locked installs |
| CK-R09 | Mobile: no secrets in the app, certificate checks on, sensitive data kept in the secure store, and the API does not trust the app | app config, network code, storage | Keychain or Keystore, pinning where needed, server-side checks |
