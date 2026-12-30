---
name: test-lane
user-invocable: false
description: Who writes the tests and when. The Tests stage of an item (write the tests in the item, or owe them), the "tests owed" list (TESTS_OWED.md, written by tests-owed.js), and the Test item (type Test, prefix TST) in which QA writes the owed tests. Load it when an item reaches the Tests stage in the CR lane or the Fix lane, when the item list proposes a Test item, and when the user starts a Test item.
---

# Tests: in the item, owed, and the Test item
Development writes product code only. QA owns the tests: it designs the cases from the requirement, writes the test
code and runs it, in a fresh run after the reviews. The developer touches a test only in two cases: an existing test
that the intended change breaks, and the one proving test of a Bug or Defect. The Express path of the Fix lane is
unchanged (the proving test, then QA phase EXPRESS). The existing tests run at every gate, in every item.

## What the shortcut test does
`<item> test` is one shortcut for writing the cases and for running the tests. The `TEST:` line of `stage-ready.js "<item folder>" test` says which. The person asked for the tests, so do not ask whether to owe them. All files stay in this item; a Test item (TST) is only for owed tests of several items.
| `TEST:` | Do |
|---|---|
| `needs-requirement` | say it is missing: **Take in a handover / Write the requirement first / Stop** |
| `write-cases` | phase DESIGN, its check `test-plan` and the approval. It needs only the requirement. No design yet: tell QA "There is no design yet; use the requirement and its AC#". Then look again: development not done means stop here ("The cases are ready; the tests run when the development arrives") |
| `update-cases` | the requirement or the design changed: phase DESIGN with "Update the approved cases; change only what the change affects", check and approval, then look again |
| `wait-development` | say so; offer **Stop (Recommended) / Update the cases** |
| `review-first` | **Wait for the review (Recommended) / Test anyway** (recorded in `DECISIONS.md`) |
| `run-tests` | phase EXECUTE (on the Express path phase EXPRESS), check `test-report`, approval |
| `test-again` | phase RECHECK for a small fix, otherwise EXECUTE again; also what is near the fix |
| `passed` | show the result; **Leave it (Recommended) / Run it again** |
Failed tests: the developer fixes them (the same person), or `handover` with `--back` (a team).
**Without the code** (`not-here`, skill `roles`): tell QA "The code is not here: every case is manual". For the run, EXECUTE writes only `06a-manual-checklist.md` and a report with every case "not run"; the user types the results, and phase RECORD writes them ("Reporting manual results" in `special-items`). Never write a result the user did not give.

## The Tests stage of an item: write the tests now, or owe them
Ask this instead of the "Before each stage" question, once per item, after the security review (with `Run mode: auto` it is still asked: it is a question about the item, not an approval):
"Next: the tests. QA designs the cases, writes the test code and runs it. If you owe them, this feature is protected
only by the build, the existing tests, the reviews and your own tests until a Test item writes them."
**Owe them (Recommended) / Write them in this item / Pause here.** When the item touches login, permissions, money or
personal data (or the BA's impact section names a sensitive area), put **Write them in this item (Recommended)** first
and say why. A Tests stage that was not ticked at the start means owed, with no question.

**Owed:**
1. Run `node "<workspace-guide folder>/tests-owed.js" add "<item folder>"` and show its two lines.
2. Set the rows "QA test design" and "QA execution" in `STATUS.md` to `owed`, and add a row to `DECISIONS.md`.
3. Run no `test-plan` or `test-report` check. Tell the release-devops: "The automated tests of this item are owed
   (TESTS_OWED.md). Say so in the release notes."

**In this item:**
1. qa-engineer, phase DESIGN: `05-test-plan.md`; check `test-plan`; approval (a popup stage). Before the first
   DESIGN of a project: when the `testing` row of `TECH_DECISIONS.md` says nothing about the depth of the tests,
   offer once: **Review the testing decision now (Recommended) / Later** (skill `tech-architect`, the review; its
   recommendation carries the depth sentence). The plugin never writes that file outside the review.
2. qa-engineer, phase EXECUTE: it writes the test code for the automatic cases, runs the build, all tests and the
   lint command, and writes `06-test-report.md`; check `test-report`; approval.
3. A defect goes to the senior-developer (step 6), then the gate and the re-check, by the usual rules and caps.
On the Express path, phase EXPRESS replaces 1 and 2.

## The "tests owed" list
`work-items/TESTS_OWED.md` holds one row per item: its requirement numbers, since when, and the Test item that covered
it. Only `tests-owed.js` writes it (`add`, `list`, `count`, `close`); never edit it by hand. Under the item list show
the first line of `count` ("3 items owe tests") when it is not 0. On `propose: yes` (3 or more) offer once per chat:
**Start a Test item for them (Recommended) / Not now**.

## The Test item (type `Test`, prefix `TST`, folder `_items/Test/`)
The plugin writes its inbox request itself (step 2); the user is not asked for one. It is always available, also when the profile does not list the type.
1. **What it covers.** Ask the kind: **Feature tests for owed items (Recommended) / Structure tests** (the
   architecture tests and the rule checks that `TECH_DECISIONS.md` and the project rules name; no owed items). For
   feature tests show `tests-owed.js list` and ask which items to cover (multi-select; recommend the oldest, at most
   3 per Test item, so that it stays small).
2. **Start it.** Allocate the TST number and create the item folder (skill `item-folder`). Write the request
   yourself in `_inbox/Test/INB<nnn>-<title>/request.md` (`inbox-number.js next`) and copy it to `source/request.md`: the kind, and for each covered item its number, title, folder path and requirement numbers. Show it for
   the request check. `STATUS.md`: `Lane: Test`, with the rows named in the skill `status-file`. There is no stage
   choice and no "Before each stage" question: the stages are fixed.
3. **QA DESIGN,** one call: give it the folders of the covered items (requirement and spec). It writes
   `05-test-plan.md` in the Test item folder, every ID with its item (`CR013 R4`). A covered item that already has an
   approved `05-test-plan.md`: tell QA to take its cases over and not to design them again. Approval (a popup stage).
4. **Prepare the workspace** (Stage 5 of the work-item command). The code of the covered items must be in the base
   branch or in the working tree ("Stacked items" in `change-tracking`).
5. **QA EXECUTE,** one call per covered item, in order: it writes that item's test code, runs it and adds the
   item's section to `06-test-report.md`. Test files only; QA never changes product code.
6. **A defect** (a new test fails because the product is wrong): show it in plain words. The senior-developer fixes
   it inside this Test item (phase SMALL when it is within the limits, otherwise a normal fix call), then QA phase
   RECHECK. If the fix touches a sensitive area, run the security-reviewer on it.
7. **Gate, then review.** Run the gate script in full (Stage 7 of the work-item command). Call the code-reviewer with the line "review the test
   code" (and the product fix, if there was one). Then the approval of `06-test-report.md`.
8. **Close.** After the approval run `node "<workspace-guide folder>/tests-owed.js" close "<work-items folder>"
   <covered item numbers> --by <TST number>`, then the release stage as in every lane.

Use `stage-close.js record` for the records. Run no `stage-close.js check` for the test plan and the test report of
a Test item: the ledger cannot read requirements from other item folders, so QA's traceability matrix is the proof.
Say this once, in plain words, at the approval.
