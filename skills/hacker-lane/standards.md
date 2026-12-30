# What a big organization does: the standards baseline
Read by the ethical-hacker in the phases CHAIN and REPORT. The report shows, for each area: **today** (what the code and the
registers show) → **the standard** (below) → **the gap** → **the suggestion** (with effort S, M or L). It is general: name
the project's own stack in the suggestion, and leave out rows that do not apply. Many users do not know these standards,
so say them plainly, with the name of the source, and why they matter.

## The level to aim for (OWASP ASVS 4.0)
| The system holds | Level | Meaning |
|---|---|---|
| Money, card data, health data, or it is regulated | **Level 3** | the highest assurance: every control, also against a skilled attacker |
| Personal data (names, e-mails, documents) | **Level 2** | the standard for most business systems |
| Neither | **Level 1** | the minimum for anything on the internet |
The level comes from the scope's data question. Say which ASVS chapter each row belongs to (V2 authentication, V3
sessions, V4 access control, V5 input, V6 cryptography, V7 errors and logging, V8 data protection, V9 communication,
V10 malicious code, V11 business logic, V12 files, V13 API, V14 configuration).

## The baseline by area
| Area | The standard | What good looks like | Source |
|---|---|---|---|
| Password storage | a slow, salted, adaptive hash | **Argon2id**, **bcrypt** (work factor 10 or more) or **PBKDF2** (600,000 rounds with SHA-256); made and checked in the application, never in SQL; old hashes are re-hashed at the next login | OWASP Password Storage Cheat Sheet; NIST SP 800-63B; ASVS V2.4 |
| Passwords | length over rules | at least 8 characters (12 for staff), up to 64; checked against breached-password lists; no forced regular change; no hints | NIST SP 800-63B; ASVS V2.1 |
| Login | protection against guessing | lockout or growing delays per account **and** a rate limit per address; a captcha after a few failures; the same answer for a wrong user and a wrong password | OWASP Authentication Cheat Sheet; ASVS V2.2 |
| Multi-factor | MFA where it matters | MFA for staff, admins and partners; a fresh confirmation for money, e-mail, password and 2FA changes; codes of 6 digits or more from a secure random source, single use, short life | NIST SP 800-63B; ASVS V2.7, V2.8 |
| Reset and recovery | a safe reset | a random, single-use, short-lived token; the link built from a configured address, never from the request; all sessions ended after a reset | OWASP Forgot Password Cheat Sheet; ASVS V2.5 |
| Sessions and tokens | short, signed, revocable | signed tokens (JWT with a checked issuer, audience and expiry) or server sessions; a new session at login; an HttpOnly, Secure, SameSite cookie; no home-made ciphers as tokens | OWASP Session Management Cheat Sheet; ASVS V3 |
| Access control | deny by default | a global login rule with a short list of public routes; one central authorization policy; the user type and the **owner** of every object checked on the server; the user ID taken from the session, never from the request | OWASP Authorization Cheat Sheet; OWASP API Security Top 10 (API1, API5); ASVS V4 |
| Anonymous endpoints | a public-route register | every public route written down with its owner and reason; anything unused removed; reviewed at each release | ASVS V4.1, V14.5 |
| Data access | one pattern, parameters only | one way to reach the database (an ORM or Dapper with parameters, or stored procedures with parameters); no SQL built from strings anywhere; dynamic SQL only with `sp_executesql` and parameters | OWASP SQL Injection Prevention Cheat Sheet; ASVS V5.3 |
| Database accounts | least privilege | one account per service with only the rights it needs; never `sa` or `db_owner`; `xp_cmdshell` and linked servers off; database servers not reachable from the internet | CIS Microsoft SQL Server Benchmark; ASVS V1.4 |
| Sensitive data | encrypted and minimal | TLS 1.2 or higher everywhere; sensitive columns encrypted; no personal data in logs or URLs; data kept only as long as needed | ASVS V8, V9; GDPR or the local law |
| File upload | uploads can never run | an allow-list of types checked by content, not only by name; a size limit; a new random file name; storage **outside the web root** (or in blob storage) with no execute rights; a malware scan; downloads through a checked handler | OWASP File Upload Cheat Sheet; ASVS V12 |
| Secrets | never in code | a vault (Azure Key Vault, AWS Secrets Manager, HashiCorp Vault) or protected pipeline variables; secret scanning in the pipeline and on every push; anything ever committed is rotated | OWASP Secrets Management Cheat Sheet; ASVS V6.4, V14.1 |
| Input and output | validate in, encode out | server-side validation by allow-list; output encoding by the framework; a Content Security Policy; no `eval` | OWASP XSS Prevention Cheat Sheet; ASVS V5 |
| Front ends | the browser is untrusted | no secrets in the bundle; tokens not in browser storage; no unescaped HTML; source maps off in production; every API checks on the server | OWASP Top 10 (A01, A03, A05); ASVS V14 |
| APIs | an API is a front door | an inventory of all APIs; no published API description in production; authentication on every route; rate limits and paging; outside callers with scoped keys per partner and signed webhooks | OWASP API Security Top 10 2023; ASVS V13 |
| Webhooks and callbacks | prove the sender | a signature (HMAC) or a mutual-TLS check; a timestamp and a replay window; the result confirmed with the provider | OWASP API Security Top 10 (API10) |
| Errors and logging | quiet to users, loud to the team | one error handler with generic messages; central logging of logins, failures, rights changes and money actions; no secrets in logs; alerts on abuse | OWASP Logging Cheat Sheet; ASVS V7 |
| Edge and availability | protection before the server | a WAF; DDoS protection from the host or a CDN; rate limits at the edge; the origin server not reachable directly; timeouts and size limits | OWASP Denial of Service Cheat Sheet; the host's DDoS guidance |
| Security headers | the browser helps | HSTS, CSP, X-Content-Type-Options, frame-ancestors or X-Frame-Options, Referrer-Policy; CORS limited to known origins | OWASP Secure Headers Project; ASVS V14.4 |
| Dependencies | known and patched | supported runtimes and frameworks; a dependency scan (SCA) in the pipeline; lock files; scripts from CDNs with integrity hashes | OWASP Top 10 A06; ASVS V14.2 |
| Build and release | a secure pipeline | static analysis (SAST) and secret and dependency scans in CI; protected branches and reviews; signed builds; no secrets in build logs | OWASP SAMM; NIST SSDF (SP 800-218) |
| Servers | hardened by a benchmark | the CIS benchmark for the OS, IIS or the web server, and the database; patches on a schedule; admin ports closed to the internet | CIS Benchmarks; the file `hardening.md` |
| Monitoring and response | ready for the bad day | an incident response plan with owners; tested backups kept apart from the system; alerts reviewed; a log kept long enough to investigate | NIST SP 800-61; ISO/IEC 27001 Annex A |
| Security process | security as a habit | threat modelling for new features; a security review in every change (the plugin's Security Reviewer); a yearly outside penetration test; a maturity check with OWASP SAMM | OWASP SAMM; ISO/IEC 27001 |
| Industry rules | the law and the contracts | **PCI DSS** when card data is handled (or a provider that keeps cards out of scope); GDPR or the local data law for personal data; the regulator's rules for financial services | PCI DSS v4.0; GDPR |

## How to write a row in the report
`| Area | Today | The standard | Gap | Suggestion | Effort |`. Today comes from evidence: the registers
(`01-registers.md`), the foundations result (`02b-foundations.md`) and the findings. Example (illustration only):
"Today: the hash is made with HASHBYTES SHA2_512 in 10 procedures. The standard: Argon2id, bcrypt or PBKDF2 in the
application (OWASP, NIST SP 800-63B). Gap: fast hash, made in SQL. Suggestion: move hashing to one password service,
re-hash at the next login, then remove the SQL hashing. Effort: M". When a row cannot be judged from the code (a WAF, the
backups), say "NOT IN CODE: ask <owner>".
