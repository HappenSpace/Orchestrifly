---
name: special-items
user-invocable: false
description: >-
  Procedures for special situations in the work-item command: the feasibility study (2a) after the requirement, project rules and skills items, splitting a big item into parts, reporting the user's manual test results, and reporting the deploy result. Load it when one of these situations comes up.
---

# Special situations of the work-item command
These sections are part of the work-item command, kept here so that a normal item does not load them. They are read together with that command: the sections they name (Stage 4, Stage 5, Stage 10, Showing a stage file in the popup) are in it.

## Feasibility study (2a)
Decide right after the requirement is approved (and say it above the requirement popup, so it costs no extra question).
Run phase FEASIBILITY of the team-lead first, writing `02a-feasibility.md`, when **any** of these is true: the BA
proposed a split into parts (the study is for the parent); the requirement has open NEEDS CONFIRMATION points about
technology or architecture; the project has no code folders yet (a project from scratch) or the item adds a new
service, data store or outside connection; or the user asks for it. A part, a Fix or a Query item never has this step.
Otherwise the spec starts with a short feasibility section. Above the requirement popup say in plain words: "After you
approve, I run a short feasibility check first, because <reason>. Answer 'skip feasibility' if you do not want it."
"Skip feasibility" in the popup answer or a comment means the short section in the spec instead. Mark the STATUS row
`skipped (short section in the spec)`.
The study is a popup stage. Show it as in "Showing a stage file in the popup" and handle the verdict:
- **GO:** the popup answer is the approval; continue to the spec.
- **GO WITH CONDITIONS:** approving accepts the conditions; write them in `DECISIONS.md` and give them to the spec phase.
- **NO-GO:** say plainly above the popup that approving means going on anyway (the risks stay accepted) and that typing
  "stop" ends the item. Never continue to the spec without that answer.
Run the usual checks after it (`stage-close.js check "<item folder>" feasibility`: the inputs and the size only), record
the approval and hash in `STATUS.md`, and pass the study and its conditions to the spec phase.

## Project rules and skills items
(See `project-knowledge` and `understand-project`.) "Understand this project <code folder>" (when nothing was found) and "Update project rules and
skills <code folder>" (when rules or skills exist) are run by the skill `understand-project`, not by the CR stages: load it and follow it.
They have no requirement, plan, developer, gate or QA; say so in `STATUS.md`. Never create, change or regenerate rules or skills outside
this flow, and never when the manifest exists unless the user chose "Update".

## Splitting a big item (when the BA proposes it and the user agrees)
When the BA proposes a split (parts, order, reason), ask: split into separate CRs (Recommended when the parts are
independent) / keep as one. If the user splits: (1) the BA labels every requirement, acceptance criterion and Raw
coverage row with `[part N]` (the status of a raw row is "part N"); (2) write one file per part in the request's own
inbox folder, named `part-<N>.md` (for an older flat request, `<original name>-part<N>.md` next to it). Its **first line is the part's own title: short, saying only what
the part delivers, without the project name** (for example "Project skeleton and signup", "Login, welcome and
logout"). Then the part's statements word for word with their S# labels, and a line "Part N of M of <original
title>; parent <parent number>; comes after part N-1"; (3) run `node "<workspace-guide folder>/ledger.js" split
"<01-requirement.md>" <part 1 file> <part 2 file> ...` and fix the part files until it passes; (4) write `phases.md`
in the original item's folder (parts, order, files), set the original item's state to `split` in STATUS.md and
INDEX.md; it needs no more stages; (5) ask: **Start part 1 now (Recommended) / Later**. If now, start part 1 as in
"Start a new item", in the same chat. The other parts start the same way when the user chooses them, in order.

## Reporting manual results (QA stage and Resume)
When `06-test-report.md` is CONDITIONAL, ask once at the QA stage and on every resume: "Have you run some of the
manual cases?" **Yes, I will report them / Not yet (Recommended)**. If yes, take the user's answers
as written ("TC90 pass", "TC95 fail: second return was 0") and call qa-engineer with phase RECORD, giving it the
answers, one line per case. It updates `06-test-report.md` with a section "Manual results (reported by the CEO,
<date>)" and sets the verdict: every manual case passed = APPROVED; any fail = a defect, back to the
senior-developer (counts as a QA fix-and-retest round); some left = still CONDITIONAL with the remaining list.
The changed report needs the user's approval again and gets a new hash in `STATUS.md`. Never write a result the
user did not give. If `06a-manual-checklist.md` exists, tell the user its path and that filling it in is enough.
Read it on every resume and when the user says it is filled in; answers typed in chat work too.

## Reporting the deploy result (after the user has deployed)
The plugin never deploys; the user (or the person who deploys) does. Two ways in: the user opens the item by number
and says it was deployed, or the picker shows, under "Done, waiting for your deploy result" (at most 5 lines), items
whose `08-release-record.md` exists and whose `08a-deploy-result.md` does not. Ask once: **What happened? Deployed and
all checks passed / Deployed and a check failed / Rolled back / Not deployed yet**, and ask for a sentence or two (or
the result per check of the deploy plan); take the words as given, never invent a result. Call release-devops with
phase DEPLOYED and those words. It writes `08a-deploy-result.md`; show it as a link, set the `Deploy result` row of
`STATUS.md` (date and hash from `stage-close.js hash`), and write the entry in `DECISIONS.md`; no approval question.
If a check failed or the user rolled back, offer once: **Create an inbox item for it (Recommended: a Bug
when it is live) / No thanks**, and add the follow-up to `FOLLOWUPS.md` when the user says yes. At the end of
Stage 10, say in one line: "When you have deployed, open this item and tell me the result."

## Reporting an incident (a problem found later, in production)
The shortcut `/orchestrifly:work-item incident`. The plugin cannot watch production; the user tells it, and it turns
that into work. A failed check at deploy time stays in "Reporting the deploy result" above.
1. One question box: **What went wrong?** (the user's words, taken as given, never improved), **When did it start?**
   and **Which item or release?** (the project's `done` items from `INDEX.md`, newest first, at most 3 / I don't know).
2. **Bug (it is broken) (Recommended when it is live) / Defect (it works, but not as agreed)**.
3. Write the inbox request `_inbox/<Bug|Defect>/INB<nnn>-<title>/request.md` (`inbox-number.js next`): the title, the
   line "Found in production (incident), <date>", the user's words, when it started, and links to the original item
   folder and its `07-release-notes.md`, `08-release-record.md` and `08a-deploy-result.md` when they exist. Pasted
   logs or pictures go into `attachments/` with a copy command; mask anything secret-looking.
4. Add a row to `FOLLOWUPS.md`: from the original item, kind `incident`, status `in inbox <folder name>`.
5. Ask **Start it now (Recommended) / Leave it in the inbox**. Start goes to "2. Start a new item" (`item-start`) with
   that request: the Fix lane, its problem statement, Express or Full, as for any Bug or Defect.
