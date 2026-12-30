# Checklist area 1: application (exposure, injection, browser side, files and data formats, business logic)
Read by the ethical-hacker for the modules whose kinds use area 1. Every finding cites its check ID (for example `CK-E03`).
"Look in" is where the evidence usually is; "Protection" is the standard fix the report recommends. A check that does not
apply to the module is written as "not applicable" with the reason. Pattern hits of attack-surface.js point to many of these.

## A. Exposure and discovery (what an outsider can see)
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-A01 | Every entry point of the module has a known login rule; none is forgotten (test, demo, old version, backup copy) | 01-inventory rows; folders named old, test, backup, v1 | An up-to-date inventory; old versions removed; deny by default |
| CK-A02 | Debug, trace, diagnostic and error-detail pages are off in production | web.config, startup code, environment checks | Off in production; generic error pages |
| CK-A03 | No backup, sample or temporary files in the web root (.bak, .old, .orig, copies, zip) | the web project's folders | Deploy from a clean build only |
| CK-A04 | API descriptions (Swagger/OpenAPI), source maps and verbose comments are not published in production | startup code, build settings | Off in production, or behind login for staff only |
| CK-A05 | Server, framework and version headers are not sent | web.config, startup code | Remove version headers |
| CK-A06 | Old API versions and services (ASMX, WCF, v1 routes) are retired or have the same protection as the new ones | routes, .asmx, .svc | One protection layer for every version; an end date for old ones |

## E. Injection
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-E01 | Database queries never contain request data joined into the text (including second-order: data stored first, used later) | data access code, code-behind, repositories | Parameters everywhere; one shared data-access way |
| CK-E02 | Stored procedures do not build dynamic SQL from their parameters | .sql files, procedure text | Parameterised dynamic SQL (`sp_executesql` with parameters) or none |
| CK-E03 | No OS command, script or program is started with request data in it | Process.Start, shell calls | No commands from input; an allow-list of fixed arguments |
| CK-E04 | LDAP, XPath, template and expression strings are not built from input | directory and XML code, templates | Encoding for that language, or fixed queries |
| CK-E05 | Headers, log lines, e-mail headers and CSV exports cannot be split or turned into formulas by input | logging, mail, export code | Strip line breaks; prefix cells that start with = + - @ |
| CK-E06 | XML parsers do not load DTDs or external entities | XmlDocument, XmlReader settings | DTD processing off; no resolver |
| CK-E07 | Text is never run as code (eval, dynamic compilation) | scripts, rule engines | No evaluation of input |

## F. Browser side
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-F01 | Output is encoded by default; raw HTML output only for trusted, sanitised content | views, Html.Raw, innerHTML, templates | Framework encoding; a sanitiser for rich text |
| CK-F02 | A Content Security Policy and frame protection are sent | web.config, middleware | CSP, frame-ancestors or X-Frame-Options |
| CK-F03 | Redirects go only to allowed addresses | Redirect calls with returnUrl and similar | Local-only redirects or an allow-list |
| CK-F04 | Cross-origin (CORS) access is limited to known sites, and never "any site" with credentials | CORS setup | An explicit origin list |
| CK-F05 | No secrets, tokens or personal data in page code, browser storage or URLs | scripts, localStorage use, query strings | Keep them on the server; HttpOnly cookies |
| CK-F06 | Third-party scripts are few, pinned and integrity-checked | script tags, CDN links | Self-host or Subresource Integrity |

## G. Server-side requests, files and data formats
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-G01 | Uploads: type allow-list (content checked, not only the name), size limit, stored outside the web root, never runnable, new random file name | upload handlers | All of these; a malware scan where required |
| CK-G02 | File paths are never built from request data | file read and download code | Map an ID to a stored path |
| CK-G03 | The server never fetches an address given by the user without an allow-list; internal and metadata addresses are blocked | HTTP client calls with input | Allow-list; block private address ranges |
| CK-G04 | No deserializer that can create any type receives outside data (BinaryFormatter, LosFormatter, type names in JSON, ViewState without MAC) | serializers, settings | Safe formats with fixed types |
| CK-G05 | Archives are unpacked safely (no paths outside the target folder, size limits) | zip handling | Check each entry's path and the total size |

## H. Business logic
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-H01 | Every step of a flow is checked on the server (no skipping, no repeating a finished step) | multi-step flows, wizards | Server-side state for each step |
| CK-H02 | Two requests at the same time cannot both pass a check (balance, stock, coupon, one-time code) | the check-then-act code | Transactions, locks, unique constraints, idempotency keys |
| CK-H03 | Amounts, prices and quantities are taken or checked on the server (no negative, zero or extreme values from the client) | money and order code | Server-side values and limits |
| CK-H04 | Money movements need a fresh confirmation (re-authentication or MFA) and have limits and an audit trail | transfer and payment endpoints | Step-up confirmation, limits, audit log |
| CK-H05 | Bulk actions (export everything, mass invite, mass delete) are limited and logged | export and bulk endpoints | Paging, limits, approvals, logging |
| CK-H06 | A replayed request (the same request sent again) has no new effect | payment, confirmation and webhook handlers | Nonces, idempotency keys, timestamps |

## S. Database code (stored procedures, functions, scripts)
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-S01 | No dynamic SQL joins a parameter into the text (`EXEC(@sql)`, `sp_executesql` with built text) | procedures with dynamic SQL | `sp_executesql` with parameters; allow-lists for column and sort names |
| CK-S02 | Passwords are not hashed or compared in the database (`HASHBYTES`, `WHERE Password = @p`) | login, sign-up and reset procedures | A slow hash (Argon2id, bcrypt, PBKDF2) made and checked in the application |
| CK-S03 | The application's database account can only run what it needs (no `sa`, no `db_owner`, no rights on system objects) | grants, connection settings (names only) | One least-privilege account per service; EXECUTE rights on procedures only |
| CK-S04 | No procedure can start operating-system commands or reach other servers (`xp_cmdshell`, linked servers, `OPENROWSET`) | procedures and server settings | These features off; no linked servers from the application database |
| CK-S05 | A procedure that returns or changes a user's data checks the owner itself, or only takes the owner from the application | procedures with a user or customer ID | The owner from the session, passed by the application; a check in the procedure |
| CK-S06 | Sensitive columns (passwords, keys, personal and card data) are not stored in clear text | table definitions, insert procedures | Hashing for passwords; encryption (Always Encrypted, TDE plus column encryption) for the rest |
