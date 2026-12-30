---
name: item-lanes
user-invocable: false
description: The stages and rules of the Fix lane (Bug and Defect, with the Express and Full paths and TOO BIG), of the Query lane and of the Ad-Hoc lane. Load it before working on a Bug, a Defect, a Query or an Ad-Hoc item.
---

# Lanes (Fix lane, Query lane, Ad-Hoc lane)
**Run mode:** `Run mode: auto` in `STATUS.md` applies to these lanes too: no "Before each stage" box and no approval question or popup between stages (skill `run-mode`); questions and the stop conditions stay.
This skill is read together with the work-item command: the sections it names (Re-check after a fix, Showing a stage
file in the popup, Stage 5, Loops and caps, Stage 10) are in that command.

Give the team-lead and the developer the `fix_limits` line of the profile (if missing, the defaults in their texts:
a fix is Express only with at most 3 existing files and about 50 changed lines). The shorter lanes use the same agents, checks, approvals and rules as the CR lane;
only the stages below change.

**Fix lane (Bug and Defect), no BA:**
| # | Agent | Phase | Output |
|---|---|---|---|
| 1 | team-lead | PROBLEM | `01-requirement.md` (problem statement, size proposal, and on the Express path the Fix note) |
| 2 | team-lead | SPEC | Full path only: `02-design-and-plan.md`, with the problem statement as the requirement |
| 5 | (you) prepare the workspace | after the approval | as in the CR lane (Express: after stage 1) |
| 6 | senior-developer | IMPLEMENT (Full) or EXPRESS | code, `03a-progress-log.md`, `04-dev-handoff.md` |
| 7 | (you) the gate script | - | `04a-build-gate.md` |
| 8 | code-reviewer | REVIEW (Full) or EXPRESS | `04b-code-review.md` (Express: with the "Security check" section) |
| 8b | security-reviewer | REVIEW | Full path only: `04d-security-review.md` |
| 9 | qa-engineer | Full: DESIGN, then EXECUTE, or owed (skill `test-lane`); Express: EXPRESS | `06-test-report.md` |
| 10 | release-devops | PREPARE, then ACT | notes and record; on the Express path short notes |
- **Express or Full path.** The problem statement carries the team-lead's size proposal. Check its facts against the
  limits; a sensitive area (login, secrets, data access, encryption), a new package, a database or API contract
  change or a `do_not_touch` file means Full only (tell the user why, in plain words). When Express is allowed, say
  above the popup: "Approving this also approves the Express path: the full design and plan is
  skipped and one review covers the code and security; the gate and the proving test still run. To use the Full path, answer 'full
  path'." The popup answer is the approval and the choice. Set the skipped rows to `skipped (express path)` and `Path:`
  in `STATUS.md`. Every R# of the problem statement still has to appear in the handoff and the test report (stage-close
  checks `requirement`, `handoff`, `test-report`; there is no plan or test-plan check).
- **TOO BIG.** If the developer (phase EXPRESS) returns "TOO BIG", nothing was edited. Say why in plain words and ask:
  **Switch to the Full path (Recommended) / Stop**.
- **WIDER REVIEW NEEDED** from a reviewer on the Express path means the fix reaches further than the lines: ask
  **Switch to the Full path (Recommended) / Stop**. Because the code already exists, the Full path then runs the
  team-lead (SPEC) and the full review stages (the code review, then the security review).
- **Loops** (gate, review, QA rounds) and the re-check rules are the same as in the CR lane.

**Query lane (a question, no code):** the team-lead (phase ANSWER) writes `01-answer.md` and nothing else; no
workspace, branch, developer, QA or release. Check that every question of the request has a row (read both files); if
not, call the agent again once. The answer is a popup stage (see "Showing a stage file in the popup"). On approval
set the item `done`. If the answer suggests a next item, show it in plain words and ask **Create it as an inbox item
(Recommended) / No thanks**; yes writes `_inbox/<Type>/<title>/request.md` and starts nothing.

**Ad-Hoc lane (a one-off request: a small code change, or an operation done in the database or a screen):** the user is never
asked whether it changes code; the team finds out. The team-lead (phase FINDING) investigates read-only and writes
`01-finding.md` with ONE line `Verdict: OPERATION`, `Verdict: CODE CHANGE` or `Verdict: UNCLEAR`. It is a popup stage; the user
approves the verdict or asks for changes. **OPERATION:** the finding holds the exact steps, what to check before and after,
a backup or rollback for every change to data, and who does it; nothing is run by the team; on approval set the item `done`
(the user performs the steps; the result can be noted later like a deploy result). **CODE CHANGE:** set `Lane: CR` in
`STATUS.md`, write "Ad-Hoc finding: code change" in `DECISIONS.md`, and continue as the CR lane from the business-analyst,
which writes `01-requirement.md` from the finding without asking again what the finding already established (then the path
is proposed as usual). **UNCLEAR:** ask the user the questions listed in the finding, then call the team-lead again once. No
workspace, branch or developer exists until the lane has changed to CR.

**Parked.** Batches of fixes and Hotfix mode are parked (not available yet): take each Bug or Defect as its own item; an urgent one runs as a normal Express fix.

**Small change in the middle of an item (CR lane).** When the user decides a change after the plan was approved (for example "also list the project in the solution file"): (1) write the decision into `DECISIONS.md` with the Edit tool, never with a shell command, and do not ask a confirmation question when the user already said what they want; (2) call the senior-developer with phase SMALL and the `light_cr_limits`: no plan addendum; it writes a short `04c-dev-handoff-fix-<n>.md`; (3) then "Re-check after a fix" (quick when small). If it returns "TOO BIG", or the change needs a `do_not_touch` file, a new package or a new or changed profile command, say so in plain words and use a plan addendum (`03b`) from the team-lead with the user's approval. A profile value changes only through the approved-update step of `workspace-guide`.

**Re-check after a fix.** After ANY fix by the senior-developer, choose the re-check size. A fix is **small** only if
ALL of these are true (the developer states them in its "Fix size" section and you check them against the change
report): it changes only files that are already part of the item (no new file, no new package); it does not change
what the user sees, the API contract or the database; it is not in a sensitive area (login, secrets, data access,
encryption); the existing tests pass; and it is small (about 20 changed lines or fewer). Tell the user the size
and the reasons in plain words and ask: **Quick re-check (Recommended) / Full re-check**. If the fix is not small,
do not offer the quick choice.
- **Full re-check:** the gate again, then the code review of the changed parts, then the security review of the
  changed parts, then QA, as before.
- **Quick re-check:** the gate again in full (always); the code-reviewer with phase DIFF (only the changed lines
  and the finding they answer); the security-reviewer with phase DIFF (the same lines; security is never skipped
  after a fix); the qa-engineer with phase RECHECK (only the test cases linked to the changed
  requirements). Show both results in plain words and ask the usual approval question once. A quick re-check is
  not a code review, security review or QA round; count it separately.
- A quick re-check that finds a problem, or a third quick re-check on the same problem, becomes a full re-check.
Without git, regenerate the change report before each of these steps.
