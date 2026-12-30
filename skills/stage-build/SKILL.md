---
name: stage-build
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: stage 5 (prepare the workspace, the code window) and stage 6 (development in runs). Load it before development.
---

# Prepare the workspace and develop
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command.

### Stage 5: prepare the workspace (the "code window" starts here)
1. **Only one item per project may be in the code window.** If another item of this project is in it (an item in
   stages 5 to 10 that is not `done` or `stopped`), say which one and offer to open it instead; stop. A paused
   item that is already in the code window keeps it.
2. **New code folders** (from the plan's "Project setup tasks" and the spec): list the exact paths and ask once
   for the user's yes to create them. After the yes create the empty folders, add them to the project's
   `codeFolders` in `workspace.json`, and update the profile with the code-folder blocks and the commands from
   the spec through the approved-update step in `workspace-guide` ("Changing a profile"): show the commands in plain
   words, ask for approval (the gate needs them), then apply them yourself; the user runs nothing. If the user does
   not approve the commands, continue; the gate will then say NOT CONFIGURED.
3. For each affected code folder, by its mode:
   - **With git:** check `git status --short` is empty and the current branch is the base branch. If not, show
     the exact situation. If the tree is not clean because of an earlier uncommitted item of this project, follow
     "Stacked items" in `change-tracking`. Otherwise ask the user to save their own work (commit or stash) and
     stop. When the tree is clean (not stacked), ask for the yes to
     `git -C "<folder>" switch -c item/<Prefix><nnn>-<slug>` and run it. A stacked item gets no new branch.
   - **Without git:** say in plain words what is about to happen (see `change-tracking`), ask for the yes, run
     `snapshot.js manifest` for each folder and write `baseline/_active.json`.
4. Record the code folders, modes, branches or baselines in STATUS.md and `INDEX.md`. The senior-developer works
   only in these folders.

### Stage 6 in runs
More than 6 plan tasks: call the developer once per 4 to 6 tasks, in order, each with the line `Run: T<a> to T<b> of
<n>`; after "RUN DONE" call the next, no question (on resume: from the first unticked task of `03a-progress-log.md`).
Only the last run writes the handoff; then steps 4 to 6.
