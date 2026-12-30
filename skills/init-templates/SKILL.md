---
name: init-templates
user-invocable: false
description: >-
  Template files used by /orchestrifly:init to set up a workspace and its projects: workspace.json, the project profile, the start-here page, the runbook, the rules-draft guide, and the starting files for a project's work-items folder. Load this skill when running init, then read the files next to this SKILL.md.
---

# Init templates

These files sit next to this `SKILL.md`. `/orchestrifly:init` reads them, fills them in from what it detects and what the owner answers, and writes the result only after the owner approves each group. **Nothing is written into a code folder.** Everything goes into one `Orchestrifly` folder, in the workspace folder the owner chose:

```
<workspace folder>/Orchestrifly/
  workspace.json                       the projects, their folders and profiles, the last used project, the guard mode, front_door (ask | off), data_notice (older setups; the answer is now kept per person, skill `roles`)
  start-here.md                        plain-language guide for new users
  (company-notice.md, next to this SKILL.md, is the text of the company-data and own-risk notice; it is said, not copied)
  projects/<Project>/
    profile/   project-profile.md, project-runbook.md, history/ (old versions of the profile)
    work-items/   _counters.json, INDEX.md, _inbox/ and _items/ (the folder of a type comes with its first item), later _archive/
```

| File | Used for |
|---|---|
| `workspace.template.json` | The starting `Orchestrifly/workspace.json` (no projects yet) |
| `project-profile.template.md` | A project's profile, written to `projects/<Project>/profile/project-profile.md` |
| `start-here.template.md` | The plain-language page for non-IT users, written to `Orchestrifly/start-here.md` |
| `runbook.template.md` | The technical reference for one project, filled in from its profile, written to `projects/<Project>/profile/project-runbook.md` |
| `rules-draft-guide.md` | How to draft a rules file for a project that has none; used by a work item and written into the code folder, never by init |
| `counters.template.json` | The starting `work-items/_counters.json` of a project |
| `index.template.md` | The starting `work-items/INDEX.md` of a project |

A project entry in `workspace.json` has this shape. Every value in angle brackets is an absolute path that comes from the user's own answers; never copy an example, never guess a path, and ask when a value is not known:
```json
{ "name": "<project name>", "folder": "<project folder>", "profile": "<workspace folder>\\projects\\<project name>\\profile\\project-profile.md",
  "workItems": "<workspace folder>\\projects\\<project name>\\work-items", "codeFolders": ["<code folder 1>", "<code folder 2>"] }
```

## Rules for using templates

- Replace every `<placeholder>`. If a value is unknown, write `NOT CONFIGURED` or ask the owner; never invent a value.
- A detected command is "proposed, not run" until the owner confirms it.
- Never write secrets, keys, tokens or passwords into any file.
- Never overwrite an existing file; show a diff and ask. An existing profile is changed only through the approved-update step in `workspace-guide`. Never ask the owner to run a command: prepare and apply everything.
- Never write into a code folder (no profile, no `.gitignore`, no `CLAUDE.md`, no `settings.json`).
- The profile keys `base_branch`, `target_branch` and the `do_not_touch:` list are read by the safety hooks; keep their exact form. The code folders that count are the ones in `workspace.json`.
- Write in plain words for the owner; keep technical detail in the runbook.
