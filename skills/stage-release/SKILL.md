---
name: stage-release
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: stage 10, the release notes, the release record and what happens with or without git. Load it before the release.
---

# The release
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command.

### Stage 10: release
Call release-devops with PREPARE; it writes `07-release-notes.md`, with the files to commit and a commit message.
After the user approves it, run `node "<workspace-guide folder>/release-record.js" "<item folder>"`: it builds
`08-release-record.md` from facts (no approval).
- **With git:** ask nothing about commit, push or pull request. Say one line: "Nothing was committed. The files to
  commit and a commit message are in the release notes; you commit, push and merge yourself." Mark the item `done`
  ("Commit: by the user"); it leaves the code window (an uncommitted item: "Stacked items" in `change-tracking`). Only
  when the user asks for it in his own words (commit, push, open the pull request) call release-devops with ACT for
  that one action, and record it.
- **Without git:** ask once to accept the changes: "No (Recommended) - I will check the files myself first" / "Yes,
  accept them". Declined: the item stops there (state `stopped`; say the next steps: check the files, then run
  `/orchestrifly:work-item` again). Accepted: close the baseline (rename `_active.json` to `_closed.json`), mark the item
  `done`, offer the clean-up of the saved file copies (`change-tracking`, "Clean up"), and end with one friendly line
  recommending git, with no action.
NEVER merge; the user merges.
