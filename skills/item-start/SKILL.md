---
name: item-start
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: choosing the item (the item list, resume, the offers under the list), starting a new item, and finishing or switching at the end. Load it for the item list, a new item, a resume and the end of an item.
---

# Choose, start and finish an item
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command. Load the skills `item-folder` and `status-file` with it, and `handoff-format` before "4. Finish or switch" if it is not loaded yet.

## 1. Choose the item (see `workspace-guide`)
- **The person first:** load the skill `roles` and run its `me.js get`; it says what is offered first and what a project without the code here leaves out. A person with only a part, an item with a `mapping.json` and an inbox request with a `handover.json`: load the skill `handover`; it starts such a request (not the steps below) and shows its number as "CR007 (from CR001)".
- An item number in the arguments opens that item (Resume), as always (`CR014`, `BUG002`). An inbox number (`INB015`) opens that inbox request (skill `item-folder`, "Inbox numbers"): run `inbox-number.js resolve`; if it started, say "INB015 started as CR014" and open CR014; if not, start it as its type. INB never replaces a CR number. Otherwise list: in progress, paused or **stopped**
  first (a stopped item shows as "stopped at <stage>", for example "CR001, stopped at Release"), then new items in
  `_inbox/<Type>/`: each **folder** with a `request.md` is one request (an older flat `<name>.md` file also counts);
  a `part-N.md` in a request folder is listed as its own entry ("<name>, part N"). List requests by INB number, lowest first, as "INB015 <title> (<Type>)"; older ones without a number come after; when some exist, offer once: **Number your older requests by creation date? Yes (Recommended) / Later** (`inbox-number.js number`: show the dry-run list, then `--apply`).
- Under the list, in one line each (only when they exist): the size of saved file copies that finished items still
  hold (`baseline/files` of items with `_closed.json`; offer the clean-up in `change-tracking`); the owed tests (`tests-owed.js count "<work-items folder>"`; on `propose: yes` offer a Test item, skill `test-lane`); the number of `open`
  rows in `work-items/FOLLOWUPS.md`
  ("5 open follow-ups; open one as an inbox item?"; a yes writes the inbox folder `INB<nnn>-<name>` (number from `inbox-number.js next`) with its `request.md` and sets that
  row to `in inbox <folder name>`), and the "Done, waiting for your deploy result" items (see "Reporting the deploy
  result").
- Do not show an inbox request as new when an item of the same type has the same SHA-256 recorded for its request in
  `STATUS.md`; show it as "imported as CR001". If the recorded inbox name matches but the hash differs, show it as
  "changed since CR001 was started" and ask what to do. A picture or PDF with no request is handled as in
  `item-folder` ("Attachments and the inbox").
- **My lanes:** when `work-items/my-lanes.json` exists, show its lanes by name after the types for new work; one of them, or an item with a "My lane" line: load the skill `my-lanes`.
- **Tidy offer:** when the type's inbox holds older flat files (`<name>.md`, `<name>-attachments/`,
  `<name>-partN.md`), offer once: **Move your inbox items into one folder per request? Yes (Recommended) / Later**.
  Yes: run `node "<workspace-guide folder>/inbox-tidy.js" "<_inbox/Type folder>"` (a dry run that lists the moves),
  show the list, and after the user's yes run it with `--apply`. It only moves, never edits or overwrites.

- **A project with no code folders and no items** (not when its code is `not-here`, skill `roles`): load skill `tech-architect` (it also covers an existing project
  without `TECH_DECISIONS.md` and a review on request); the user may say "Not yet" and discuss first (skill `discuss`). Then offer
  "Describe what you want to build" (recommended): save the user's words as an inbox request `CR/INB<nnn>-<Project skeleton>/request.md`
  and start it as a normal item.
- **Project rules and skills:** for each code folder that has code, add one special entry to the item list:
  **Understand this project <code folder>** (when nothing was found) or **Update project rules and skills
  <code folder>** (when rules or skills exist). See "Project rules and skills items" below.
- **Security:** when the project has code, add the entry **Check for security gaps (Security Assessment)**: it starts a PEN item (skill `hacker-lane`).
- **Pull request:** add the entry **Review a pull request**: ask for the PR URL, then follow the skill `pr-review`.
- **Resume** (the item has a `STATUS.md`): (a) read it with the Read tool; (b) refresh the change state for
  each code folder: with git, the branch, commits ahead, working tree, merged, pushed; without git, the change
  report if a baseline is active; (c) if what you find differs from the recorded status (for example the user
  committed or edited by hand), show it and ask before writing it to STATUS.md and INDEX.md; (d) integrity
  check: run `node "<workspace-guide folder>/stage-close.js" verify "<item folder>"`; if a file is CHANGED or MISSING,
  stop and say which;
  (e) show where the item stands in plain words ("paused after the requirement") and ask: continue, redo the
  current stage, or stop.
- **Resume of a stopped item:** show why it stopped, in plain words, and what changed since (for example "you
  declined the commit; the files are now committed"). Ask: **Report my manual results / Continue from here
  (Recommended) / Leave it as it is**. "Continue from here" reopens the stage it stopped at: at Release, record
  what the user did by hand (commit ids, accepted), then mark the item `done` and update INDEX.md. It never
  commits or merges anything itself. "Report my manual results" follows "Reporting manual results" below.

## 2. Start a new item
1. Allocate the number as in `item-folder` (per project; the larger of `_counters.json` and a folder scan, plus
   1; write the counter back). Make the folder of the type (`_inbox/<Type>`, `_items/<Type>`) when it is not there yet. Create `_items/<Type>/<Prefix><nnn>-<Title>/`. **Copy** (do not move, and with a
   copy command, never retype) the request to `source/request.md` (an older flat inbox file keeps its name in
   `source/`) and the request's `attachments/` folder to `attachments/`; the originals stay in the inbox, so the
   user can compare. No raw-item file is written: `source/` is the exact request and `attachments/` lists the files;
   pictures and PDFs are read by the BA. Record the inbox name and the SHA-256 of the request in `STATUS.md`
   (`stage-close.js hash`, see `status-file`, row "Request"). Create `STATUS.md` (with the code folders and their
   mode) and `DECISIONS.md`; add the row to `INDEX.md` (create it from the template if missing). Give every agent the
   path of the request file (older items may have `00-raw-item.md` instead; use what exists).
2. Ask the user to confirm that the request (`source/request.md`) is complete and correct (skill `item-paths`, "The request check"); with it, show similar earlier
   items (skill `item-memory`, load it). Then, for an item that can change code (not a
   Query), load `orchestrifly:change-tracking` and show its "Safety message" (one line per code folder: committed or not,
   and what the undo options are). It is information only; it never blocks.
3. **A part of a split item** (its inbox file says "Part N of M ... parent <number>"): write `parent.json` in the
   item folder: `{ "parent": "<absolute path of the parent item folder>", "part": N }`. The part has **no
   business-analyst stage and no `01-requirement.md` of its own.** Its requirement is the parent's approved
   `01-requirement.md`, and only the requirements labelled `[part N]` count. In the part's `STATUS.md` write the
   Requirement row as "approved in <parent number> (part N)", with the parent's hash taken from the parent's
   `STATUS.md`. On every resume check the parent's requirement hash like any approved file; if it changed, stop and
   tell the CEO. Give every agent the path of the parent's `01-requirement.md` and this sentence: "Your part is N.
   Only requirements labelled [part N] belong to you; the others belong to other parts." Then ask the start choice (skill `item-paths`, "The start choice").
4. **A Fix or Query item** has no business-analyst stage: its first stage is the team-lead (phase PROBLEM for Bug and
   Defect, ANSWER for Query). Write `Lane:` in `STATUS.md` as described in `status-file`.

## 4. Finish or switch
Update INDEX.md. Close the item as in the skill `handoff-format`, "When an item ends or items are created". After an item that added real code, when `rules_files` or
`skills_folders` are NOT CONFIGURED for an affected code folder, ask once: "Understand this project <code folder>? Yes (Recommended) / Later / No". Yes starts the flow above; Later is written into `STATUS.md` as
open. When `07-release-notes.md` lists proposals under "Lessons for project rules and skills" and the code folder
has rules, ask "Update the rules and skills? Yes (starts an Update item) / Later / No". When it lists proposed
lessons or open follow-ups, ask once for both: **Add these to the project lists? Add all
(Recommended) / Let me choose / No**, showing each lesson and each follow-up in one plain line with the fact behind
it. Yes appends the lessons to the project's `work-items/LESSONS.md` and the follow-ups to
`work-items/FOLLOWUPS.md` (create each with its header from `item-folder` if missing; next free IDs; follow-ups start
as `open`; write the choice in `DECISIONS.md`). If the lessons list would pass 30 lines, show the lessons that can
leave (already turned into a project rule, then the oldest) and ask which to drop in the same question. Then ask what next: another item, another
project, or finish.
**A mistake made twice.** When a proposed lesson for the reviewers is already in `LESSONS.md` (it happened
before), offer once in the same question: **Add it to the team's REVIEW.md (Recommended) / Keep it as a lesson**. Yes
starts an "Update project rules and skills <code folder>" item for that point (skill `special-items`), the way files
in the code folder are changed, with one approval.
