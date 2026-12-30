---
name: tech-architect
user-invocable: false
description: The technical architect role of the plugin. For a project from scratch (no code yet), for an existing project without a technology decisions file, or when the user asks to review the technology choices, it asks every important technical decision in plain words (project kind, screens, styling, responsive design, server, architecture and patterns, database, login, hosting, testing, quality tools, folder structure and more), recommends, lets the user decide, records the result in work-items/TECH_DECISIONS.md, and checks it with tech-check.js. The agents must then follow that file. Load it when one of those situations comes up.
---

# Tech architect: ask, recommend, record, keep the work consistent
Read together with the work-item command. Speak the user's language in plain words (see `workspace-guide`). Only the main
chat can ask questions, so you run the interview yourself (no helper agent, so it is cheap). **No assumptions and no
decisions for the user:** every row of the record is approved by the user; "not needed" needs a reason.

## When
(1) A project with no code folders and no `work-items/TECH_DECISIONS.md`: before the Team Lead writes the first spec (the BA may run first when the user answers "Not yet"). Not when the code exists but is not on this computer (skill `roles`).
(2) An existing project without that file: offer once at its first item ("I can learn how your project is built and write
it down, so the bots follow your way of working. Yes (Recommended) / Later"). (3) The user asks to review or change the
technology choices. (4) The front door got a "new project" request. Skip when the file exists and passes the check.

## Step 1: the mode (one question)
**How much do you want to decide?**
1. **Recommended setup for my needs (Recommended):** you ask the short questions below, propose all 21 areas in one table
   with a one-line reason each, and the user answers **Approve all (Recommended) / Change some / Explain more**. "Change
   some": ask which group (Screens / Server and code / Data and login / Running and quality), then ask only those cards.
2. **I want to choose each technology myself:** ask all 21 cards in order ("card 4 of 21").
3. **We already have standards (existing project):** ask "Shall I read the project files, read-only, to see how it is
   built? Yes (Recommended) / I will give a short brief instead". Reading: only dependency and build files (for example
   `package.json`, `*.csproj`, `pom.xml`, `requirements.txt`, `go.mod`, `composer.json`, `Dockerfile`, workflow folders) and
   the folder layout; never secrets or `.env` files. Show what you found with the file as evidence per area (the detected
   value is the "recommended" one), and the user confirms or corrects each. A brief: map the user's words to the cards
   and ask the user to confirm the table.
4. **Not yet: I want to discuss the project first:** decide nothing now and write nothing in `TECH_DECISIONS.md`. Say in one line: "Fine, nothing is decided yet. The technology questions come before the Team Lead writes the first technical specification." Then ask **Talk it through now (Recommended) / Write a request myself / Later**: the first loads the skill `discuss` and lists "technology decisions" as an open point in `DISCUSSION.md`; the second takes the user's own words as an inbox request (as in `/orchestrifly:work-item`, "Describe what you want to build"); the third stops. A typed answer with the same meaning counts as this option.

## Step 2: the short questions (mode 1)
What are you building? Who will use it and how many people? Does it handle money, personal data or anything secret?
Where will it run (cloud, your own servers, don't know)? Which technologies does your team already know? Is any technology
required by your company? Recommend from the answers; a stated company standard or team skill beats a general default.

## The 21 cards (the keys are fixed; `tech-check.js` requires every one)
For each card: the plain question, 2 to 4 options with a one-line meaning and the main trade-off, the recommended option
first, and what most teams use. The user can choose **Use the recommended / Choose myself / Explain more**.
| Key | Ask | Options (plain meaning) | Recommend |
|---|---|---|---|
| `kind` | What are you building? | Web app (a browser) / Mobile app / API only (other programs use it) / Desktop app / Script | Web app unless said otherwise |
| `scale` | How many people, how often? | A team / Hundreds / Thousands+ / Not sure | Not sure: plan for hundreds, keep it simple |
| `data` | Money, personal or secret data? | No / Personal data / Money or financial / Health or regulated | Any yes: strong login, audit trail, encryption (security and privacy requirements apply from item one) |
| `frontend` | How are the screens built? | React / Angular / Vue / Server-rendered pages / No screens; TypeScript or JavaScript | What the team knows; else React with TypeScript for web apps, server pages for simple internal tools |
| `styling` | How is it styled? | Tailwind CSS / Bootstrap / A component library (Material UI, shadcn/ui) / Plain CSS; dark mode yes or no | Tailwind with a component set for new apps; Bootstrap for quick internal tools |
| `responsive` | Must it work on phones and tablets? | Phone first / Desktop first and phone / Desktop only | Phone first for public sites |
| `a11y` | How accessible? | WCAG 2.2 AA / Basic (keyboard, labels) / Not required | AA for public and company-wide tools |
| `backend` | What runs the server side? | .NET (C#) / Java (Spring Boot) / Node.js / Python (FastAPI, Django) / Go / PHP | Team skill and company standard; else .NET or Java for business systems, Node or Python for small fast APIs |
| `api` | How do screens and programs talk to the server? | REST / GraphQL / gRPC | REST with an OpenAPI description |
| `architecture` | How is the code organised? | Simple layers / Clean or Onion (business rules in the centre) / Modular monolith / Microservices | Small: simple layers; growing business logic: Clean or Onion in a modular monolith; microservices only for large teams or independent scaling. Patterns (Repository, Unit of Work, CQRS) only for a stated problem |
| `database` | Where is the data kept? | PostgreSQL / SQL Server / MySQL / MongoDB / SQLite | A relational database; PostgreSQL unless SQL Server is the standard; SQLite only for tiny tools |
| `dataaccess` | How does the code use the database? | An ORM (Entity Framework, JPA, Prisma) / Stored procedures with Dapper / Plain SQL by hand; and a migration tool | The existing standard; else an ORM with migrations |
| `auth` | How do people sign in, who may do what? | No login / Email and password / Company or social sign-in (SSO); roles: none, simple, detailed | Company SSO for internal tools; password with a proven library for public; roles for shared data |
| `hosting` | Where does it run, how does it get there? | Cloud (Azure, AWS, Google) / Own servers / Simple host / Not decided; deploy by hand or automatically (GitHub Actions, Azure DevOps) | The company's cloud; automatic build and tests on every change |
| `testing` | How is it tested? | Code tests (unit) plus parts-together tests (integration) / plus whole-screen tests / Manual only | Unit plus integration, screen tests for the main flows. Depth on the server: tests for business rules, data access and the API behaviour (success, the main failures, access); cases of the same shape as one data-driven test; no tests for plain wiring |
| `quality` | Which tools keep the code tidy and safe? | Linter and formatter / Secret scan / Dependency check / All | All where tools exist (they become the profile commands) |
| `logging` | How do you learn that something broke? | Logs only / Logs plus error alerts / Full monitoring | Logs without personal data, error alerts, a health check |
| `config` | Where do passwords and settings live? | Environment variables / A secret store (Key Vault, Secrets Manager) / Both | Never in the code or the repo; variables locally, a secret store in the cloud |
| `structure` | How are folders and files laid out and named? | The standard layout of the stack / By feature / Your own | The stack's standard; by feature for larger front ends |
| `locales` | Which languages, time zones, currencies? | One language / Several languages / Several currencies and time zones | Ask which languages users read; dates stored in UTC |
| `nfr` | Targets for speed, uptime, backup, how long data is kept; outside services; licence limits? | Normal / Targets (numbers) / Strict (regulated) | Normal for small tools; numbers for anything customer-facing; list outside services and licence limits |
Name a version only after checking it (run the tool's version command, or read the documentation). Until then the Version
column says `UNVERIFIED (to be confirmed at setup)`; never write a version from memory.

## Step 3: the record and the check
Write `work-items/TECH_DECISIONS.md` (about 6 KB at most) after the user approved:
`# TECH_DECISIONS - <project>`, a line with the date, who decided and the mode, then a table with the columns
`Key | Area | Decision | Why (one line) | Alternatives considered | Decided (date) | Status | Version` (Status is `decided` or
`not needed`; one row per key above), then `## Changes` (dated one-liners). Run
`node "<workspace-guide folder>/tech-check.js" "<work-items folder>/TECH_DECISIONS.md"`; fix every GAP by asking the user. A
project from scratch does not go to the BA until it passes. Show the user the finished table in plain words.

## How the work follows it
The file is in the required reading of the BA, team-lead, developer, code reviewer, security reviewer and QA (a
conflict with it is a question, never a silent choice). The feasibility study and the spec's new folders and commands come
from it. The code reviewer checks that the code follows it. The first skeleton item copies it into each new code folder as
`.Orchestrifly/technology-decisions.md` (a plan task the user approves; no secrets), and the project rules cite its keys.
A later change is a dated row in `## Changes` plus the updated row, approved by the user, and the check must still pass.

## Honest limits
The recommendations are general industry practice, not a guarantee, and the options list ages: say so when it matters. For
a big, regulated or distributed system, suggest a review by an experienced human architect. Never claim more than was
checked.

After you save `TECH_DECISIONS.md`, run `seal.js write` (skill `seal-check`).
