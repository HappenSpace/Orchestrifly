---
name: stage-run
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: how to run one stage in every lane (the agent call, questions, checks, approval, popup, record), Auto or Manual, the fresh-chat advice, the change report and the loops and caps. Load it before the first stage of an item.
---

# How a stage runs
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command. Load the skill `handoff-format` with it.

### Run mode: Auto or Manual
Asked once per item after the stage choice; load the skill `run-mode` for the rules. The user can say "auto" or "manual" at any time to switch: it applies from the next stage. With `Run mode: auto` in `STATUS.md` there is no "Before each stage" box, no approval question, popup or EnterPlanMode between stages; questions and the stop conditions stay.

### How to run one stage
0. CR lane: ask "Before each stage" (skill `item-paths`) and follow the answer (not in Auto mode). A skipped stage does not run.
1. Set the stage to "in progress" in `STATUS.md`. Run the integrity check (`node "<workspace-guide folder>/stage-close.js" verify "<item folder>"`; stop and say which file if one is CHANGED or MISSING)
   only when an item is resumed, before development (stage 6) and before the release.
2. Call the agent with the Agent tool (plugin agents are listed as `orchestrifly:<name>`; use the exact name shown
   in the agents list). Give it: the item folder path, the path of `brief.md` (skill `item-memory`), the profile path, the code folders with their mode, the
   phase, the files to read, the attachment paths, the file to write, the user's answers and stage notes so far, any change
   requests, the change report paths (without git), the line `User shell: <name and version>`, the line
   `Language: <language>` (see `workspace-guide`), the **Required
   reading list** (for each affected code folder: the files in the profile's `rules_files` and every `SKILL.md` in
   its `skills_folders`, as absolute paths, or "none"; for the business-analyst, team-lead, developer,
   code-reviewer, security-reviewer and qa-engineer also the project's `work-items/LESSONS.md` and `TECH_DECISIONS.md`
   when they exist), the size guide for this stage in KB (`node
   "<workspace-guide folder>/ledger.js" size "<item folder>" --guide <stage>`; stage names: requirement, spec,
   test-plan, plan, handoff, gate, review, test-report, release-notes, release-record), and only facts you verified. End the call with: "Stop as soon as your file is written; do not read for or prepare a later stage."
   Give the code-reviewer and the security-reviewer also the line `Mask script: <pr-review skill's folder>/mask-secrets.js` (full path).
   For both, also add each affected code folder's `REVIEW.md` (the team's review checklist, at the top of the code folder) to the Required reading list when it exists.
3. If it returns QUESTIONS, ask them all in ONE AskUserQuestion call (up to four per box, the agent's answers,
   the recommended first) and call it again once with the answers.
4. When the stage is done, show the agent's 5-line summary, anything marked UNVERIFIED or NOT CONFIGURED, in
   plain words, and a clickable link to the stage file (a markdown link with the full path), at every stage.
   For the requirement, the design and plan, the mock-up and the release notes: if `Artifacts:` is auto or manual in `STATUS.md`, load the skill `artifacts` (in the background).
   Also when `STATUS.md` has `Artifact: <this stage> yes` (a shortcut's yes) or the user asked for a page of this stage: load the skill `artifacts` (in the background).
4b. Run all checks of the stage in one call: `node "<workspace-guide folder>/stage-close.js" check "<item folder>"
   <stage>` (add `--file <stage file>` for a round file). Stage names: `requirement` after the BA, `spec` after the Team Lead, `test-plan` after QA DESIGN,
   `handoff` after the developer, `gate`, `review`,
   `security` after the security-reviewer, `test-report` after QA EXECUTE or RECORD, `release-notes`. The ledger line also proves that every SEC#, PERF#, A11Y# and PRIV# of the spec appears in the later stage files. The result:
   - **ledger** (every requirement appears in the file; only for the stages that have a ledger check): on gaps call
     the agent again once and name them. If it fails again, tell the user in plain words and offer: accept this gap
     (written into `DECISIONS.md` and `STATUS.md`) / stop. For a part item the check reads the requirement from the
     parent, through `parent.json`.
   - **size**: information only. If the file is far over its guide, say so in one line; never ask about it and never call the agent again for it.
   If the stage file lists NEEDS CONFIRMATION lines, ask about them before the approval question (up to four per question box: Confirm (Recommended) / Change it). The defaults it lists need no question: the approval covers them, and "change D3" changes one. A stage cannot be approved while a NEEDS CONFIRMATION line is open.
5. **Approval.** First say what is being approved (`handoff-format`, "Before every approval"). In Auto mode skip this step and go to step 6. Read `stage_view` from the profile (missing means `all`). The popup stages are: for
   `decisions`, the request check, the requirement (in the Fix lane the problem statement), the feasibility study, the design and plan, the QA test plan, the Query answer and the release notes (07); for `all`, every stage; for `link`, none.
   - **Popup stages (one click):** show the stage file as described in "Showing a stage file in the popup". The
     popup answer **is** the approval: a Yes choice means Approve and continue; "No, keep planning", or a comment
     on the text, means Request changes; the typed word "pause", "skip" or "stop" means Approve and pause here,
     Approve and skip the next stage, or Stop this item. Do not ask the approval question after it.
   - **Other stages:** ask the approval question of `handoff-format` ("The approval question"). Write the summary, the link and the four lines as chat text BEFORE the question; the question box holds only its one sentence and the choices (no paths, findings or lists).
   - **Code review stage with open items:** if the verdict is APPROVED but the review lists MINOR or NIT findings or
     SIMP simplification items, do not ask twice. Show them in plain words (one line each: what, effort, risk) and ask
     the one question: **Approve and apply all of them (Recommended) / Approve and apply none / Approve and let me
     choose which / Request changes** (typing "pause" or "stop" works as in the popup stages). Write the choice, and for
     "choose" each item's yes or no, in the Q&A section and `DECISIONS.md`. What the user accepted is applied by the
     senior-developer as one fix (changes only the listed items); then run the gate in full, and the re-check of the
     changed lines as in "Re-check after a fix", but do not ask the re-check size question again: use the quick re-check
     when the fix qualifies as small, otherwise the full one. If the user applied none, the open items stay in the
     review file and are named in the release notes.
   - After 3 change rounds on one stage, ask whether to continue (both modes).
6. **Record it.** Write records with the Edit tool (Read the file first; to append, use its last line as `old_string`), never with a shell heredoc (`cat >>`): Claude Code's auto-mode checker can block a shell write of the user's approval. If a write is blocked anyway, ask once: **Record it now (Recommended) / Not yet**, then record. Add a row to `DECISIONS.md` for every question of the stage (options and the user's answer, free text included; at a popup stage
   the popup answer is the question and answer: the choice and any typed words or comments) and one for the decision, with date and time. Then run
   `node "<workspace-guide folder>/stage-close.js" record "<item folder>" <stage> --rows <rows you added>` (stages as in 4b, and `request`; on an approval add `--approve`): it copies the rows into the stage file's `## CEO Q&A and decision (written by the orchestrator)` section and, with `--approve`, writes the state, date and hash into `STATUS.md`. On **pause**: set the item state `paused` and
   "Paused after <stage>", update `INDEX.md`, give the new-chat advice and the line to paste (see "Fresh chat at
   natural breaks"), and stop; go back to "Choose the project" only if the user wants to continue in this chat.
   On **Stop**: set the stage and
   the item to `stopped`, write "Stopped by CEO at <stage>, <date>, <reason>" in STATUS.md, the stage file and
   DECISIONS.md, update INDEX.md, and go back to "Choose the project".

### Fresh chat at natural breaks (experiment)
This is an **experiment**. If it does not lower the cost, set `fresh_chat: off` in the profile.
Read `fresh_chat` from the profile (`breaks` is the default; `off` means never give this advice).

**Break points,** each right after the approval is recorded and STATUS.md and INDEX.md are written: (1) the plan is approved (before development); (2) the build/test gate is approved for the first time (before the code
review); (3) QA execution is approved (before the release). At each one print one line and ask nothing: "Tip: this chat gets more expensive
with every step. Everything is saved in files: type 'pause' and a new chat continues exactly here for less."

If the user pauses: set the item to `paused` ("Paused after <stage>"), update INDEX.md, print the exact line to
paste, `/orchestrifly:work-item <Project> <number>`, and stop. Do **not** go back to the project question. Every time
the user pauses at any stage (the choice, or the typed word "pause"), give the same advice and the same line.

### Showing a stage file in the popup (the decision stages)
Only for the stages in step 5. The file is shown in **full**, never as a summary.
1. Call EnterPlanMode. Then write the plan file (the plan-mode message names it) with the **Write tool**: the header,
   the READ THIS FIRST box below (file paths in backticks), the four lines, `---` and
   then ONE line `{{STAGE FILE: <full path of the stage file>}}`, and run `node "<workspace-guide folder>/popup-plan.js" assemble "<plan file>"`: it copies the
   complete stage file in (the model does not write it out again). If the script fails, write the complete text with the Write tool. Never detour through a scratchpad file.
2. The box (the first lines of the plan file):
   > **READ THIS FIRST. Your choice in the box decides how this whole session works.**
   > - The second choice, "Yes, and manually approve edits", keeps asking you before every edit, and it means
   >   "approve". We recommend it.
   > - The first choice, "Yes, and use auto mode", lets Claude's checker approve actions instead of you, and it
   >   also means "approve". Choose it only if you understand this and want it.
   > - To ask for changes, choose "No, keep planning", or select text in this document and comment on it.
   > - To pause or stop, type "pause" or "stop" in the box.
   Write the full box only in the first popup of a chat. In later popups of the same chat write this one line in its place:
   > Same choices as before: "Yes, and manually approve edits" approves (recommended); "No, keep planning" or a comment asks for changes; type "pause" or "stop".
3. Call ExitPlanMode and read the answer. For "No" or comments you are still in plan mode: update the plan file
   with the Write tool if the text must change, run the agent again if the stage must change, and call
   ExitPlanMode again.
4. If plan mode is not available or fails, **say so in plain words**, show the **full** stage file as a clickable
   link, and ask the approval question instead. Never show less than the full file.

### Stages 7 to 9 and the change report
Without git, before the code-reviewer, the security-reviewer, QA and the release, run `snapshot.js changes` for each folder and give the
agents the report paths.

### Loops and caps
Count each loop in STATUS.md: developer failed attempts, gate rounds, code review rounds, security review rounds, QA fix-and-retest
rounds (caps from the profile, default 3). At a cap, stop and ask the user: raise the cap by a number you name,
take over, or stop. Quick re-checks of small fixes are counted separately and have no cap of their own.
