---
name: item-folder
user-invocable: false
description: The work-items folder layout of a project (inbox, items, counters, index), item naming such as CR001-Export Invoices, the file numbering 01 to 08 plus 02a and 03a, STATUS.md, DECISIONS.md and the baseline area, and who owns each file. Use when creating, listing, numbering or reading an item in the SDLC flow.
---

# Work-items folder and item folders

Every project has its own work-items folder inside the Orchestrifly folder. Items, counters and the index are per project. The code folders hold only code.

```
<workspace folder>/Orchestrifly/projects/<Project>/work-items/      (workItems in workspace.json)
  _counters.json                          next number per type (kept by the plugin; the user never sees it)
  INDEX.md                                one line per item
  LESSONS.md                              the project's lessons list (see "LESSONS.md"); created at the first accepted lesson
  TECH_DECISIONS.md                       the project's technology decisions (the `tech-architect` skill; 21 areas, checked by `tech-check.js`); the agents follow it
  TESTS_OWED.md                           items that owe their tests (skill `test-lane`)
  FOLLOWUPS.md                            the project's open follow-ups (see "FOLLOWUPS.md"); created at the first accepted follow-up
  (a type's folder is made with its first request or item)
  _inbox/<Type>/INB<nnn>-<name>/          one folder per request, not started (see "Inbox numbers"): request.md, attachments/ (optional),
                                          part-1.md, part-2.md (only if it was split). Older flat files
                                          (<name>.md and <name>-attachments/) still work.
                                          The original stays here after the item starts (see "Attachments and the inbox")
  _items/<Type>/<Prefix><nnn>-<Short Title>/   started items; one folder each; never moved
  _handover/<number>-<title> v<n>/        sent to another person (skill `handover`)
  _archive/                               later, optional: finished items
```

## Types, prefixes and lanes
The types come from the project's profile (`types:`). Defaults:

| Type folder | Prefix | Lane |
|---|---|---|
| `CR` | `CR` | CR lane (full flow, starts with the BA) |
| `Bug` | `BUG` | Fix lane (no BA; Express or Full path) |
| `Defect` | `DEF` | Fix lane (the same as Bug) |
| `Query` | `QRY` | Query lane (a question: the Team Lead writes an answer, no code) |
| `AdHoc` | `ADH` | Ad-Hoc lane (investigate first) |
| `Discussion` | `DIS` | Discuss lane (talk it through; DISCUSSION.md; then inbox requests) |
| `Security` | `PEN` | Hacker lane (read-only security assessment; its files: skill `hacker-lane`) |
| `Test` | `TST` | Test lane (QA writes the owed tests; skill `test-lane`); always available |
| `PRReview` | `PRR` | PR review (one pull request, read-only; its files `source/pr.md`, `source/pr-<round>.diff`, `04b`, `04d`: skill `pr-review`); always available |

A CR whose request says `Path: design` (title starting `UI - `) has only `01-design-brief.md` and `02-mockup.html` (design only, no code).

A type line may carry `source`, `started` and `done` (from the tracker, set at init); an unlisted type is not used.
The stages of the CR lane are in the work-item command; those of the Fix and Query lanes are in the `item-lanes` skill.

## Inbox numbers (INB)
Every new inbox request gets the next number of the project's `INB` counter, shared by all types, so the numbers show the order in which requests arrived: `_inbox/<Type>/INB014-<title>/request.md`. Allocate it with `node "<workspace-guide folder>/inbox-number.js" next "<work-items folder>"` (it keeps `_counters.json`: the larger of the counter and the highest INB number found in the inbox folders, plus 1), never by counting yourself. A part of a split item keeps the number of its request folder. An older request without a number still works and is listed after the numbered ones. The INB number is never the item number: the item gets its own number (CR014) when it starts; write "INB015 -> CR014" in the Source file row of `STATUS.md` and in the item's `INDEX.md` row. `inbox-number.js resolve "<work-items folder>" INB015` prints the request folder, its type, and the item that started it (if any). `inbox-number.js number "<work-items folder>"` is a dry run that lists the older, not started requests with the number each would get (by creation date); the user's yes, then `--apply`. It renames only a request that no item records, never overwrites, and never touches a started item's folder.

## Attachments and the inbox
- One request, one folder: `_inbox/<Type>/<name>/request.md` (first line the title) and the files in `_inbox/<Type>/<name>/attachments/` are everything that belongs to it, so nothing is matched by name. New requests are always written in this form (by a split, a follow-up, a suggested next item, or text typed in the chat).
- An older flat request (`<name>.md` with `<name>-attachments/` and any file whose name starts with `<name>`) still works. The tidy offer in the work-item command moves it into the folder form with `inbox-tidy.js` (it only moves, never edits or overwrites).
- A picture or PDF alone in the inbox: ask "Is this an item of its own, or an attachment of <item>?"
- When an item starts, `request.md` is **copied** to `source/request.md` and `attachments/` to the item's `attachments/`; the originals stay in the inbox so the user can compare. There is no separate raw-item file: `source/` is the exact request. The inbox name and the SHA-256 of the request are recorded in `STATUS.md` (row "Request").
- A request whose SHA-256 equals the one recorded for an item of the same type is "imported as <number>", not a new item. The same inbox name with a different hash is "changed since <number> was started".
- A part of a split request is `part-N.md` in the same folder; a part has no attachments of its own (the parent's requirement already covers them).

## Special items: project rules and skills
"Understand this project <code folder>" and "Update project rules and skills <code folder>" are run by the skill `understand-project` (no BA, QA or gate; see `project-knowledge`).

## Numbering (per project)
- Each type has its own counter inside the project. The number is allocated when an item is started for the first time, never earlier. `CR001` exists in every project.
- Next number = the larger of (the counter in `_counters.json`) and (the highest number found by scanning the folder names in `_items/<Type>/` and `_archive/`), plus 1. Write the counter back immediately.
- Zero-pad to 3 digits (`CR001`, `BUG012`); numbers of 1000 and above simply grow (`CR1000`).
- The source ID from the item source (for example Azure DevOps #1234) is never used as the number. It is recorded in `STATUS.md` and `INDEX.md` next to the number.

## Naming
- Item folder: `<Prefix><nnn>-<Short Title>`, with **no spaces around the hyphen**: `CR001-Export Invoices`.
- Split parts: the title never contains the project name; it says only what the part delivers (for example `CR002-Project skeleton and signup`); the parent keeps its original title.
- Remove the characters Windows does not allow in the title (`\ / : * ? " < > |`), trim it and shorten it to about 50 characters.
- With git, the branch in each code folder is `item/<Prefix><nnn>-<slug>` (the title in lower case with hyphens), for example `item/CR001-export-invoices`.

## Files in an item folder

| File | Written by |
|---|---|
| `00-raw-item.md` | only in older items: the orchestrator's copy of the request. New items have none: `source/request.md` is the exact request. |
| `01-requirement.md` | business-analyst; in the Fix lane the team-lead (phase PROBLEM: the problem statement, with the Fix note on the Express path) |
| `01-answer.md` | team-lead (phase ANSWER): only in the Query lane |
| `01-finding.md` | team-lead (phase FINDING): Ad-Hoc lane only |
| `02a-feasibility.md` | team-lead (phase FEASIBILITY): only for a big, unclear or from-scratch item; before the technical spec; verdict GO, GO WITH CONDITIONS or NO-GO |
| `02-design-and-plan.md` | team-lead: the design, the size and the Task list (an older item: `02-technical-spec.md`) |
| `03-implementation-plan.md` | only in older items: the plan of the former planner |
| `03a-progress-log.md` | senior-developer: a checkbox per plan task and a progress log, kept while implementing |
| `04-dev-handoff.md` | senior-developer |
| `04a-build-gate.md` | the gate script (`gate.js`), run by the orchestrator |
| `04b-code-review.md` | code-reviewer |
| `03b-plan-addendum-<n>.md`, `04c-dev-handoff-fix-<n>.md` | team-lead (a change to the approved Task list; a small change does not need one: see `item-lanes`, "Small change") and senior-developer (a fix round or a small change): the ledger checks each together with the main file and the other round files |
| `04d-security-review.md` | security-reviewer (round files `04d-security-review-round-<n>.md`, quick re-checks `04d-security-review-recheck-<n>.md`) |
| `05-test-plan.md` | qa-engineer (DESIGN phase) |
| `06-test-report.md` | qa-engineer (EXECUTE phase), with the sign-off verdict |
| `phases.md` | orchestrator: only for an item that was split into parts (state `split`): the parts, their order and their inbox files |
| `parent.json` | orchestrator: only for a part of a split item: the parent item folder and the part number; the part has no `01-requirement.md` of its own (its requirements are the parent's `[part N]` ones) |
| `08a-deploy-result.md` | release-devops (phase DEPLOYED): what happened when the release was deployed, in the CEO's own words; written after the release, not approved as a stage |
| `06a-manual-checklist.md` | qa-engineer (EXECUTE): one row per manual case, filled in by the CEO; read again in the RECORD phase |
| `07-release-notes.md` | release-devops |
| `08-release-record.md` | a script (`release-record.js`), from facts; no approval |
| `STATUS.md` | orchestrator (see the `status-file` skill) |
| `DECISIONS.md` | orchestrator: every question asked, every answer and every decision, in time order |
| `brief.md` | built by a script (`stage-close.js check` after every stage, or `stage-close.js brief`): an overview of the item for the agents (see the `item-memory` skill). Not a stage file: no approval, no hash; nobody edits it |
| `mapping.json`, `history/`, `cases-basis.json` | scripts (skill `handover`) |
| `baseline/` | orchestrator and the safety hooks, only for code folders without git (see the `change-tracking` skill): `manifest-<i>.json`, `_active.json` or `_closed.json`, `files/<i>/...` |
| `changes-<i>.md` | orchestrator: the change report of code folder number i (without git) |
| `source/` | a copy of the original request (`source/request.md`), made with a copy command when the item starts; the original stays in the inbox |
| `attachments/` | a copy of the attachments of the request (the folder itself is the list; the business-analyst reads them and names them in the requirement) |

Optional roles added later continue the numbering from `09`.

## Ownership rules
- Nobody edits another role's file. If an input has a problem, report it in your final message; the orchestrator routes it.
- **One exception, only for the orchestrator:** it may append a section at the end of a stage file, headed exactly
  `## CEO Q&A and decision (written by the orchestrator)`
  It lists each question Claude asked for that stage (with the options and the CEO's answer, including free text) and the decision (Approve and continue, Approve and pause, Request changes with the comments and the revision number, or Stop) with date and time. It never edits anything above that heading. Agents never write this section.
- Everything above that heading is the agent's content; the integrity check (see `status-file`) covers exactly that part.
- Never write secrets, keys or credentials into any file in the folder; mask them.

## INDEX.md
One table, one row per item, updated by the orchestrator:

| Number | Type | Title | Source | Stage / state | Code folders | Branch or mode | Change state | Updated |
|---|---|---|---|---|---|---|---|---|

The change state column is refreshed from git (or from the change report without git); a change is written only after the CEO approves it.

## LESSONS.md
One short list per project, written by the orchestrator only after the user accepts proposed lessons (at most about 30 lines). Header, then one row per lesson:

| ID | Date | From | For | Lesson |
|---|---|---|---|---|
| L001 | 2026-10-21 | CR005 | BA, TL | Login items: ask about lockout and password reset in the requirement. (Fact: ...) |

`For` is `ALL` or roles (BA, TL, reviewer, QA). Agents read the lines for their role at the start of a stage (see `handoff-format`). A lesson that becomes a project rule leaves the list through an "Update project rules and skills" item; a lesson that no fact supports any more is dropped.

## FOLLOWUPS.md
The project's open items that no stage owns: accepted findings, simplifications not applied, similar places, "proper fix later", compliance points to confirm, tools that are NOT CONFIGURED. Written by the orchestrator only after the user accepts proposed follow-ups at the end of an item (the same question as the lessons). Agents do not read it (no extra cost); the orchestrator shows only the number of open rows when the user picks the project.

| ID | Date | From | Kind | Source | What | Status |
|---|---|---|---|---|---|---|
| F001 | 2026-10-21 | CR005 | similar place | 04b F7 | The same missing timeout in loginApi.ts | open |

`Status` is `open`, `in inbox <file name>` (the user turned it into an inbox item), `done` or `dropped`. Nothing is deleted; the orchestrator counts only `open` rows.

## `_counters.json`
```json
{ "CR": 0, "BUG": 0, "DEF": 0, "QRY": 0 }
```
The value is the last number used for that prefix in this project.
