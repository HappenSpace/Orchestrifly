---
name: shortcuts
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: what each shortcut of its list does (an item and a stage with the stage-ready.js check, results, deployed, retest, new <type> (with new ui), discuss, security, test, architect, understand, feasibility, incident, followups). Load it when the command's arguments are one of these shortcuts.
---

# The shortcuts of /orchestrifly:work-item
Each shortcut runs existing text: the stage or flow it names, with all its checks, questions and approvals. Nothing is
skipped silently, and a shortcut never jumps over a missing stage. End each one with the list of its files (skill `roles`,
"The files, after every shortcut").

**A readable page, asked at the start.** Only the shortcuts whose stage makes a page ask, once, before the stage
runs (after the stage-ready check): `<item> plan` (the requirement), `<item> design` (the design and plan), `<item>
deploy` (the release notes) and `new ui` (the mock-up): **Make a readable page (artifact) of <the requirement | the
design and plan | the release notes | the mock-up> too? No (Recommended) / Yes**, with the line "it is made in the
background and costs extra tokens and some time". A yes: skill `artifacts` when that stage is done. No other shortcut
asks.

- **The project first.** Every shortcut may start with a project name (`Demo1 CR014 develop`, `Demo1 new bug`, `Demo1 test`): compare the
  first words with the project names in `workspace.json` (capitals do not matter, the longest name wins), take it as the choice and read the
  rest as the shortcut. The item is not in that project: say so and ask; never open the same number of another project.
  - No project, with an item or inbox number: numbers start again in every project, so look in all of them. In one project only: that one
    (name it in the "Working in" line). In several: ask which, with the title of each. In none: say so and show the item list.
  - No project and no number (`new bug`, `security`, `test`, `handover`, ...): ask for the project, the last used one first.
  - A first word that is a project and a shortcut: ask which is meant. `review <PR URL>` and `help` need no project.
- **An item and a stage** (`CR014 develop`, `Demo1 CR014 test`; the seven stages: plan, design, develop, build,
  review, test, deploy): do "0. Start" for the item's project (a number found in several projects: ask which), then
  the Resume steps (a) to (d) of `item-start`, then `node "<workspace-guide folder>/stage-ready.js" "<item folder>" <stage>`.
  - `feasibility`: only the feasibility study (skill `special-items`, "Feasibility study (2a)"), also when the
    Team Lead decided it was not needed; it needs the approved requirement (NOT READY: **Run the requirement first
    (Recommended) / Stop**). A Bug, a Defect and a Query have no feasibility study.
  - READY: run that one stage as the full run would, with `stage-run` and the stage's skill (plan: the requirement,
    and the feasibility study when it is needed, and design: the design and plan, both `stage-plan`; develop:
    `stage-build`; build: `stage-gate` with its three choices; review: `stage-review`; test: `test-lane` ("What the shortcut test does", the `TEST:` line); deploy:
    `stage-release`; a Bug or Defect: `item-lanes`, where plan is the problem statement; a Query: plan is its answer).
    A stage that already ran: **Continue (Recommended) / Redo this stage / Stop**. A stage whose own row says skipped
    (the Express path, or by the CEO): say so and why, and ask **Leave it skipped (Recommended) / Run it now** (a run is
    recorded in `DECISIONS.md`). A part of a split item has no requirement of its own (`item-start`, step 3 of "2. Start
    a new item"): say so and offer its next stage. After its approval ask **Go on with the next stage (Recommended) /
    Pause here**.
  - NOT READY: say in plain words which earlier stage is missing and ask **Run <that stage> now (Recommended) / Skip
    it on purpose / Stop**; a skip follows "Custom skip" in `item-paths` (its warning and its record). After the missing
    stage is approved (or skipped), run `stage-ready.js` again and go on to the stage that was asked for. CHANGED or GONE:
    stop and name the file, as a resume does. Exit 2 (a lane with its own stages): open the item instead.
- **Every stage shortcut takes the same steps:** is what it needs there; is it done already; did something change since (a newer
  requirement, `changes requested`, problems that came back): then only that is updated; run; approve; the files; the next person.
  When a missing stage is not the person's part (skill `handover`, "The parts"), offer **Take in a handover (Recommended)** before the other choices.
- `<item> handover` and `handover`: after "0. Start", follow `handover`, "Send an item" or "Take an item in".
- `<item> results`, `<item> deployed`: open the item (Resume) and follow `special-items`, "Reporting manual results" or
  "Reporting the deploy result". `<PEN item> retest`: open it and follow `hacker-lane` ("Stage 7: re-test").
- `new <type>` (cr, bug, defect, query, adhoc, ui), `discuss`, `security`, `test`: after "0. Start", go to
  "2. Start a new item" (`item-start`) with that type: ask for the request in the user's words (or offer that type's
  inbox requests), save it as an inbox request (`inbox-number.js next`) and start it. `discuss` is a Discussion,
  `new ui` a UI design: a CR whose request says `Path: design` (title "UI - ...", skill `design`), `security` a Security Assessment (`hacker-lane`),
  `test` a Test item (`test-lane`; it has no request).
- `new lane`, and `new <name or prefix>` of a saved lane (`lanes.js list`): after "0. Start", follow `my-lanes`. An unknown `new <word>`: say what exists (the types and the saved lanes) and ask.
- `new requirement`: after "0. Start", follow `roles`, "Write a requirement".
- `architect`: after "0. Start", follow `tech-architect` (a review of the technology decisions).
  `understand <code folder>` and `understand` (the whole project): follow `understand-project`, "The shortcut
  understand".
  `followups`: show the open rows of `FOLLOWUPS.md` and the offer to open one as an inbox item (as under the item list).
- `incident`: after "0. Start", follow `special-items`, "Reporting an incident" (a problem found later, in production).
