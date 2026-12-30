---
name: stage-gate
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: stage 7, the build and test gate (a script, no agent). Load it before the gate runs.
---

# The build and test gate
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command.

### Stage 7: the gate (a script, no agent)
Check the commands first (skill `seal-check`). Then run, with the Bash tool's `timeout` at 600000:
`node "<workspace-guide folder>/gate.js" run "<item folder>" --profile "<profile>" --folders "<affected code folder names>"`.
Lint, scan and the other checks run at the same time as the tests (after the build). Exit 3 (MORE) means: run the same call again. 0 is PASS, 1 is FAIL. It writes `04a-build-gate.md`; show the verdict, the
failures and the NOT CONFIGURED checks in plain words, then the approval. A FAIL goes back to the developer; after the
fix run the gate again in full. It never retries a command.

### The three choices of Build and gates
Before the gate, take the choice of this item: the `Gate:` line of `STATUS.md`, else the profile's `gate_default`
(`plugin`, `me` or `skip`; missing means `plugin`). In Manual mode, when `STATUS.md` has no `Gate:` line yet, ask once:
**The plugin runs it / I build and test myself / Skip it**, with the profile's usual choice first and marked
(Recommended), and write the answer as `Gate: plugin | me | skip`. "gate: me" (or plugin, skip) typed at any time
changes it for this item. When the answer differs from the profile's `gate_default` (or the profile has none), offer once
per project: **Make it the usual choice for this project? Yes / No (Recommended)**; a yes changes `gate_default` through
the approved update in `workspace-guide` ("Changing a profile").
- **plugin:** run the gate as above.
- **me:** say in one line what to run (the profile's build and test commands, or "your usual build and tests"), then
  ask **Passed / Failed (paste the error) / Skip this time**. Passed or Failed: run `node "<workspace-guide
  folder>/gate.js" record "<item folder>" --result passed|failed --note "<the user's words or the pasted error>"`; it
  writes `04a-build-gate.md` with "Run by: the CEO". Then the stage's checks and approval as usual. Failed goes back
  to the developer as a FAIL does; after the fix ask again. Skip this time follows "skip".
- **skip:** follows "Custom skip" in `item-paths` (the risk question, the record).
- **Auto mode:** `plugin` runs it with no question; `me` stops once for the result (a real question), then Auto goes
  on; `skip` skips with no question and records `skipped by CEO (project setting)`.
- **Speed:** when a build or test command of the profile is a .NET command (`dotnet build`, `dotnet test`, `dotnet
  restore`, `dotnet format`) without `-nodeReuse:false`, offer once per project: **Add the "no build server"
  settings (Recommended) / Not now**, showing each command with `-nodeReuse:false -p:UseSharedCompilation=false`
  added. A finished .NET build can otherwise keep the command waiting until its time limit. A yes changes the profile
  through the approved update in `workspace-guide` ("Changing a profile"); write the answer in `DECISIONS.md`.
