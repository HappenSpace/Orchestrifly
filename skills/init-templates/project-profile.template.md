# SDLC profile - <project name>
# Private to this PC. It lives in <workspace folder>/Orchestrifly/projects/<Project>/profile/, outside your code folders.
# Never put secrets, keys or tokens in this file.
# Written by /orchestrifly:init and edited by the owner. The safety hooks read base_branch, target_branch and the
# do_not_touch list; /orchestrifly:work-item reads everything. The hooks never let an agent edit this file directly; Orchestrifly
# changes it only after showing you the change and getting your approval (the old version is kept in the history folder).
# The list of code folders that count is in workspace.json.

project: <name>
description: <one line>

# The language the bots talk and write documents in (IDs, fixed headings and status words stay English). Changed only
# with your approval: if you write to the bots in another language, they ask once whether to switch.
language: English

project_folder: <absolute path of the project folder>
runbook_path: <absolute path of Orchestrifly/projects/<Project>/profile/project-runbook.md>

types:
- CR | prefix CR | lane CR (full flow)
- Bug | prefix BUG | lane Fix (Express or Full path)
- Defect | prefix DEF | lane Fix (the same as Bug)
- Query | prefix QRY | lane Query (answer only, no code)
- AdHoc | prefix ADH | lane Ad-Hoc (investigate first, then an operation or a code change)
- Discussion | prefix DIS | lane Discuss (talk it through, then turn it into requests)
- Security | prefix PEN | lane Hacker (a read-only security assessment from the attacker's point of view)
- Test | prefix TST | lane Test (QA writes the tests that earlier items owe)
# With Azure DevOps init reads the real types and states from the organization and writes lines like
# "- Bug | prefix BUG | lane Fix | source Bug | started In Progress | done Done" (source = the Azure DevOps type name).
# A type the user does not use is simply not listed. Folder names and prefixes may differ from the defaults.

workflow: code is written in the real code folders; with git on an item branch, without git with safety copies; nothing is committed or accepted without the owner's yes

code_folder: <name>
  path: <absolute path of the code folder (it may not exist yet)>
  role: backend | frontend | other
  host: github | azure-repos | gitlab | other | none
  base_branch: <branch, or n/a without git>
  target_branch: <branch, or n/a without git>
  package_manager: <npm | pnpm | other | n/a>
  build: <command or NOT CONFIGURED>
  test: <command or NOT CONFIGURED>
  integration_test: <command or NOT CONFIGURED>
  lint: <command or NOT CONFIGURED>
  scan: <command or NOT CONFIGURED>
  quality_tools: <analyzer, format and duplicate-check commands, or NOT CONFIGURED>
  a11y_check: <automated accessibility check command for screens, for example an axe or Lighthouse run, or NOT CONFIGURED>
  perf_check: <performance or load check command (a benchmark or a timing test), or NOT CONFIGURED>
  test_paths: <where QA may add test code, or NOT CONFIGURED>
# (repeat the code_folder block for each code folder)

# Team knowledge lives IN the code folders (shared by git). This profile only stores where it is.
rules_files:
- <absolute path of the rules file in a code folder, or NOT CONFIGURED>
skills_folders:
- <absolute path of a skills folder in a code folder, or NOT CONFIGURED>

# Relative to each code folder. A change to any of these needs a plan task that the owner approves each time.
do_not_touch:
- .env
- .env.*
- **/secrets*
- .git/**
- .gitignore

branch_rule: item/<Prefix><nnn>-<slug>

lanes: CR (full; a CR whose request says Path: design is design only) | Bug, Defect: Fix lane | Query: answer only | Ad-Hoc: investigate first (an operation: answer with exact steps; a code change: continues as a CR) | Discussion: talk it through, then turn it into requests | Security: Hacker lane (a read-only security assessment, then fix requests)
# Fix lane size limits (first estimates, tune after real runs): a fix is Express only within these limits.
fix_limits: light 3 files and 50 changed lines per fix

# Express path limits (first estimates, tune after real runs): a change is Express only within these limits.
light_cr_limits: 5 files and 150 changed lines of code | no new package, service, data store or outside connection | no database schema or API contract change | no sensitive area | no do_not_touch file

# Security assessment: how many ranked places the agent reviews in one run before it stops and asks (cost control; at most 50).
hacker_budget: 30

caps:
  developer_attempts: 3
  gate_rounds: 3
  review_rounds: 3
  security_rounds: 3
  qa_rounds: 3

roles: core roles on; optional roles off

# The usual choice of Build and gates: plugin (the plugin runs the commands), me (you build and test yourself and give the result) or skip
gate_default: plugin
stage_view: all
# decisions = the popup viewer (read and comment) at the 5 decision stages: requirement, spec, test plan, plan, release notes
# all       = the popup viewer at every stage (the default)
# link      = only a clickable link and a summary (no popup)

fresh_chat: breaks
# breaks = at 3 natural break points (before development, the review and the release) and at every pause,
#          advise a new chat to keep the cost low; off = never give this advice
models: the model the user selected, for all roles (information only)

item_source:
  adapter: local-file | ado | github-issues | jira
  organization: <name or n/a>
  site: <for jira: the Jira Cloud site, for example acme.atlassian.net; otherwise n/a>
  project: <name or n/a>
  work_item_types: <list>
  state_mapping: <for ado: started=Active; done=Resolved (the user may change it), otherwise n/a>
  status: NOT CONFIGURED | configured

code_host:
  adapter: github | azure-repos | gitlab | other | none
  pr_title: <Prefix><nnn>-<title>
  status: NOT CONFIGURED | configured

docs_to_update:
- <file the Release role updates, or none>

environments:
  test: <description or NOT CONFIGURED>
  production: forbidden
