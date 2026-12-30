---
name: workspace-guide
user-invocable: false
description: >-
  Shared procedures for /orchestrifly:init and /orchestrifly:work-item: finding the workspace, choosing the project and the item, the "Working in" line, pausing and switching, how to talk to IT and non-IT users, and the tool and git checks and warnings. Load it at the start of either command.
---

# Workspace guide

## How to talk
- Plain words first: "project", "work item", "approve", "save your changes". Say "git" only when it
  matters, with one line of explanation ("git keeps the history of your files and makes undo easy").
  Do not use branch, commit, diff or worktree unless the user is technical or asks.
- Never decide for the user. A recommended answer is only a suggestion; the user's answer is the decision.
- Ask the questions of one stage together, up to four per box; alone only when an answer changes the next question. Every question has one choice marked "(Recommended)", listed first, and at most 4
  choices (the question tool adds "Other" itself). At the start of a session say once, in plain words: "Every
  question has a choice marked (Recommended). If you are not sure, choose it. You can also type your own answer
  under Other." Never write "I don't know" in a question and never add it as a choice.
- Simple words always, for IT and non-IT users: short sentences, one idea per question, a technical word explained once
  in brackets, every option with a one-line meaning, an example when the answer is free text (the same rules as "Plain
  words" in `handoff-format`).
- **Language.** Talk and write in the profile's `language:` (English when missing). If the user writes in another
  language than that, ask once: "You are writing in <language>. Shall I talk and write the documents in <language>?
  **Yes (Recommended) / No, keep <profile language>**". Yes changes `language:` through the approved-update step below.
  Whatever the user answers in the chat in a new language is understood either way. Give every agent the line
  `Language: <language>`. The IDs, fixed headings and status words that the checks read stay in English (see
  `handoff-format`); explain them in the user's language when needed.
- Before each action say in one sentence what happens next. Offer "details" at any step: IT users get
  the exact paths, commands and files. Never lecture, never build jargon walls.

## Finding the workspace
1. Search upward from the working folder and from CLAUDE_PROJECT_DIR for `Orchestrifly/workspace.json`,
   then the registry `~/.claude/Orchestrifly-registry.json` (`{"workspaces": [<paths to workspace.json>]}`).
   Read it with the Read tool.
2. If none is found for the working folder, the `defaultWorkspace` of the registry is the user's home workspace: offer to add the working
   folder to it (see orchestrifly:init, section 0). If there is no default either, say plainly that nothing is set up here and offer init, or another folder.

`workspace.json` (absolute paths): `{ "version": 1, "lastProject": "<name>", "guard": "strict",
"userShell": "<name and version>" (optional),
"projects": [ { "name", "folder", "profile", "workItems", "codeFolders": [ ... ] } ] }`. It is kept by the
orchestrator and init; a code folder is added to it only after the user's approval.

## Choosing the project (every run; never assumed)
- List the projects: name, folder, and how many items are in progress, paused or waiting for approval
  (read from each project's work-items). Offer the last used one first as "Recommended", then the others,
  then "Add a new project". At most 4 options; if there are more, the 3 most recent plus "type a name".
- If the command was given a project name, use it. Write `lastProject` to workspace.json only after the
  user chose.
- After the user chose, load the project's knowledge (skill `project-knowledge`, "Loading when a project is chosen").

## Registered or not (the guard stays strict)
The safety guard allows changes only inside registered project folders, their code folders and the Orchestrifly folder, and
the team can track work only there. So, before any software work:
- **No project registered yet:** offer once to add one (`/orchestrifly:init`, "Add a project").
- **The working folder (or the folder the user names) is inside the workspace but in no registered project:** say in plain
  words that it is not registered and that the team works only in registered projects; offer **Register it
  now** (run the init steps for it) / **Open a session in a registered project** / **Cancel**. Change nothing until the
  user chooses. Never loosen the guard to get around this.
- **A "no" is not remembered**; offer again only when the user runs init and chooses "Add a project".
- **A new project from scratch:** register an empty project first, then the technology decisions (skill `tech-architect`),
  then the change request.

## The CLAUDE.md files
`claude-md.js` (next to this file; no AI) builds the marked block of a project's `CLAUDE.md` in its project folder (code folders, rules
and chosen skills) and of a code folder's `CLAUDE.md` (rules import and skills). Run it after a project is registered, a code
folder is added and a rules-and-skills item finishes. Without `--write` it only shows the text. Write a `CLAUDE.md` only with this script; if it refuses, say why in plain words and stop, never write the file by hand.

After the approved update of a profile, run `seal.js write` (skill `seal-check`).

## Choosing the item
- List the project's items: in progress, paused or stopped first (number, title, stage, for example "CR002,
  Export invoices, after the requirement, paused" or "CR001, Signup, stopped at Release"), then new items from
  `_inbox/<Type>/`. At most 4
  options plus "type a number or name". Ask the type first when several types are in use.

A prefix that is missing in `_counters.json` counts as 0; add it when the first item with that prefix is created.

## The "Working in" line
At the start of every run and after every switch print: "Working in: project <name> | folders: <list> |
each folder: with git / without git". On the first run of a session ask "Is this right?" (Yes recommended,
or Switch project), but not when the project was given in the arguments.

## Pausing and switching
- Every stage approval offers: **Approve and continue (recommended) / Approve and pause here / Approve and skip the next stage**, and Other for changes or stop (see `handoff-format`, "The approval question"). If the user types "switch", "pause", or names another project or item, treat it as "Approve and pause here" (or "pause", if the stage is not finished). At the popup stages (see `stage_view` in the profile and the work-item command) the popup answer replaces this question, and pause, skip and stop are typed words.
- Pause saves everything: the stage file's Q&A section, `STATUS.md` (state `paused`, "after <stage>") and
  `INDEX.md`. Then give the new-chat advice and the exact line to paste (`/orchestrifly:work-item <Project>
  <number>`; see "Fresh chat at natural breaks" in the work-item command) and stop; go back to "Choosing the
  project" only if the user wants to continue in this chat. Closing the chat, PowerShell or CLI at any time is
  safe for the same reason; on return the project question comes first (unless the line above is pasted).
- Switching project is always allowed. Switching item inside a project is allowed too. Rule: items may
  wait or work side by side at the early stages (requirement, spec, plan); **only one item at a
  time may be in the "code window"** (from "prepare the workspace" until it is finished or stopped). If
  another item holds it, say which one and offer to open that item instead.
- A stage left "in progress" with no output file was interrupted: offer to redo it.

## Changing a profile (the user never runs a command)
**The bots prepare and apply everything; the user only answers questions and approves.** A manual step is
asked only for the user's own decisions (for example saving or committing their files). A project's profile
(`project-profile.md`) cannot be edited directly by agents: the safety guard blocks it. Change it like this:
1. Write the complete new profile text to `<profile folder>/project-profile.md.new` (Write tool).
2. Show the user the differences in plain words ("I will add the build command for demo-api ...") and ask for
   approval. Without approval, delete the `.new` file and change nothing.
3. After the approval run
   `node "<this skill's folder>/profile-update.js" apply "<profile folder>/project-profile.md.new" "<profile folder>/project-profile.md"`.
   It keeps the old version in `<profile folder>/history/` and replaces the profile. Never run it before the
   user approved.
4. Tell the user in plain words what changed. If something fails, say so plainly and offer to try again; never
   ask the user to move, copy or edit files or to run a command.

**First-time creation:** write a new project's profile BEFORE adding the project to `workspace.json`, because a
registered profile is protected from direct writes.

## Commands the user has to run
Before giving the user ANY command to run, check their shell; a command written for the wrong shell fails (for
example `RandomNumberGenerator.GetBytes(48)` exists only in PowerShell 7).
1. On Windows run `powershell -NoProfile -Command "$PSVersionTable.PSVersion.ToString()"` (Windows PowerShell,
   version 5.x) and check whether `pwsh` exists (PowerShell 7). On other systems check the shell the same way
   (`bash --version`).
2. If more than one shell exists, ask which one the user uses (recommended: the one they started this session
   from; if they are not sure, Windows PowerShell 5.1 is the safest).
3. Write the command for that shell and say which shell it is for. Never use syntax that only a newer shell has.
   If the shell cannot be found out, give a command that works in both and say so.
4. The orchestrator reads `userShell` from `workspace.json`; if it is missing it does this check, asks if needed,
   and writes the answer there. It gives every agent the line
   `User shell: <name and version>`. Agents that write commands for the user use only that line; without it
   they return a QUESTION.
Commands the bots run themselves are not covered here; the bots run them, the user does not.

## Checks and warnings (read-only, plain words)
- **Tools:** run the version command of each tool the profile commands need. If one is missing, say what
  it is for and how to install it; offer to run an installer (for example winget) only after an explicit
  yes. Never install silently.
- **Node.js:** the plugin's scripts need it. If it is missing, say in one line that Node.js runs the plugin's
  scripts and is installed first. Then, or when a `node` command of the plugin fails because the program is not
  found, read `node-missing.md` (next to this file) and follow it.
- **Git, per code folder:** find out whether git exists and whether the folder is a repo. Show "with git"
  or "without git" in the Working-in line. For a folder without git, explain once: no history and no easy
  undo from git; Orchestrifly keeps its own safety copies and a change list instead (see the
  `change-tracking` skill); git is recommended, not required. Never run `git init` unless the user asks. If
  git fails (for example "dubious ownership") show the exact message and stop for that folder.
- **Required reading:** after each agent stage the orchestrator runs `stage-close.js check` (in this skill's folder; one call that runs `inputs-check.js`, `ledger.js` and the size check, and prints one short result) to prove the agent listed every required rules and skill file under "Inputs read" (see `handoff-format`). A missing file means the stage is run again once, then the user decides.
- **Nothing missed:** after each agent stage the orchestrator runs `ledger.js` (in this skill's folder) to prove that every raw statement (S#) is accounted for and every requirement (R#) appears in the stage file; it also checks a split into parts. Gaps mean the stage is run again once, then the user decides.
- Never assume a folder layout. Ask.
