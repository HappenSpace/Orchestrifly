# The code review asks for a wider security review

Read this only when the user chose **Code review only** and the code review says WIDER REVIEW NEEDED. The result is
already shown (step 3 of the skill `pr-review`). Never start the security review without the user's yes.

Say in one line what the PR touches that needs a closer look, and that a security review takes extra time and tokens.
Then ask, instead of the question of step 5: **Run the security review too (Recommended) / Keep this review only / Ask
the reviewer about something / Stop**.
- **Run the security review too:** call `orchestrifly:security-reviewer`, **phase PR**, as in step 1, this time with the
  code review file too. Show its verdict and findings, then go on with step 5.
- **Keep this review only:** as Keep in step 5. The Security review row stays `not chosen`, `DECISIONS.md` gets the
  choice, and the page (when there is one) and the end of the chat say "A wider security review was recommended and not run".
- **Ask the reviewer about something:** as in step 5, then this question again.
