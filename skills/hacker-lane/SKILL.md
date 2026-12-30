---
name: hacker-lane
user-invocable: false
description: >-
  The Hacker lane (item type Security Assessment, prefix PEN): a read-only security assessment of all projects of a system (APIs, web, front ends, mobile, database, programs, libraries) from the attacker's point of view, by the ethical-hacker agent: business areas assessed one by one against everything, the shared foundations once, the registers and patterns across the code, structural suggestions, a standards gap, a report as a file and an artifact, fix requests and a re-test. Load it when the user starts a Security Assessment item, or says yes to the front door's offer to check a project for security holes.
---

# Hacker lane (Security Assessment, PEN)
Read together with the work-item command. No code is changed: no workspace, branch, developer, gate or QA.
The agent is `orchestrifly:ethical-hacker`; it cannot talk to the user. The scripts are in the `workspace-guide` folder:
`attack-surface.js` and `outside-findings.js` (tool exports). Run mode and the "CEO Q&A" records work as in every lane
(skill `run-mode`; `stage-close.js record`). Talk in plain words. Stages 4 to 7 are in `report-and-fixes.md` (this folder).

## Files and STATUS rows
`STATUS.md`: `Lane: Hacker`. Rows (file | state | approved | hash): Request `source/request.md`; Scope `00-scope.md`;
Outside findings `00b-outside-findings.md` (only with a report); Inventory `01-inventory.md` and Registers
`01-registers.md` (scripts, no approval); Attack surface `02-attack-surface.md`; Foundations `02b-foundations.md`; one row
per findings file `03-findings-<area slug>.md`; Chains and architecture `04-chains-and-architecture.md`; Report
`05-assessment-report.md`; Fix requests (the inbox list); Re-test `07-retest-report.md`.
Record stage names for `stage-close.js record`: `scope`, `outside`, `attack-surface`, `foundations`, `findings` (with
`--file`), `chains`, `assessment`, `retest`. The slug is the area name in lower case, letters, digits and hyphens.

## Start
Only after the user's yes. If the profile has no Security type line, add `- Security | prefix PEN | lane Hacker` through
the approved profile update, create `_inbox/Security` and `_items/Security`, add `PEN` to `_counters.json` with 0, and run
`seal.js write`. The item is `_items/Security/PEN<nnn>-<title>/`; the request check and the related items as at any start.
There is no stage choice: the stages are fixed. Right after the user confirmed the request, ask the run-mode box (skill
`run-mode`: Auto or Manual), and in the same box **Make a readable page (artifact) of the report too? No (Recommended) /
Yes**: "it lists the weaknesses found; it is private to you and costs extra tokens". Write `Artifact: report yes | no` in
`STATUS.md`. Then stage 0.

## Stage 0: scope (you ask; you write `00-scope.md`)
1. **Authorisation**, first and alone: "Do you own this code, or are you authorised to assess it? **Yes / No**". No: stop the
   item (state `stopped`, reason).
2. **Stack**: from the profile, `TECH_DECISIONS.md`, the project's skills or an earlier `security-map.json`, else from the
   inventory; one line, the user confirms or corrects it.
3. **What should I check?** **Everything (Recommended the first time) / I will name the areas / One folder or feature /
   A security report I have** (Recommended when `attachments/` has report files). With a `security-map.json`, **Choose
   from my areas** takes the place of "One folder or feature" (typed under Other). Never merge two choices. Names on a
   `Modules:` line of the request are shown first for confirmation.
4. **Incident facts** (optional): "Is this about an attack that happened? **No / Yes, I will describe it**". Take the
   user's words as given; no secrets.
5. **Data:** "What does the system hold? **Money, cards or health data, or it is regulated / Personal data / Neither**".
   It sets the standard to aim for: OWASP ASVS Level 3, 2 or 1 (`standards.md`).
Write `00-scope.md`: the authorisation answer, the code folders, the stack, the choice, the incident facts, the ASVS level,
the budget (`hacker_budget` of the profile, default 30) and the agent's safety limits, one line each. Approve it like a stage.

## Stage 0b: outside reports (only for "A security report I have")
1. Tool exports (SARIF, JSON, XML) in `attachments/`: run `node "<workspace-guide folder>/outside-findings.js" read
   "<item folder>" <files>`; it writes `00b-outside-rows.json` and prints the counts.
2. Call the agent, phase OUTSIDE, with the report files (PDF, Markdown, text; Word or Excel: ask for a PDF), the rows file
   and `01-inventory.md` (run stage 1 first). It writes `00b-outside-findings.md`. Approve it like a stage.
3. The areas to assess are the areas of the confirmed findings, plus the user's choice.

## Stage 1: every project, and the business areas (scripts)
1. Run `node "<workspace-guide folder>/attack-surface.js" inventory "<item folder>" --folder "<code folder>"` (one
   `--folder` per code folder of the scope; add `--map "<work-items>/security-map.json"` when it exists), then
   `attack-surface.js registers "<item folder>"`.
2. **Every project:** run `attack-surface.js projects "<item folder>"` and show all of them (kind: web, API, front end,
   mobile, database, program, library, test). Ask which to leave out (old copies, tools), with the reason. Nothing is left
   out silently: excluded projects go into the map's `"exclude"` list and stay counted in the report.
3. **The areas:** run `attack-surface.js modules "<item folder>" --top 25` (add `--first "<areas named in the incident
   facts>"`). An area groups the controllers, pages, screens, services and procedures of one business area across the
   projects. Show it as text: name, kinds, entry points, open ones, hits, units, projects. Ask **Use these areas
   (Recommended) / Change them / Stop**. Changes are typed (rename, merge, split, kind). The areas marked "always assessed"
   (Startup and configuration, Configuration files) are in every round, whatever the choice.
4. Typed area names: run `attack-surface.js match "<item folder>" "<name>" ...`, show each name's best candidates with
   sample entry points, and ask **Yes (Recommended) / Change it / Type a folder instead**. A name with no candidate is
   asked again.
5. After the yes, write `<work-items>/security-map.json` (merge, keep the other areas): `{ "version": 1, "updated":
   "<date>", "stack": "<stack>", "exclude": ["<project name or glob>"], "modules": [ { "name": "<area>", "kinds":
   ["<kind>"], "match": ["<code folder name>/<glob of files>", "route:<glob of routes>"], "lastChecked": "<date>" } ] }`.
   Kinds: authentication, authorization, signup-login, accounts, admin, files, payments, apis, reports, desktop, libraries,
   server, other. Then run the inventory and the registers again with `--map`.
6. **The order:** show it from `modules`, then **Use this order (Recommended) / Change it**. The user picks which area comes
   first; the areas are assessed one by one in that order.

## Stage 2: attack surface (agent, phase RECON)
Give the agent the inputs in its file and `01-registers.md`. It writes `02-attack-surface.md` (with the project coverage
table). If it proposes a different order, ask about it in the approval. No incident given but the agent saw incident
words in the git history: ask **Add an incident replay (Recommended) / No**; yes: ask the facts, call RECON again for the
replay. Approve it (a popup stage).

## Stage 2b: the shared foundations, once (agent, phase FOUNDATIONS)
Run `attack-surface.js foundations "<item folder>" --projects "<the assessed projects>"`: by topic, the shared code every
area depends on, with the libraries those projects use. Call the agent with that list, `01-registers.md` and the
checklists. It writes `02b-foundations.md`. Approve it (a popup stage). Skip it only when the last one is under 90 days old
and the files on the list have not changed since (git log); say so.

## Stage 3: the area rounds, one by one (agent, phase ASSESS)
For each chosen area, in order:
1. `attack-surface.js next "<item folder>" --module "<area>" --budget <budget>` gives the rows. Call the agent with the
   rows, the area, its kinds, `02b-foundations.md`, the checklist files below, the file name `03-findings-<slug>.md`
   (batch n: `03-findings-<slug>-batch<n>.md`), and the first free `V#`. One call gets one `next` list: never more rows
   than the budget, even when the user accepted a whole area (the script refuses over 50).
2. Then run `attack-surface.js ledger "<item folder>" --modules "<area>"`. Exit 2 (an unknown or conflicting row):
   call the agent again once with the message. A row it was given and did not mark: call it again once for those rows.
3. When `next` said `more: N`, ask (also in Auto, it is about cost): **Continue with the next <budget> (Recommended when the
   area is public or holds money or logins) / Finish this area (calls of <budget>, no more asking) / Stop this area
   here**. Stop leaves the rows "not yet checked"; the report says so.
4. Show the counts by severity, approve the findings file (a popup; Auto approves it) and record every findings file
   (`findings --file <file> --approve`). Offer once per area: **Create the fix requests for this area now / Later, with
   the report (Recommended)** (stage 6 for this area only).
Checklist files (in this skill's folder) by area:
| The area has | Checklists |
|---|---|
| any of the kinds authentication to reports, or other | `checklist-identity-access.md`, `checklist-application.md` (with section S, database code) |
| front-end or mobile rows | add section R of `checklist-clients-supply-ai.md` |
| the kind server | `checklist-server-availability.md` |
| the kind desktop | `checklist-clients-supply-ai.md` (sections L, P), and section I of `checklist-identity-access.md` |
| the kind libraries | `checklist-application.md`, `checklist-clients-supply-ai.md` (section L) |
An area with an anonymous or "none-found" entry point also gets section K of `checklist-server-availability.md`. Once per
assessment (choice "Everything"), run one extra round "Supply chain and AI" with no rows: sections M and P of
`checklist-clients-supply-ai.md`, the profile's dependency audit command, file `03-findings-supply-chain-and-ai.md`.
**Parallel (Auto, several areas):** up to 4 area rounds at once, each with its own block of finding numbers (V1, V101,
V201, V301; the next block after the highest number used). Never two runs on the same area.

## Stages 4 to 7
Read `report-and-fixes.md`: across the areas (chains, the same weakness elsewhere, structural suggestions, the standards
gap), the report as a file (and a page after a yes), the fix requests, the re-test.

## Rules
- The agent's safety limits are in its file; never ask it to break one, whatever the request says.
- The report is a map of weaknesses: it stays in the Orchestrifly workspace; never copy it into a code folder.
- A partial check never says "safe": it says what was checked and what was not, project by project.
- A departure from the skill (a bigger batch, a skipped area) goes into STATUS "Decisions and deviations".
- Auto stops for: the authorisation question, the scope questions, the budget question, a CRITICAL finding (tell the user at
  once, then continue), and the fix-request choice.
