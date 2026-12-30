---
name: item-paths
user-invocable: false
description: >-
  Paths and skipping stages in the CR lane (and any lane): the Express path for a small, clear change (a short spec with a task list instead of a plan, light reviews), the custom skip of a stage with its warning tiers, and how a skip is recorded. Load it right after the user confirmed the request (the stage choice), before each stage of the CR lane, and whenever the user asks to skip a stage.
---

# Paths and skipping stages
Read together with the work-item command: the sections it names (Stage 5, Showing a stage file in the popup, Loops and
caps) are in it. The Fix lane has its own Express path (skill `item-lanes`); the skip rules below apply to every lane.

## The stage list (shown before the start question)
Show it as plain text first, with its numbers; the boxes of the start choice use the same numbers and names. Every stage is optional. The times are "usually" (measured on two items), not promises. A stage that does not apply shows "not needed for this item".
```
The stages of this item. You choose which ones to run.
1. Plan: the Business Analyst turns your request into a detailed requirement. A feasibility study (a go or no-go check) is added only for a big, unclear or from-scratch item.
2. Design: the Team Lead writes what to build, the rules and the ordered tasks, in one document (the design and plan). When there are screens, a UI design (mock-up) can come first.
3. Development: the product code is written, task by task (the tests come at the Test stage), and the developer reports what was built, file by file.
4. Build and gates: the build, the existing tests, lint and scans (usually 2 to 6 min). The plugin runs them, you build and test yourself, or you skip it.
5. Review: an independent code review and an independent security check, together (usually 2 to 9 min). Risky to leave out, most of all when the item touches login, secrets, data access or encryption.
6. Test: QA designs the cases, writes the test code and runs it. You can owe them: a Test item writes them later.
7. Deploy: notes and the deploy plan for whoever deploys; afterwards you report how the deploy went.
```
This list is for the CR lane; the Fix and Query lanes have their own stages.
**The seven stages and the steps inside them.** Each step keeps its own check and approval, and one step can be skipped on its own with "Custom skip" ("skip handoff", "skip security review"). A stage that is not ticked sets all its rows to `skipped by CEO (not chosen at the start)`. "Before each stage" is asked once per stage of the seven, not for each step inside it. The orchestrator's own section names ("Stage 5: prepare the workspace", "Stage 7: the gate", "Stage 10: release") and the `STATUS.md` rows stay as they are.
| Stage | Its steps (`STATUS.md` rows) |
|---|---|
| 1 Plan | Requirement (BA); Feasibility (TL, only when it is needed: skill `special-items`) |
| 2 Design | Design and plan (TL); a UI design CR first when chosen (skill `design`) |
| 3 Development | Development (with `04-dev-handoff.md`) |
| 4 Build and gates | Build/test gate (skill `stage-gate`: the plugin, the CEO, or skipped) |
| 5 Review | Code review; Security review |
| 6 Test | QA test design; QA execution (or owed) |
| 7 Deploy | Release; Deploy result |

## The start choice (before the first stage: right after the user confirmed the request; for a part item, when it starts)
Ask it once per item: when `STATUS.md` already holds a `Path:` the user chose, do not ask again. An item with `Start: requirement only` (skill `roles`) is asked when it goes on after the requirement. A part item has no requirement popup: ask it right after the user confirmed the request, before its first stage starts.
Show the stage list above, then ask: **How should this item run?**
1. **Standard: run all stages (Recommended)**: "Every stage runs. In Manual mode I still ask before each one whether to run or skip it."
2. **Custom: choose the stages to run**: "You tick the stages you want. Every stage has its own box."
3. **Same as `<item number>`** — only when a sibling part (same `parent.json`) or the item this one continues from already has a `Path:` in its `STATUS.md`: copies that item's stage choice and skip reasons as this item's own (write `Path: full (free skips chosen by CEO, same as <item number>, <date>)` or `Path: express`, matching what was copied). This option never copies `Run mode:` or `Artifacts:` — those are always asked fresh below, for every option, including this one.
4. **Quick**: "For a change you check yourself: only Plan, Design and Development run (the feasibility study only when it is needed). No build, review, tests or release notes in the plugin; the tests are owed. No question before each stage. Every approval stays."
**Quick** ticks Plan, Design and Development (the feasibility study follows its rule, only when it is needed). Build and gates, Review and Deploy are set to `skipped by CEO (Quick)` and Test to `owed` (skill `test-lane`, as a Tests stage that was not ticked); "Before each stage" is not asked. At the choice say one line, recorded in `DECISIONS.md`, with no question: "Quick runs no build, no review and no tests in the plugin; you check the code yourself. The tests are owed." Tell the team-lead: "The user chose Quick: use the Express path when the `light_cr_limits` allow it." When the requirement or the design and plan touches login, permissions, money or personal data, say so in plain words and ask once: **Add the Review stage (Recommended) / Keep Quick**; a yes ticks Review (the code review and the security review run as usual).
The question box holds the choices in this order: **Standard (Recommended) / Quick / Custom**, and **Same as `<item number>`** as the fourth when option 3 applies. "Other" (the box's own) is for anything else the user wants to say.
Write the choice in `STATUS.md` as `Start: standard | quick | custom | same as <item>`. Quick is offered only in the CR lane; a Bug, a Defect and a Query keep their own lane rules (skill `item-lanes`).
For 2, ask in ONE AskUserQuestion call two multi-select questions that together list EVERY stage as a box: "Which of these stages do you want to run?" for 1 to 4 and 5 to 7. Option label: `<number> <name>`; description: what it does, usually how long, and what you lose if it is left out (the table in "Custom skip"). Name the recommended stages in the question text (a box cannot be pre-ticked). If no box of a group is ticked, ask once: "You chose none of <numbers>. Is that right?" **Yes, none of them / No, let me choose again**. Stages not ticked are not run and are never asked about; give the consequences as in "Custom skip" (one line each, one combined question for the risk stages).

**Whichever of 1 to 4 the user picks, the start choice is not finished yet: always ask the run mode next** (skill `run-mode`), in the same turn, before the first stage runs. This is not optional and not tied to option 2 only — a "Same as `<item number>`" answer still gets its own fresh Auto/Manual (and Artifacts) question. Auto runs the chosen stages to the end without the "Before each stage" question and without approvals.
**Size and the Express path:** there is no path question (Standard, Quick and Custom choose the stages, not the size). The team-lead decides the size from the real code (for a part item: only the requirements labelled [part N]) and writes it as the first line of the design and plan (`Size: small | medium | large`). Above the popup say the size and what it means, in one line; the approval confirms it, and "size medium" (or small, large) typed there changes it (call the team-lead again). `Size: small` is the Express path below. A stage the user left out, or a project from scratch, is never Express: tell the team-lead.
Write `Path: express | full` in `STATUS.md`; the Express rows as `skipped (express path)`. A skip the user chooses is a Full path with free skips: write `Path: full`, the skipped rows as `skipped by CEO (<reason>)` (a stage not ticked: `skipped by CEO (not chosen at the start)`), and record them as in "Recording". The Task list of the design and plan names every SEC#, PERF#, A11Y# and PRIV# (the ledger checks it).

## The request check (before the stage choice)
Show the request itself, never only a question. In a popup (`stage_view` `decisions` or `all`) follow "Showing a stage file in the popup": header `# Request - <item number and title>`, the box, the four lines (what this is: your request as saved; what it contains: its size and the files of `attachments/`; if you approve: the stage choice comes next and the bots get the related earlier items as context, listed here, or none; your choices: Yes, No or a comment to change it, the typed words "no related" (drop the related items), "pause" and "stop"), then `---` and the line `{{STAGE FILE: <item folder>/source/request.md}}`. The popup answer is the approval. With `stage_view: link`: say the same lines in chat with the clickable link, then ask **Yes, the request is complete (Recommended) / Pause here / Stop this item** (Other: "change: <text>" or "no related"). A change goes into the inbox original, which you copy again (step 1 of "Start a new item"), and you show it again. Do not name the next stage: the stage choice decides it.

## Before each stage (CR lane)
**Manual mode only.** With `Run mode: auto` in `STATUS.md` this question is never asked and the stage simply runs. With `Start: quick` it is not asked either; the approvals stay.
Before a stage that the user ticked starts, the first one included, ask one question box: "Next: <number> <stage name> (<what it does>; usually <time>). Do you want to add anything for this stage first?" **No, start it (Recommended) / Yes, I'll type my details** (skill `run-mode`, "Stage notes") **/ Skip it** (what you lose: the line of "Custom skip") **/ Pause here**. Skip follows "Custom skip" (the risk question and the recording). Ask it once per stage (not again for a fix round or a re-check), never for a stage that was not ticked, and never as a typed word in a popup. For the security review of an item in a sensitive area, put "No, start it" first and add the extra line of "Custom skip". The Tests stage has its own question: skill `test-lane`.
After an approval do only the approved work. Do not read for, draft or prepare a later stage until the user has answered this question for it.

**Express path:**
| # | Agent | Phase | Output |
|---|---|---|---|
| 1 | business-analyst | - | `01-requirement.md` (as always) |
| 2 | team-lead | SPEC | `02-design-and-plan.md` with `Size: small`: short |
| 5 | (you) prepare the workspace | after that approval | as in the CR lane |
| 6 | senior-developer | EXPRESS | changes, `03a-progress-log.md`, `04-dev-handoff.md` |
| 7 | (you) the gate script | - | `04a-build-gate.md` |
| 8 | code-reviewer | EXPRESS | `04b-code-review.md` with its "Security check" section: one run for both reviews |
| 9 | qa-engineer | EXPRESS, or owed (skill `test-lane`) | `06-test-report.md` (QA writes a short case list and its test code, runs it, reports) |
| 10 | release-devops | PREPARE, then ACT | short notes and record |
- Give the team-lead and the developer the `light_cr_limits` line of the profile (default: at most about 5 files and 150 changed lines of
  code, no new package, service, data store or outside connection, no database schema or API contract change, no
  sensitive area, no `do_not_touch` file).
- The developer checks the size first (phase EXPRESS, as in the Fix lane). "TOO BIG" (nothing was changed) or the
  reviewer's WIDER REVIEW NEEDED: say why in plain words and ask **Switch to the Full path (Recommended) / Stop**. Full
  then means: the team-lead completes the document as `Size: medium`, and the code review and the security review run in full.
- One review run: set the Security review row to `in the code review (express)`; the security-reviewer does not run and
  there is no `security` check. This is the same for the Express path of the Fix lane.
- Checks: after the design and plan `stage-close.js check "<item folder>" spec`; after the developer `handoff`; after QA
  `test-report`. The ledger proves every R#, SEC#, PERF#, A11Y# and PRIV# in them.
- Loops, caps, re-check sizes and the one approval question for open review items are unchanged.

## Custom skip (any lane, any time before the stage starts)
The user can type "skip" (the next stage), "skip 5" or "skip code review" (a number of the stage list, or its name, or the name of a step inside a stage), or "skip to development", at any approval or at the start. Typing `skip` alone means the next stage. Nothing is skipped silently.
**Tier A: free skip.** Say the consequence in one plain line, then skip. If the user names several, give one line each.
| Stage | What the user loses |
|---|---|
| Feasibility study | "I start the spec without the go or no-go check." |
| Developer handoff | "The reviewers get no file list, and I cannot prove every requirement was built. The change list comes from git or the change report." |
| Release notes | "No written notes, commit list or deploy plan for whoever deploys." |
**Tier B: risk skip.** Say the consequence in plain words and ask **No, keep it (Recommended) / Yes, skip it**. When the user chose several risk stages, ask ONE question for all of them: each stage with its consequence, then **No, keep them (Recommended) / Yes, skip them** (a user who wants only some types which). The stages are: the **build and test gate** ("nothing runs the build and the tests for you; mistakes
found later cost more"), the **code review** ("no independent check of the code against the rules") and the **security
review** ("no independent security check; any weakness stays unless you check it yourself"). The tests are never skipped, only owed (skill `test-lane`).
**Sensitive area:** the security review may be skipped like any stage, but when the item touches login, secrets, data access or encryption, the risk question carries this extra line: "This item touches <the area>. Without the security review nobody checks it for weaknesses. Keep it (Recommended) / Skip it anyway." Write the answer into `DECISIONS.md` and name it in the release notes.
**Never:** the safety hooks; the approvals and the user's yes for every outward action. The user may still stop the item.
**Recording.** Set the stage row in `STATUS.md` to `skipped by CEO (<reason>)`, write the entry in `DECISIONS.md` (time,
the stage, the consequence line and the answer), and run no check for it. Tell each later agent: "<stage> was skipped
by the CEO; do not expect or read its file." A stage cannot be skipped after it has run. If a skipped stage's file is
needed by a later check (the handoff for the ledger), run only the checks that can still run and
say which one could not. When the requirement or the spec was not run, the later agents work from the request (`source/request.md`) and the files that exist; the closing says which checks could not run.
