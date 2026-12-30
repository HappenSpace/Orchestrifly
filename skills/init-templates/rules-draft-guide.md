# Rules draft guide

Use only when the project has no rules or conventions file and the owner wants one. Where the rules live, the manifest and how they are created and updated: see the `project-knowledge` skill.

1. Read the code (read-only) to learn how the project is actually built: folder and module
   layout, layers, naming, dependency injection, data access, error handling, auth,
   API conventions, logging, tests, build and lint settings, CI files.
2. Write only rules you can SEE in the code in several places. For each rule give evidence:
   one or two example file paths. Never invent a rule or copy rules from another stack.
3. Format: sections with MUST DO and MUST NOT lines, short and checkable, like
   "RULE-001 MUST DO: Controllers only handle HTTP (see src/Api/Orders/OrdersController.cs)". Every rule gets an ID
   (RULE-001, RULE-002 ...). Also name one reference example file for each kind of code (for example controller,
   service, repository, screen, form field, test): new code of that kind copies its structure.
4. Mark confidence per rule: seen everywhere / seen in some places / one example only.
5. List inconsistencies you found (code that breaks the pattern); do not hide them.
6. Mark the whole file UNVERIFIED at the top and say it is a draft for the owner to review.
7. Never include secrets, connection strings or credentials you saw in the code; mention
   only that a file holds them.
8. Show the draft in chat first. It is written only by a work item (a plan task), after the owner approves, into
   the code folder (propose `<code folder>/.Orchestrifly/rules.md`), never by init. Add its absolute path to
   `rules_files` in the profile through the approved-update step.
