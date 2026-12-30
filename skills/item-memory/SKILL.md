---
name: item-memory
user-invocable: false
description: >-
  How the plugin remembers earlier work without rereading everything: the related-items lookup (which earlier items look like a new request, shown to the user and handed to the bots as context) and the item brief (a small overview file, built by a script after every stage, that agents read first). Load it when a new item starts and when you resume an item.
---

# Item memory: related items and the brief
Read together with the work-item command. Both tools are scripts with no AI: they only compare words and copy lines, so
they cost no tokens and cannot invent anything. They are hints that save reading; the full files stay the truth.

## Related earlier items (when a new item starts)
After the request is copied to `source/request.md` and before the user confirms it, run:
`node "<workspace-guide folder>/related.js" "<project work-items folder>" "<item folder>/source/request.md" --exclude "<item folder>"`
- It prints up to 3 earlier items of this project (id, title, score, state, the matching words, the folder), or `none`.
  Nothing to show for `none`; go on.
- Otherwise say it in plain words as part of the confirmation, one line each, for example: "These earlier items look
  similar: CR002 Demo2 skeleton and signup (stopped; matching words: signup, email, password). I will give the bots these as
  context, so they reuse what was decided there and stay consistent. Say 'no related' if they do not belong." Do not ask
  a separate question. A match is a hint, not a verdict: if the user says no, or names another item, follow that.
- For every item that stays: run `node "<workspace-guide folder>/stage-close.js" brief "<that item folder>"` so its brief
  is current, then give the business-analyst, team-lead, reviewers and QA this line: `Related earlier items
  (context only; read each brief.md first, then only the sections you need): <paths of their brief.md>`.
- Related items are never edited, and their text is never copied into the new item's files; the new request and the
  CEO's decisions win over anything in an earlier item.

## The item brief
`brief.md` in an item folder is an overview of that item: its status, the stages that have started, the requirements (R#),
acceptance criteria (AC#), the TAC#, SEC#, PERF#, A11Y#, PRIV# rows, the plan tasks (T#), the number of test cases, the
review findings, the open questions and decisions of `STATUS.md`, the changed folders, and a "where to read more" list with
section line numbers for the big files (open one section with the Read tool, offset and limit).
- `stage-close.js check` rebuilds it after every stage, so it is never out of date; run `stage-close.js brief "<item
  folder>"` once on Resume and before you hand a related item to the bots.
- Give every agent the path of the item's `brief.md` (the rule that agents read it first is in `handoff-format`).
- It is not a stage file: no approval, no hash, never edited by an agent. It is small (about 2 to 10 KB; big items are
  capped) and shows "(+N more: see the file)" where a list was cut.
- In a fresh chat, the brief and `STATUS.md` are the first things to read.
