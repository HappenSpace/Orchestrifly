# Checklist area 2: identity, sessions, access control, cryptography and data
Read by the ethical-hacker for the modules whose kinds use area 2. Every finding cites its check ID (for example `CK-B04`).
A check that does not apply is written as "not applicable" with the reason.

## B. Login and identity
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-B01 | Password guessing is limited per account, per source address and overall (gradual delay or temporary lock), on every login path (screen, API, old services) | login code, identity settings, middleware | Rate limits at the app and the edge; lockout with delay; alerts |
| CK-B02 | Lockout cannot be used to lock out real users at will | lockout settings | Delays and CAPTCHA before a hard lock; unlock by the owner |
| CK-B03 | Login, signup and reset give the same answer and similar timing whether the account exists or not | messages, early returns | One message; the same work on both paths |
| CK-B04 | Passwords are stored with a slow, salted hash from a proven library | user store, hashing code | The framework's password hasher (PBKDF2, bcrypt, scrypt or Argon2) |
| CK-B05 | Password reset: a random, single-use token, valid for a short time, stored hashed, ended after use and after a password change; the user is told | reset code | All of these |
| CK-B06 | Reset and confirmation links are built from a configured base address, never from the Host header or forwarded headers | link-building code, mail templates | A configured public address; ignore request host headers for links |
| CK-B07 | MFA exists for staff, admin and money actions, and cannot be skipped by calling another endpoint or step | login flow, step-up code | MFA checked on the server on every path; limits on code attempts |
| CK-B08 | A CAPTCHA or similar bot check appears after repeated failures on login, signup and reset | login and signup screens and APIs | A bot check after N failures; never the only control |
| CK-B09 | Leaked or very common passwords are refused | password rules | A breached-password check |
| CK-B10 | No default, shared, built-in or hard-coded accounts; no backdoor login switches | seed data, config, login code | Named accounts only; remove test accounts |
| CK-B11 | Every login check is on the server, never only in the browser or the desktop client | client code, API filters | Server-side checks |

## C. Sessions and tokens
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-C01 | Session and auth cookies are HttpOnly, Secure and SameSite | cookie settings, web.config | All three set |
| CK-C02 | A new session starts at login; sessions end after idle and absolute time; logout ends the session on the server | session and auth setup | All of these |
| CK-C03 | Tokens (JWT, OAuth, OpenID Connect, SAML) are fully validated: signature, issuer, audience, expiry; no "none" algorithm; redirect addresses are exact | token setup | A proven library with strict settings |
| CK-C04 | The ASP.NET machine key is unique per app, secret, and not in the repo; ViewState MAC is on | web.config, deployment | A generated key in a secret store; MAC on |
| CK-C05 | State-changing requests carry anti-forgery protection | forms, POST handlers, cookie-auth APIs | Anti-forgery tokens, SameSite cookies |
| CK-C06 | API keys and tokens can be revoked and rotated, and are not sent in URLs | API key handling | Header-only keys, rotation, revocation |

## D. Access control
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-D01 | Every read or change of an object checks that the caller owns it or may see it (no access by changing an ID) | data loads by ID in controllers and services | An ownership or tenant check on every query |
| CK-D02 | Admin and staff functions check the role on the server | admin endpoints, pages | Role or policy checks on every function |
| CK-D03 | A signed-up ordinary user cannot reach functions meant for other roles or other customers | API filters, policies | Deny by default; per-function policies |
| CK-D04 | Only allowed fields can be set from a request (no role, owner, price or status from the client) | model binding | Input models with allow-listed fields |
| CK-D05 | Anonymous access is the exception, named and reviewed; the default is "login required" | global filters, web.config, AllowAnonymous use | A global login rule |
| CK-D06 | Responses return only the fields the caller needs | API models | Response models per use |

## I. Cryptography and sensitive data
| ID | Check | Look in | Protection |
|---|---|---|---|
| CK-I01 | No home-made or weak encryption; no fixed keys or IVs in code | crypto code | Platform algorithms; keys in a vault |
| CK-I02 | Tokens, codes and salts use a cryptographic random generator | token and code generation | The platform's cryptographic random API |
| CK-I03 | Personal or financial data is not written to logs, error messages or URLs | logging, exception handling | Masking; data minimisation |
| CK-I04 | Secrets (connection strings, keys, passwords) are not in code, config in the repo, or EXE configs | config files, code (names only, never values) | A secret store or protected configuration |
| CK-I05 | TLS certificate checks are never turned off; old TLS versions are off | HTTP clients, protocol settings | Default certificate checks; current TLS |
| CK-I06 | Sensitive data is encrypted at rest where the rules or the law require it | database and file storage | Platform encryption; key management |
