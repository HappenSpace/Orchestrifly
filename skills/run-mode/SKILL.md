---
name: run-mode
user-invocable: false
description: Auto or Manual run of an item's stages, chosen per item and changeable at any time. In Auto the chosen stages run to the end with no approval or run-it question between them; questions and problems still stop it. Load it when the stage choice is made and on every resume of an item.
---

# Run mode (Auto or Manual), per item

**Ask once per item**, right after the stage choice (skill `item-paths`, "The start choice"), unless `STATUS.md` already holds `Run mode:`. Ask one question:
1. **How should the chosen stages run?** **Auto (Recommended): the stages run one after another to the end, with no approval between them; I stop only to ask you a question or when something is wrong / Manual: I ask before each stage and after each stage.**
Write `Run mode: auto | manual` in `STATUS.md`. The choice is for this item only; the next item asks again. There is no artifact question here: a readable page is made only when the user asks for one, or after a yes at the start of a shortcut (skill `artifacts`).

**Changing it at any time.** The user may type "auto" or "manual" (or "switch to manual") in the chat at any time. Read the chat message before each stage, write the new value in `STATUS.md`, say it in one line, and apply it from the next stage (a running agent finishes its stage first). Switching to Manual means the next approval is asked as usual, with the stage that just finished shown first.

Manual changes nothing in the work-item command. **Auto changes only the approvals and the "Before each stage" question:**
- No "Run it now?" box, no approval question, no popup and no EnterPlanMode for a stage. Show the stage's summary and link (step 4) as chat text, then go on to the next chosen stage in the same turn. At every approval point write the record exactly as in step 6 (with `--approve`), with the decision row "auto-approved (Auto mode)", so the hashes, `STATUS.md` and the resume checks stay the same.
- Questions stay: the agents' QUESTIONS, NEEDS CONFIRMATION lines, the request check and the tech-architect questions are asked as always. The user who leaves the chat finds them waiting.
- Where a box offered a recommended choice (the open MINOR, NIT and SIMP items: Approve and apply all of them), Auto takes the recommended choice and records it.
- **Auto stops and asks (it never approves these itself):** a stage verdict of CHANGES REQUIRED, FAIL or BLOCKED after the loop cap, a feasibility verdict that is not GO, a security finding of MEDIUM or higher, a gate that stays NOT CONFIGURED, a step that cannot be undone, a file of `do_not_touch`, a changed or missing file on the integrity check, "TOO BIG", any outward action (commit, push, pull request: only when the user asked), and the 3rd change round on a stage. After the answer, Auto continues.
- The fresh-chat tips at the break points are not printed in Auto; the final message says the run is complete.
- Claude Code asks its own permission questions (edits, commands). The plugin cannot switch them off: a user who walks away should start the chat in a permission mode that does not ask (Claude Code's auto mode or an allow list). Say this in one line when Auto is chosen.

## Stage notes (extra details from the user)
The question box has fixed choices only; a long text belongs in the chat input. So a choice "Yes, I'll type my details" never asks for the text inside the box: it says one line, "Type your details for <stage name> in the chat and send them.", and ends the turn. The user's next message is the note.
- **Manual mode:** the "Before each stage" box (skill `item-paths`) carries the choice. After the note arrives, start the stage without asking again.
- **Auto mode:** ask once, right after the run-mode box, before the first stage: "Do you want to add details for any of the stages before they run?" **No, run them (Recommended) / Yes, I'll type them** (example: "Design: use the existing export service. Tests: include files over 10 MB."). Then the run goes on with no further note question.
- **At any time,** in both modes, the user may type `note: <stage>: <text>` (or just describe it); "note: <text>" with no stage means the next stage.
Keep each note as the user wrote it. Write it in `DECISIONS.md` (stage, date, the text) and hand it to that stage's agent with the user's answers, under the heading "CEO notes for this stage", as an instruction that wins over a default but not over a project rule (if they clash, the agent asks). A note for a stage that is already done is offered as a change request for it: **Redo <stage> with this note / Keep it for the next stage / Drop it**. A note for a stage that was not chosen is kept and named once in the summary.

## Parallel work (Auto and Manual)
Only these run together; everything else stays one after another:
- the code review and the security review (stage 8 and 8b), in one response, as the work-item command says;
- the lint, scan and other checks of the gate with the tests (the script does it, after the build);
- the artifact of a finished stage (skill `artifacts`) with the next stage;
- the analyst topics of "Understand this project" (up to four).
Never run two agents that write to the same files, and never start a stage before the one it depends on has finished.
