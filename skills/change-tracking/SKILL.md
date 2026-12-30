---
name: change-tracking
user-invocable: false
description: >-
  How an item's changes in a code folder are tracked with git or without it: the item branch (git mode), the baseline, safety copies, change report, accept and revert (snapshot mode), and the snapshot.js helper next to this file. Use when preparing the workspace of an item, when a stage needs the list of changes, and when finishing or reverting an item.
---

# Change tracking

Each code folder is handled in one of two modes, decided at run time and shown in the "Working in" line.
- **Git mode:** the folder is a git repo (`git -C "<folder>" rev-parse --is-inside-work-tree` succeeds).
- **Snapshot mode:** everything else, including when git is not installed. Never assume git.

## Git mode
- Prepare: the working tree is clean and on the base branch, and no other item is in the code window; with the
  user's yes run `git -C "<folder>" switch -c item/<Prefix><nnn>-<slug>`.
- Changes: `git diff <base>` plus the untracked files (`git ls-files --others --exclude-standard`).
- Finish: the commit question (recommended answer No; a declined commit stops the item).
- Undo: discarding the item branch is the user's decision; never do it for them.

## Snapshot mode (the helper is `snapshot.js` in this skill's folder; run it with `node`)
**Prepare** (orchestrator, after the plan is approved and the user said yes):
1. Say in plain words: "This folder has no git, so I cannot see your own unsaved changes. Please make sure
   your own work in <folder> is saved and that nobody is editing it. I will record every file now so I can
   show exactly what this item changes."
2. For each snapshot folder number i (0, 1, ...):
   `node "<this skill's folder>/snapshot.js" manifest "<folder>" "<item>/baseline/manifest-<i>.json"`
3. Write `<item>/baseline/_active.json`: `{ "folders": ["<absolute folder 0>", "<absolute folder 1>"] }`. The
   safety hooks read it: before the first edit of a file inside one of these folders through the Edit or
   Write tools, the hook saves the original to `<item>/baseline/files/<i>/<relative path>`.
4. Record the mode and the baseline time in `STATUS.md`.

**During the item:** agents just work. Edits through the Edit or Write tools keep an old copy; shell changes
are caught later by the manifest (a modified file without an old copy is listed as "no old copy").

**Change report** (when the reviewer, QA, release or accept needs the list):
`node "<skill folder>/snapshot.js" changes "<folder>" "<item>/baseline/manifest-<i>.json" "<item>/baseline/files/<i>" "<item>/changes-<i>.md"`
Read the report. For a modified file with an old copy, compare the old copy with the current file.

**Accept (instead of the commit question):** ask "Accept the changes?" with the recommended first option "No -
I will check the files myself first" and a one-line note, and "Yes, accept". On Yes: rename `_active.json`
to `_closed.json` (no more copies), record "Accepted <date>", and say: "Your files are already in your
folder. Save or back them up the way you normally do; git is recommended." On No: the item stops there
(state `stopped`, "acceptance left to the user").

**Revert** (only if the user asks, only with approval):
1. Dry run: `node "<skill folder>/snapshot.js" revert "<folder>" "<manifest>" "<item>/baseline/files/<i>"`
   and show the plan, including what cannot be restored.
2. After an explicit yes run it again with `--apply`, report anything that could not be restored, then rename
   the marker to `_closed.json`.

## Stacked items (an earlier item of this project is not committed yet)
Applies when a code folder is a git repo, the working tree is not clean, and the changes are explained by an
earlier item of this project that has not been committed (check that item's `STATUS.md`). If the changes are the
user's own and unexplained, keep the git mode rule: ask the user to save their own work, and stop.
Show the facts (the earlier item, its branch, the number of changes) and ask: **Pause; I commit the earlier item
first (Recommended) / Continue on top of it with a baseline / Stop**. "Pause" means the user commits it by hand.
If the user chooses to continue:
- no new branch; stay on the branch of the earlier item (never switch it yourself);
- take the baseline as in snapshot mode (`snapshot.js manifest`, `baseline/_active.json`), so the change report
  shows only this item's changes;
- record "stacked on <earlier item>" in STATUS.md (mode column) and INDEX.md;
- at Release the commit question covers all stacked items together; items stay `stopped` until the user has
  committed them; then "Continue from here" marks each one `done`.

## Safety message (shown before any new item that can change code)
Show it once, in plain words, after the user confirmed the raw item (not for a Query item, which changes no code), as
information: it asks nothing and stops nothing. Check each code folder of the project with read-only commands (is it
a git repo; with git, `git status --short`; whether the changes belong to an earlier item of this project) and show
**one short line per folder**, using the case that fits:
- **Git, nothing waiting:** "<folder>: saved in git, nothing is waiting to be saved. I will work on a separate branch
  (item/...), so you can undo this item by discarding that branch. Saving (committing) is your choice."
- **Git, an earlier item not committed:** "<folder>: your earlier work (<item>) is not committed yet. If files are
  lost or overwritten, git cannot bring that work back. For this item I keep temporary copies so I can undo only this
  item. I recommend you commit <item> first; I can continue either way."
- **Git, changes that are not from this plugin:** "<folder>: it has changes I did not make. Please save them (commit
  or copy them) before I change any code; I will wait at the code stage until you do." (This is the git mode rule.)
- **No git:** "<folder> is not in git. I keep temporary copies of the files I change so I can undo this item; I delete
  them after you accept it (I ask first). If the work is important, back the folder up. I recommend git, and I can set
  it up when you say yes."
End with one line: "Your code is not changed before the plan is approved." Show it again at the code stage only if
the situation changed. Never make a commit or git a condition for working.

## Clean up (after the item is finished)
The saved old copies (`baseline/files`) are only needed while an item can still be undone. When an item is accepted
(no git) or committed (stacked), and the marker is `_closed.json`: ask once **Delete the saved file copies of this
item now? Delete (Recommended when your changes are committed or backed up) / Keep for now**, and say in one line that
after deleting, this item can no longer be undone automatically. Show the size first:
`node "<skill folder>/snapshot.js" clean "<item>/baseline"` (a dry run). After the user's yes run it with `--apply`.
It deletes only the copies; the manifests and markers stay. At the next item start, if finished items still hold
copies, offer once: "Saved copies of finished items take <size>. Delete them? Delete (Recommended) / Later". Never
delete the copies of an item that is not finished, and never without the user's yes.

## Rules
- Never delete or restore without approval. Revert touches only files in the change report and never
  anything outside the folder.
- Skipped by the manifest: `node_modules`, `bin`, `obj`, `dist`, `build`, `.git`, `.vs`, `.idea`,
  `__pycache__`, `.venv`, `venv`, `target`, `.gradle`, `coverage`, `.next`, `.nuxt`, `.cache`,
  `.pytest_cache`, `.mypy_cache`, and simple entries of the folder's `.gitignore` (approximate: names, folder
  names, `*.ext`, path globs). Say so when it matters.
- The marker `_active.json` exists only while the item is in the code window.
