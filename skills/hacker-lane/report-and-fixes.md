# Hacker lane, stages 4 to 7: cross-area view, report, fix requests, re-test
Part of the skill `hacker-lane`; read it when stage 4 starts. The same rules apply (read-only, plain words, approvals and
`stage-close.js record` as in every stage).

## Stage 4: across the areas, chains and architecture (agent, phase CHAIN)
1. Run `attack-surface.js registers "<item folder>"` again (after the rounds, so the registers match the last inventory).
2. Give the agent:
   - the findings files, `00b` if there is one, `02-attack-surface.md` and `02b-foundations.md`
   - `01-registers.md`, the map, and `standards.md` (in this skill's folder)
   - the ASVS level from the scope
3. It writes `04-chains-and-architecture.md`:
   - the chains, also **across areas** (a token made in one area and trusted in another; an anonymous route in one area
     that reaches another area's data)
   - **the same weakness in other places**, from "Patterns across the code" in the registers
   - **the structural suggestions** (ARCH#, with root cause, effort, migration path)
   - **the standards gap**
4. Approve it (a popup stage).

## Stage 5: the report (agent, phase REPORT), as a file and as an artifact
1. Run `attack-surface.js ledger "<item folder>" --modules "<chosen modules>" --by-project` and give the agent the numbers:
   areas not assessed, rows not yet checked, and rows per project. It writes `05-assessment-report.md`. Approve it (a popup
   stage).
2. **A page only after a yes** (`Artifact: report yes` in `STATUS.md`, or the user asks for it). Make it as in the skill `artifacts` (its "The look": the user's or company's own style first), with these
   rules on top:
   - plain words for people
   - the summary and the scorecard
   - **every project and how it was covered**
   - every finding as what is wrong, where (area and feature, never a file or line), how serious, and the fix
   - **the structural suggestions**
   - **the standards gap**, as today → the standard → the gap → the suggestion
   - the roadmap, and what was not checked

   No code, paths, commands, secrets, technical proof or attack steps. If the artifact tools are missing, say so in one
   line. Never share it; the user decides.

## Stage 6: fix requests (after the user's yes)
1. Group the findings by root cause (one request for "missing login check on 14 handlers", not 14): title, findings,
   severity, type.
   - Type: a broken control is a **Bug**; a missing control is a **CR**.
   - A structural point (ARCH#: deny by default, one data-access pattern, a new password scheme, uploads outside the web
     root) is a **Discussion** first, because it is a decision.
   - The anonymous-endpoint register goes with the "deny by default" Discussion, for the team's Keep / Close / Remove
     choices. The full list is `01-registers-entry-points.csv`.

   Ask **Create all (Recommended) / Only CRITICAL and HIGH / Let me choose / Not now**.
2. For each request: the number from `inbox-number.js next`, then write `_inbox/<Type>/INB<nnn>-<title>/request.md` with:
   - `# <title>`
   - `Source: <PEN number> <V#, CH#, ARCH#> (<outside IDs>)`
   - the severity
   - what is wrong, in plain words
   - where (files and lines)
   - the standard fix (with its source from `standards.md`)
   - the test that proves it
   - the line "Security fix: turn each V# into a SEC# with a TAC."
   - the line "Sensitive area: the Full path and the security review always run."

   Never overwrite; start nothing.
3. Server, network or hosting items (NOT IN CODE) go to `FOLLOWUPS.md` after the user's yes, with the owner to tell.
4. Offer once: **Add the proposed security rules to the project rules? Yes (starts an "Update project rules and skills"
   item later) / Later / No**. Then set the item `paused` ("waiting for fixes"), list the created requests with their
   paths, and close as in `handoff-format`.

## Stage 7: re-test (later)
When the user opens the item again, ask **Re-test now (Recommended) / Later**. Call the agent, phase RETEST, with the
report, the findings files and the fix items' folders. It writes `07-retest-report.md`. Approve it, then set the item
`done`. Findings still open stay in the report; offer new fix requests for them.
