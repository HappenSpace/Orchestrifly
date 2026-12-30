---
name: stage-review
user-invocable: false
description: >-
  Part of /orchestrifly:work-item: stage 8 and 8b, the code review and the security review run together, with the security verdict rules. Load it before the reviews.
---

# The code review and the security review
This text is part of the work-item command, kept here so that a run loads it only when it needs it. It is read together with that command.

### Stage 8b: the security review (together with the code review)
Not on the Express path: there the code review carries the security check (skill `item-paths`).
**Run 8 and 8b together:** when the gate has passed, call the code-reviewer and the security-reviewer in the SAME response (two Agent calls; both only read the code). The security-reviewer gets the usual inputs plus the spec's "Security requirements" and the
gate result, and not the code review. Run the checks of both, show both summaries together, then approve one after the other (code review first). If either verdict is CHANGES REQUIRED, hold both results: the developer fixes the findings of both in one run, then the gate, then both reviewers again. In Manual mode, if you skip one of them, the other runs alone. Then run the checks (step 4b, stage `security`) and ask for the approval (the approval question;
this stage is not a popup stage).
- **CRITICAL or HIGH finding, or a SEC# that is NOT MET or NOT VERIFIABLE:** the verdict is CHANGES REQUIRED. Go back
  to step 6 (developer), then the gate, the code review and the security review again (use the re-check rules; a fix
  in a sensitive area is never a quick re-check). Count the round in STATUS.md (cap 3, then ask).
- **MEDIUM or LOW findings:** show them in plain words with the risk of leaving them. Approving the stage means the
  user accepts them: write them in `DECISIONS.md` and the approval record, and tell the release-devops to list them in
  the release notes. "Request changes" sends them to the developer.
- **A security tool is NOT CONFIGURED** (no secret scan or dependency audit in the profile): tell the user in plain
  words what is missing and offer to add a standard one for the stack to the profile (shown first; changed only after
  the user's yes; you prepare and apply it, the user is not asked to run commands). If the user declines, the
  missing tool stays listed in the release notes.
- Never tell the user the item is "secure"; say what was checked, what was found and the residual risks.
