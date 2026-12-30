---
name: project-knowledge
user-invocable: false
description: >-
  How Orchestrifly keeps a project's rules and skills IN the repo, shared by git: where they live, the manifest, the three states (nothing found, written by hand, made by Orchestrifly), how they are drafted, checked and installed by the flow `understand-project`, and what makes them good. Read it for an "Understand this project" or "Update project rules and skills" entry and when init meets a code folder.
---

# Project knowledge (rules and skills in the repo)

## Where
Per code folder (each repo): rules in `.Orchestrifly/rules.md`, skills in `.claude/skills/<name>/SKILL.md`, the manifest in `.Orchestrifly/manifest.json` (all paths relative to the code folder). They are team knowledge: shared by git, written once, the same for every developer. The private profile stores only their absolute paths (`rules_files`, `skills_folders`).

## The manifest
```json
{ "version": 1, "generatedBy": "Orchestrifly", "pluginVersion": "<version>", "updated": "<date>", "lastItem": "CR003",
  "rules": ".Orchestrifly/rules.md",
  "skills": [ { "name": "<skill name>", "path": ".claude/skills/<skill name>/SKILL.md" } ] }
```
No secrets, no absolute paths, no personal names.

## Three states (read-only check, per code folder)
1. **Nothing found:** offer "Understand this project".
2. **Found, written by hand (no manifest):** use them as they are. Only suggest changes, as a visible difference. Never overwrite. With the CEO's approval the "Update" item adds the manifest.
3. **Found with the manifest (made by Orchestrifly):** **read only**. Never create or regenerate them. Change them only through an "Update" item. For a second developer or a new PC, init fills the profile paths from the manifest after the user confirms. If the manifest's plugin version differs from the installed one, say so in plain words.

## Understand and update: the flow `understand-project`
Rules and skills are drafted and installed by the skill `understand-project` (the analyst agent drafts topic by topic, a script checks the drafts, the user approves once, a script installs them). Nothing is written into the repo outside that flow.

## CLAUDE.md, so every session loads them
The same item also writes the code folder's `CLAUDE.md` (the CEO approves its text first): the Team Lead drafts a few "must know"
lines, the build, test and lint commands and the do-not-touch list from the profile, and the developer saves them as a head file
in the scratchpad. Then run `node "<workspace-guide folder>/claude-md.js" code <code folder> --project <name> --head <head file> --write`.
It adds the rules import (`@.Orchestrifly/rules.md`, or a pointer if the rules file is over about 2,000 tokens) and the list of the
skills in the manifest (the ones the CEO chose) inside a marked block; text outside the block is never changed and an existing
CLAUDE.md is only appended to. The script writes only a file named CLAUDE.md, only in a registered code folder (or a project folder), copies only skill names and never descriptions, and refuses a head text that has an @ import, markup, a secret-looking line or more than 3,000 bytes: keep the head plain. Afterwards refresh the project file: `claude-md.js project <project folder> --write` (when the project folder is itself the code folder, the code file already is the project file).

## Loading when a project is chosen
Claude Code loads a subfolder's `CLAUDE.md` only when a file there is touched, so after the user has chosen the project, read with the Read tool `<project folder>/CLAUDE.md` and, for each code folder it lists, `.Orchestrifly/rules.md` when it exists (a Read does not expand the `@` import, so the rules file is read on its own). Skip a file that does not exist without a word; read a project skill only when the task fits it. Say in one line what was loaded.

## What makes them good
- **Rules:** only what the code shows in several places, or what the CEO decided (cite the decision; a technology decision is cited by its key in `TECH_DECISIONS.md`). Each rule has an ID (RULE-001 ...), MUST DO or MUST NOT, an evidence path and a reference example. See `rules-draft-guide.md`.
- **Skills:** one topic each (for example data access, validation, API errors, forms, testing, architecture), a description that says when it applies, about 80 lines, real examples with paths, no copied textbook material.
- **Size:** the rules file about 150 lines. All rules and skills of one code folder together about 6,000 tokens, because every agent reads all of them. If it grows, merge or shorten.
- If the `skill-creator` skill is available, use it to write each skill. Otherwise follow this section. The CEO approves every skill's text before it is written.
- These files are in the repo, so no secrets and no private internal names.

## Offers
- After an item that added real code, when rules or skills are NOT CONFIGURED: ask "Understand this project <code folder>? Yes (Recommended) / Later / No".
- At Release: lessons for the rules (proposals only; see `08-release-record.md`).
