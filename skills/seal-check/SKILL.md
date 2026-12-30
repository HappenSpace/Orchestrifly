---
name: seal-check
user-invocable: false
description: The seal and the commands check. How the plugin notices that a protected configuration file (workspace.json, a project profile, TECH_DECISIONS.md) was changed outside the plugin, and how it asks the user to approve the build, test and lint commands before they run. Uses the seal.js script of the workspace-guide skill. Load it at the start of /orchestrifly:init and /work-item, and before the build and test gate runs.
---

# Seal and commands check

The plugin keeps a seal (a hash and a copy) of workspace.json, each project's profile and TECH_DECISIONS.md in the user's folder (`~/.claude/Orchestrifly`), to help notice changes made outside the plugin. The script is `seal.js` in the workspace-guide skill's folder (run it with `node`).

- **At the start of /orchestrifly:init and /work-item** run `node "<workspace-guide folder>/seal.js" check "<workspace.json>"`.
  - `ok`: say nothing.
  - `unsealed`: say in plain words that no seal exists yet (a new computer or a new file) and ask **Seal the files as they are now (Recommended after you have looked at them) / Not now**. On yes run `seal.js accept`. If `workspace.json` says `guard: relaxed`, say so first in plain words ("this shared folder turns the safety guard down") and ask whether to accept it or keep the guard strict (then change the value to `strict` through the approved update).
  - `changed`: show in plain words which files changed, with `seal.js diff ... --file <path>` for each, and ask **Accept the change (only if you made it yourself) / Restore the saved copy / Stop**. Accept runs `seal.js accept`, Restore runs `seal.js restore ... --file <path>`, Stop ends the run. Never choose for the user.
- **After the plugin writes** workspace.json, a profile (also the approved update) or TECH_DECISIONS.md, run `seal.js write`.
- **Before the build and test gate** (or any build, test or lint command from the profile) run `seal.js commands ... --project <name>`. If `approved` is true, go on. Otherwise show the exact commands, marking the added and the removed ones, and ask **Run them (Recommended if you know them) / Change them first / Stop**. After a yes run `seal.js approve-commands`.
- **The company-data notice.** At the start of /work-item read the person's own `notice` (`me.js get`, skill `roles`). If it is not `allowed`, say the text of `company-notice.md` (skill `init-templates`) and ask **Yes, my company allows it, and I accept this / Stop for now**, with no answer marked (Recommended). Record the answer as init does (`me.js set --notice allowed`). Do not go on with the work until the user has accepted.
- The seal helps to notice a change. It is not a guarantee.
