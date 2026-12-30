# Checklist area 3: server and configuration, availability (DDoS and floods), detection, signs of a past break-in
Read by the ethical-hacker for the server and configuration modules and for every module with public entry points.
Every finding cites its check ID (for example `CK-K03`). Server settings that are not in the repo are "NEEDS A LIVE CHECK":
name the setting and who must look at it; never guess.

## J. Server and IIS configuration
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-J01 | Debug, trace, detailed errors and directory browsing are off | web.config, startup code | Off in production (see hardening.md) |
| CK-J02 | Security headers are sent: CSP, HSTS, X-Content-Type-Options, frame protection, Referrer-Policy | web.config customHeaders, middleware | Set centrally for every response |
| CK-J03 | Request filtering limits verbs, file extensions, URL and request sizes; WebDAV is off | web.config system.webServer | A hardened baseline |
| CK-J04 | The app pool and services run with least privilege; the web root is read-only for them | deployment scripts, docs | A dedicated low-right identity |
| CK-J05 | Each app has its own database login with only the rights it needs | connection string names, deployment docs | Least-privilege logins; no sa or db_owner |
| CK-J06 | Handlers and modules registered in web.config are expected (no unknown handler or module) | web.config handlers and modules | Only reviewed handlers |

## K. Availability: DDoS, request floods, overload, brute-force floods
Code cannot stop a large network flood: that needs protection in front of the portal. Check both parts.
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-K01 | Public portals have protection in front of them (a DDoS protection service, a WAF, a CDN) | architecture docs, deployment and infrastructure files; otherwise NEEDS A LIVE CHECK | An edge service with DDoS protection and WAF rules |
| CK-K02 | Rate limits exist per source address, per user and per endpoint, strictest on login, signup, reset, OTP and money endpoints | rate-limit middleware, IIS dynamic IP restrictions, WAF rules | Rate limits at the edge and in the app |
| CK-K03 | Heavy endpoints (search, reports, exports, file processing) have paging, timeouts and limits, and are not open to anonymous callers | queries, export code | Paging, timeouts, queues, login for heavy work |
| CK-K04 | Request size, header size, JSON or XML depth, upload size, archive expansion and regular expression time are limited | parser settings, web.config limits, regex use | Limits at every input; regex timeouts |
| CK-K05 | Slow or held-open connections are timed out | server and edge timeouts | Connection and request timeouts |
| CK-K06 | Blocking calls, unbounded loads and missing connection-pool limits cannot exhaust the server | data access, sync-over-async code | Async I/O, limits, circuit breakers |
| CK-K07 | Public pages are cached where possible, so a flood does not reach the database | caching setup | Output and CDN caching |
| CK-K08 | There is a plan for an attack: who switches on stronger edge rules, how the team is alerted | runbooks, docs | A written plan with contacts |

## N. Detection and response
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-N01 | Logins, failed logins, resets, permission failures, admin actions and money actions are logged with time, user and source address, without secrets or personal data in the text | logging code | An audit log |
| CK-N02 | Alerts fire on spikes of failures, new admin accounts and unusual money movements | monitoring config, docs | Central logging with alerts |
| CK-N03 | Logs leave the server and cannot be changed by the app | logging targets | Shipped to a central, append-only store |
| CK-N04 | A written incident plan exists, and backups are kept offline and tested | docs, runbooks | Plan and tested offline backups |

## O. Signs of a past break-in (read-only; report for a person to check, never conclude)
| ID | Check | Look in | What to report |
|---|---|---|---|
| CK-O01 | Pages, handlers or scripts that no item, menu or route uses, especially small ones that run commands, read files or accept uploads | web root, odd folders | File and why it looks unplanned |
| CK-O02 | Recent changes to login, reset, password or role code with no matching work item | `git log` of those files (read-only) | Commit, date, author name as recorded, file |
| CK-O03 | Handlers or modules added to web.config, and startup code that loads unexpected assemblies | web.config, startup | The entry and why it is unexpected |
| CK-O04 | Accounts, keys or passwords added in seed data, scripts or config | seed scripts, config (names only) | File and line, masked |
| CK-O05 | Binaries (.dll, .exe) inside the web root that the build does not produce | web root folders | File names only |
Servers themselves need a forensic check by a specialist: say so in the report.
