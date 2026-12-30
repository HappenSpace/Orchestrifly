---
name: roles
user-invocable: false
description: >-
  Who the person is and what that changes: the role (required), their part of the work, a project whose code is not on this computer, the first screen, "Write a requirement" (only the Plan stage), connecting Azure DevOps or Jira when it is first needed, and the list of files after a shortcut. Load it in /orchestrifly:init after the notice, and in /orchestrifly:work-item with the item list, a new item and a shortcut.
---

# Roles and the first screen
The stages, the agents, the checks and the approvals are the same for everybody. This skill only decides what is asked and what is shown first. Nothing is locked: whoever types another shortcut or stage gets it.

## The personal settings
They belong to the person at this computer, not to the workspace: `node "<workspace-guide folder>/me.js" get "<workspace.json>" --project "<name>"` prints `role`, `group`, `name`, `notice`, `part` and `code` (`null` or `missing` = not asked yet). Save with `me.js set` (its options are at the top of the script). Run `get` once per run. Ask only for what is missing, each thing once; an older setup without a role is asked at the first item list. "Change my role" (or part) typed at any time: ask again and save.

## The role (required)
Ask in one box: **What do you mostly do?** **Requirements and planning (PM, BA, Product Owner) / Design (UI, UX) / Development, testing or security / Support or operations**; Other: "type your own role". This question and the next two ask for facts: mark no answer (Recommended).
- A choice is saved with its group: `planning`, `design`, `development` or `support`; `--role` is the person's own word, or the name of the choice.
- A role typed under Other: suggest the closest group in one question: "<role> looks closest to <group>. **Use that (Recommended) / Show me everything**". Everything is the group `all`. Keep the typed role.
- No answer: say in one line that the role decides what is shown first and is written on the documents later, and ask again. Do not go on without it, and do not guess it.
- The person's own name is optional: say once that they may type "my name is ..." if it should be kept. Do not ask for it.

## Which part is yours? (only the group `development`, once per project)
**Everything, I work alone / Development / Team Lead / Testing**; Other (for example security or release) is saved as `other`. Say: "In a team you run only your part and hand the item over. You can change it at any time." For every other group save nothing. What a part runs: skill `handover`, "The parts".

## Is the code on this computer? (once per project)
Do not ask when a code folder was found or named; save `here`. Otherwise ask: **Is the code of this project on this computer?** **Yes, I will show you the folder / No, or I do not know / There is no code yet, it is a new project**. The first and the third are `here` and go on as usual; the second is `not-here`. For the groups `planning`, `design` and `support` list "No, or I do not know" first.

**With `not-here`:**
- Ask nothing about git, build, test or lint commands, rules and skills, do-not-touch paths, test environments or technology. Record no code folders and write `NOT CONFIGURED` for the values. A missing code folder or command is then expected: do not list it as a problem.
- It is **not** a project from scratch: do not load `tech-architect`, do not offer "Understand this project", and do not start a feasibility study because of the missing code folders.
- Give every agent the line: "The code of this project exists but is not on this computer. Do not describe a new project. List under Unverified what has to be checked in the code."
- An answer that needs the code (most Queries, the design and plan, development, build, code review): say in one line that it needs the code and offer **Save the request for someone who has the code (Recommended) / Add the code folder now / Stop**. Never guess the answer.
- "Add the code folder" is `/orchestrifly:init`, "Add a code folder to a project"; then save `here`.

## The first screen
Unfinished items come first, as always. Then the offers for new work, in this order; everything else of `item-start` stays reachable under **Show everything**:
| Group, part | Offered first |
|---|---|
| `planning` | Write a requirement / Report a bug or a defect / Talk an idea through |
| `design` | Design a screen (`new ui`) / Talk an idea through |
| `support` | Report a problem (`incident`) / Ask a question (Query) / A one-off request (Ad-Hoc) |
| `development`, part `testing` | The tests of an item (`<item> test`) / Write the owed tests (`test`) |
| `development`, part `lead` | Review an item or a pull request / Start a new item |
| `development`, any other part, and `all` | as in `item-start`, unchanged |
Leave out an offer that has nothing to show (no owed tests, no code here). Show no list of the other types unless the user asks.

## Write a requirement (only the Plan stage)
For `new requirement`, the first screen of `planning`, and any new CR of a person in the group `planning` (they may type "run all stages" instead). It is a normal CR with the same number, files, agent, checks and approval; only the other stages wait.
1. Ask for the request in the user's words and start it as in `item-start`, "2. Start a new item", with the request check and the similar items. No start choice, no run-mode question, no "Before each stage" question, and no safety message about the code (it is shown when the item goes on). Write `Start: requirement only` in `STATUS.md`, no `Path:` line, and leave the other stage rows `not started`.
2. Ask the page question of the skill `shortcuts` ("A readable page, asked at the start") for the requirement.
3. Run the requirement with `stage-run` and `stage-plan`, with all its questions, checks and the approval.
4. After the approval show the list of files, set the item `paused` ("Paused after: Requirement") and ask **Hand it over (skill `handover`) / Done for now / Go on with the design**. Recommend the handover, or "Done for now" when the part is `everything`. Go on, now or on a later resume by anybody: ask the start choice (`item-paths`) with the stages that are left, replace the `Start:` line, and continue as every CR. The requirement is not written again.
A Bug or a Defect reported by the groups `planning` or `support`: save the request in the inbox and ask **Leave it in the inbox for the developer (Recommended) / Start it now**.

## Azure DevOps or Jira, when it is first needed
Setup does not ask about them. When the user wants a work item from there (says so, or pastes a link or a key) and the profile's `item_source` is `local-file`: ask **Connect Azure DevOps / Connect Jira Cloud / Not now**, load `ado-source` or `jira-source`, follow its Setup, then go on with the pick. In the list of a project with `local-file` add one line of text, not a question: "Your work items are in Azure DevOps or Jira? Type: connect".

## The files, after every shortcut
End every shortcut that wrote or changed a file with this list, in plain words, each a clickable markdown link with the full path; only files that exist, the newest first, at most 8:
```
Files:
• Requirement: 01-requirement.md
• Your request: source/request.md
• Item folder: CR014-<title>
```
After a handover the first line is its `HANDOVER.md`. A stage that already ended with such a list (the PR review, the end of an item) does not repeat it.
