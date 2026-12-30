---
name: status-file
user-invocable: false
description: >-
  The STATUS.md format used to track and resume a work item: stage states including paused and stopped, loop counters, code folders with their mode (with or without git), change state, approved do_not_touch exceptions, outward actions, and the file integrity check. Use when the orchestrator starts, updates, resumes, pauses or lists an item.
---

# STATUS.md

One `STATUS.md` per item folder. The orchestrator rewrites it after every stage and every CEO decision. It is what lets `/orchestrifly:work-item` resume an item after a session ends, a pause or a switch. Read it with the Read tool before editing it.

## Template

```markdown
# STATUS - CR001-Export Invoices

- Project: <name>
- Start: standard | quick | custom | same as <item> (the start choice; skill `item-paths`; missing in an older item means standard or custom, as its rows show; `requirement only` until the item goes on, skill `roles`; `only my part (<part>)`, skill `handover`; `my lane`, skill `my-lanes`, with a line `- My lane: <name>`)
- Gate: plugin | me | skip (the choice of Build and gates; skill `stage-gate`; missing means the profile's `gate_default`)
- Run mode: auto | manual (asked once after the stage choice; skill `run-mode`; missing means manual)
- Artifacts: auto | manual | no (readable pages, skill `artifacts`; separate from the run mode; missing means no)
- Artifact: <stage> yes (a page of that one stage, after a yes at the start of a shortcut; older items keep the line above)
- Number: CR001   Type: CR   Lane: CR
- Source: <adapter> / <organization or project> / <source id>
- Source file (local-file items): <file name in the inbox> | SHA-256 <hash of the copy in source/>
- Title: <title>
- Current stage: <stage name>
- State: in progress | awaiting approval | paused | stopped | handed over | done
- Waiting for: <the next stage; only when handed over, skill `handover`>
- From: <first number, version, person; only an item that was taken in>
- Paused after: <stage, or empty>
- Last updated: <date and time>

## Code folders
| Folder | Path | Mode | Item branch (git) or baseline (no git) | Base |
|---|---|---|---|---|
| <name> | <absolute path> | with git / without git | item/CR001-export-invoices / baseline taken <date> | main / n/a |

## Stages
| Stage | File | State | Approved by CEO (date) | Hash |
|---|---|---|---|---|
| Request | source/request.md | not started | | |
| Requirement (BA) | 01-requirement.md | not started | | |
| Feasibility (TL, only big, unclear or from-scratch items) | 02a-feasibility.md | not needed (a short section in the spec) | | |
| Design and plan (TL) | 02-design-and-plan.md | not started | | |
| QA test design | 05-test-plan.md | not started | | |
| Development | 04-dev-handoff.md | not started | | |
| Build/test gate | 04a-build-gate.md | not started | | |
| Code review | 04b-code-review.md | not started | | |
| Security review | 04d-security-review.md | not started | | |
| QA execution | 06-test-report.md | not started | | |
| Release | 07-release-notes.md | not started | | |
| Deploy result (reported by the CEO, optional) | 08a-deploy-result.md | not reported | | |

The two QA rows run after the security review. When the tests are owed (skill `test-lane`) both say `owed`. On the Express path the Security review row says `in the code review (express)`. An older item keeps its rows Technical spec (02-technical-spec.md) and Implementation plan, and its `Path: light` means `express`. A Test item (`Lane: Test`) has only the rows Request, QA test design, Development (only for a defect fix), Build/test gate, Code review, QA execution and Release.

## Loop counters (caps from the profile)
| Loop | Used | Cap |
|---|---|---|
| Developer failed attempts on one problem | 0 | 3 |
| Build/test gate rounds | 0 | 3 |
| Code review rounds | 0 | 3 |
| Security review rounds | 0 | 3 |
| QA fix-and-retest rounds | 0 | 3 |
| Quick re-checks (small fixes) | 0 | no cap |

At a cap, stop and ask the CEO.

## Change state (read from git, or from the change report; any change to this section is written only after the CEO approves)
| Folder | Mode | Branch exists / baseline taken | Changes (git: commits ahead and working tree; no git: added, modified, deleted) | Merged | Pushed | PR |
|---|---|---|---|---|---|---|
Last checked: <date and time>

## Approved exceptions (do_not_touch)
| File | Task | Approved | Status |
|---|---|---|---|

## Open questions
- <question> - asked <date> - answered <date or "open">

## Decisions and deviations
- <date> <short line; the full question and answer are in DECISIONS.md>

## Outward actions (the plugin does them only when the CEO asks for one in his own words)
- With git: Commit: by the user | done <commit id>
- Without git: Accept the changes: not asked | declined (stopped) | accepted <date>
- Push: not applicable | not asked | declined | done <date>
- Pull request: not configured | not asked | declined | <link>
```

## Lanes
`Lane:` in the header is `CR` (with `Path: express | full | design`, see the skill `item-paths`), `Fix` (Bug and Defect, with `Path: express | full | not chosen`) or `Query`, or `Ad-Hoc` (until its finding says code change; then the Lane becomes `CR`), `Discuss` (an older item may say `Design`). `Hacker` is a Security Assessment; its rows are in the skill `hacker-lane`. `PR review` is a PRReview item; its lines and rows are in the skill `pr-review`. A Fix item with the Express path has the rows QA test design, Implementation plan and the technical spec set to `skipped (express path)`; a Query item has only the Raw item row and `Answer (01-answer.md)`. A batch lead lists its members in the header (`Batch: BUG003, BUG004, ...`); a member item has only `Included in the batch of <lead>`.

## States
- Stage state: not started, in progress, awaiting approval, approved, changes requested, **skipped (express path, or "skipped by CEO" with the reason)**, **paused**, **stopped**.
- A stage becomes `approved` only after the CEO's explicit approval; record the date and the hash.
- **Pause** ("Approve and pause here" or the user switching): record the approval if the stage was approved, set the item state to `paused` and "Paused after: <stage>", write the Q&A section, update `INDEX.md`, and go back to the project picker. Resume continues at the next stage (or asks again if the stage was not finished).
- **Stop:** set the stage and the item to `stopped`, write "Stopped by CEO at <stage>, <date>, <reason if given>" here and in the current stage file's Q&A section, and end.
- If the CEO declines the commit (git) or the acceptance (no git), the item stops there: state `stopped`, outward action "declined (stopped)".
- An item whose stage is "in progress" without an output file was interrupted; offer to redo the stage.

## Approved exceptions (read by the safety hooks)
- A do_not_touch file may be edited only through a plan task the CEO approved. One row per file and task; **File must be an absolute path**; Status is `active` while the task is open and `done` once the task is finished. The hooks read this table: `active` lets only that one file through, never secret files, `.git` or the profile.
- Add the row only after the CEO approved the task, and set it to `done` as soon as the task is done. A new change to the same file needs a new task and a new approval.

## Change state refresh
- Reading is read-only and needs no approval. With git: for each code folder check that the item branch exists, the commits ahead of the base, whether the working tree is clean, whether the branch is merged into the base, whether it exists on the remote, and the pull request if a code host is configured. Without git: compare the baseline with the folder (the change report in the `change-tracking` skill).
- If what you find differs from what this file says (for example the CEO committed or merged by hand, or edited files themselves), show what you found and ask before writing it here and in `INDEX.md`. If the CEO says no, leave the file as it is and show the difference again only when the state changes.

## Integrity check
- At approval, record the SHA-256 of the stage file's content **above** the `## CEO Q&A and decision (written by the orchestrator)` heading (the whole file if there is no such heading). Compute it with `node "<workspace-guide folder>/stage-close.js" hash "<file>"`. To check all approved files of an item at once, run `node "<workspace-guide folder>/stage-close.js" verify "<item folder>"` (OK, CHANGED or MISSING per file; it reads the Stages table below, so keep each file name and its hash in the same row; a Release row with two files uses `07: <hash>; 08: <hash>`).
- Hashes are written only in `STATUS.md`. `DECISIONS.md` and the stage files never repeat a hash, so there is nothing that can disagree.
- A part of a split item has no requirement file of its own: its Requirement row says "approved in <parent number> (part N)" and carries the parent's hash; on every resume the parent's `01-requirement.md` is checked like any approved file.
- Before each later stage, and on every resume, recompute the hashes of the approved files. If one changed, stop and tell the CEO which file; do not carry on silently. This detects an accidental or wrong edit; it does not prevent one.

## Rules
- Never put secrets, keys or credentials in this file.
- Keep the file current after every stage and every decision.
