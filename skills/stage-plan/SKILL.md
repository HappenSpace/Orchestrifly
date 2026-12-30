---
name: stage-plan
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: the stage table of the CR lane, the feasibility study, paths and skipping, part items, profile readiness (2b) and the design and plan approval (size, point of no return, do-not-touch exceptions). Load it before the requirement, the feasibility study and the design and plan.
---

# The CR lane stages up to the design and plan
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command.

## 3. Run the stages (one after another; only the parallel work named below runs together)
| # | Agent | Phase | Output |
|---|---|---|---|
| 1 | business-analyst | - | `01-requirement.md` |
| 2a | team-lead | FEASIBILITY | `02a-feasibility.md`, only for a big, unclear or from-scratch item (see below) |
| 2 | team-lead | SPEC | `02-design-and-plan.md`: the design, the size and the Task list |
| 5 | (you) prepare the workspace | after that approval | see below |
| 6 | senior-developer | IMPLEMENT | changes in the code folders, `03a-progress-log.md`, `04-dev-handoff.md` |
| 7 | (you) the gate script | - | `04a-build-gate.md` (fail goes back to step 6) |
| 8 | code-reviewer | - | `04b-code-review.md` (changes required goes back to step 6) |
| 8b | security-reviewer | REVIEW | `04d-security-review.md` (changes required goes back to step 6; it runs at the same time as stage 8) |
| 9 | qa-engineer | DESIGN, then EXECUTE; or owed (skill `test-lane`) | `05-test-plan.md`, `06-test-report.md` (defects go back to step 6) |
| 10 | release-devops | PREPARE | `07-release-notes.md`; a script builds `08-release-record.md` |

**Feasibility (2a).** After the requirement is approved, decide whether a feasibility study runs first (a big, unclear or
from-scratch item; the rules, the popup wording and the verdict handling are in the skill `special-items`, section
"Feasibility study (2a)": load it then). Otherwise the spec starts with a short feasibility section. **Before the Team Lead:** no code and no passing `TECH_DECISIONS.md` (`tech-check.js`): run `tech-architect`, even after a "Not yet".
**Paths and skipping.** Right after the user confirmed the request ask how the item should run and which stages to run (skill `item-paths`, "The start choice"), before each chosen stage ask "Before each stage" (same skill), and whenever the user asks to skip a stage ("skip
QA design", "skip to development"), load the skill `item-paths` and follow it.

A part item skips stage 1; its first stage is the Team Lead.

Besides DESIGN and EXECUTE, qa-engineer has a third phase, RECORD, used only to write the user's manual results
into `06-test-report.md` (see "Reporting manual results" below).


### Stage 2b: profile readiness (right after the technical spec is approved)
Read the project's profile. List the values marked NOT CONFIGURED that this item needs, from the Team Lead's table
"Profile values this item needs" and from the profile. Show them in plain words: what each is for and what happens
without it (for example "without a test command the gate cannot run tests"). Ask about all values in one box (one
question for each, up to four): **Use the proposal (Recommended) / Change it / Leave it for now**. Apply the answers through the approved-update step in `workspace-guide`, and write the
questions and answers into the Q&A section and `DECISIONS.md`. Rules and skills: if `rules_files` or
`skills_folders` are NOT CONFIGURED, say so, say that a work item of its own writes them with you once the project
has enough code, and continue. Never block the item for a value the user chose to leave.

### The design and plan: size, point of no return, do-not-touch exceptions
Above the popup say the size in one line (skill `item-paths`, "Size and the Express path").

If it has a "Point of no return" list that is not "none", say it in plain words above the popup, in one
sentence: "This plan has a step that cannot be undone: <step>. Approving it means you accept that step and its backup
plan." The popup answer is the approval; do not ask a second question. Write the accepted steps in `DECISIONS.md`.

For each task that changes a `do_not_touch` file ask a **separate** question (the file, the exact change, why): "No - leave
the file alone (Recommended)" or "Approve this one change". When the
implementer starts, add a row for each approved exception to the
"Approved exceptions" table of STATUS.md (absolute path, task, date, `active`); set it to `done` as soon as the
task is finished.
