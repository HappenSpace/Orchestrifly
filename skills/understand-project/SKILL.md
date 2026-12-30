---
name: understand-project
user-invocable: false
description: >-
  How the plugin understands an existing code folder and writes its project rules and skills (the entries "Understand this project <code folder>" and "Update project rules and skills <code folder>"): the topics, the analyst agent, the script checks, the one approval, and the install by script. Load it when the user chose one of these entries or said yes to the offer.
---

# Understand this project

The result is the same set of files as always (see `project-knowledge`): `.Orchestrifly/rules.md`, one skill per topic in `.claude/skills/`, `manifest.json`, and the code folder's `CLAUDE.md`. Only the way of drafting changes. The scripts are `skills-install.js` in the workspace-guide skill's folder (run with `node`).

1. **Start.** Only after the user's yes. The item is a normal item folder (`_items/CR/CRnnn-Understand <code folder>`) with `STATUS.md`; its stages are ANALYZE, CHECK, APPROVE, INSTALL. Say in `STATUS.md` that there is no requirement, plan, developer, gate or QA.
2. **ANALYZE.** From the stack and the folders choose the topics that apply (skip UI when there is no UI): structure, data access and database connection, API, business logic, UI, validation and errors, security, tests, build and configuration, conventions. Say the list in one line with "about N short runs" and ask once: **Go (Recommended) / Change the topics / Cancel**. Then call `orchestrifly:project-analyst` once per topic (at most 4 at a time) with the code folder, the topic, the draft folder `<item folder>/draft/`, the stack and the technology decisions.
3. **CHECK.** Run `node "<workspace-guide folder>/skills-install.js" check "<item folder>/draft" "<code folder>"`. It checks the format and the size (each skill at most 100 lines; all skills and rules together about 24,000 bytes, about 6,000 tokens), that every cited file and line exists, and that there is no secret-looking text and no absolute path. Send a failed draft back to the analyst once with the message; if it still fails, show it marked FAILED CHECK. If the total is too big, merge or drop topics with the user.
4. **APPROVE.** Run `skills-install.js assemble "<item folder>/draft" "<code folder>" --project <name>`. It builds `rules.draft.md` (renumbered RULE-001...) and one review file, `understand-review.md`. Show it in the popup viewer (see "Showing a stage file in the popup" in the work-item command). The answer: **Approve all (Recommended) / Approve and skip some (the user types the topics) / Request changes / Stop**. Record it in `STATUS.md` and `DECISIONS.md`.
5. **INSTALL.** Say the exact files: `.claude/skills/<name>/SKILL.md` for each approved topic, `.Orchestrifly/rules.md` and `.Orchestrifly/manifest.json`. Run `skills-install.js install "<item folder>/draft" "<code folder>" --topics <approved topics> --item <CRnnn>` (it copies the approved drafts, never retypes them, and never overwrites an existing file). Then update the profile paths (`rules_files`, `skills_folders`) through the approved update, run `seal.js write`, write the code folder's `CLAUDE.md` as in `project-knowledge`, and refresh the project's `CLAUDE.md`. Tell the user to review and commit (their choice). Set the item `done`.
6. **Update.** Use the same flow for the topics the user names. The analyst gets the current skill and returns a drift report (where the skill and the code differ) and a proposed new version. A changed file is shown as a difference and replaces the old one only after the user's yes; `skills-install.js` never overwrites, so the user (or the orchestrator, with the yes) removes the old file first.
7. **Never** install without the approval. Say plainly that the drafts are based on a sample of the files and may miss things.
8. **The review checklist.** When the code folder has no `REVIEW.md`, add the topic **review-checklist** to the topics (also in an Update item, when the user names it): the analyst writes `<item folder>/draft/review.md`. It is shown and approved with the other topics. After the yes run `skills-install.js install-review "<item folder>/draft" "<code folder>"`: it writes `REVIEW.md` at the top of the code folder and never overwrites one. A `REVIEW.md` the team already has is read as it is and never drafted again.
9. **The shortcut understand.** One command for understanding and updating:
   - `/orchestrifly:work-item understand <code folder>`: that code folder. `/orchestrifly:work-item understand`: the whole project: take
     the project's code folders from the profile (`workspace.json`) yourself, say them in one line, and run them one after
     another in the same item.
   - **Per code folder, by what is there** (the three states of `project-knowledge`): nothing found: the steps 1 to 5 above;
     written by hand (no manifest): read them, compare them with the code, and only suggest changes as a visible difference
     (as `project-knowledge` says); made by Orchestrifly (a manifest): the Update of step 6.
   - **At the end, once per code folder,** after the check: show what was found and ask **Add these skills and rules to
     <code folder>? Yes (Recommended) / Skip some / Not now** (for an update: **Replace the changed skills and rules in
     <code folder>?**). This is the approval of step 4; a yes runs the install of step 5 (with `CLAUDE.md` and, when it
     was drafted, `REVIEW.md`). "Not now" writes nothing in the code folder and keeps the drafts in the item folder.
