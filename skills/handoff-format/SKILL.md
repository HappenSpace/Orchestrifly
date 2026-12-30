---
name: handoff-format
user-invocable: false
description: The common header, footer and rules every SDLC stage file must follow (including release notes and the release record) so the next role and the CEO can rely on it. Use when writing or reviewing any stage output in an item folder.
---

# Handoff format

Every stage file (`01` to `08`) follows this frame. The sections in the middle are defined by each agent's own instructions.

## Header (first lines of every stage file)

```markdown
# <File title> - CR001-Export Invoices

- Stage: <stage name>
- Written by: <agent name>
- Date: <date>
- Inputs read: <every file you read, as full paths, including the rules and skill files of the Required reading list>
- Status: draft | ready for CEO approval | approved | changes requested
```

## Footer (last lines of every stage file, written by the agent)

```markdown
## Open questions
- (none) or a numbered list; must be empty before handoff

## Unverified
- (none) or the claims that could not be verified

## Assumptions and defaults
- (none) or one line each: D1, what you chose, why, the alternative, and "confirmed by CEO" when it was decided before

## Ready for CEO approval
1. <line 1 of the 5-line summary>
2. ...
5. ...

_Prepared by AI agents (Orchestrifly, beta). Please review before you rely on it._
```

The 5-line summary must be written **in the file itself**, in every stage file including `07-release-notes.md` and `08-release-record.md`. "See the final message" is not allowed.

## After the footer
The orchestrator may append one section headed exactly `## CEO Q&A and decision (written by the orchestrator)` (see the `item-folder` skill). Agents never write or edit it.

## The approval question (stages that are not popup stages)
Ask with AskUserQuestion, in plain words. Everything the user must read (summary, link, the four lines of "Before every approval") is chat text before the question; the question box holds only this one sentence and the choices. The question: "Do you approve this stage? (To ask for changes, to stop, or to ask something else, choose Other and type it.)" The choices:
1. **Approve and continue (Recommended)**: "I accept it. The next stage, <name>, starts now."
2. **Approve and pause here**: "I accept it. Everything is saved and you can continue later, even in a new chat."
3. **Approve and skip the next stage**: "I accept it and skip <next stage>. What you lose: <the one line of the skip table in `item-paths`>." Offer it only outside the CR lane (in the CR lane the question "Before each stage" of `item-paths` asks it before the stage starts) and only when that stage may be skipped; for the security review of an item in a sensitive area add the extra line of `item-paths` ("Sensitive area") to what you lose. After this choice follow "Custom skip" in `item-paths` (the extra question for the gate, the code review, the security review and the QA run, and the recording).
Other: "change: <text>" or "request changes" means Request changes (record the comments); "stop" means Stop this item; "pause", "switch", or a project or item name means Approve and pause here; anything else is a question: answer it and ask again. In a popup stage the typed words "pause", "skip" and "stop" work the same way.

## Before every approval (what you are approving)
**The header.** In a popup, the first line of the plan file, above the READ THIS FIRST box, is a header: `# Step <n> of 11: <stage name> - <item number and title>` (n is the number in the stage list of `item-paths`). The requirement has no number: `# Requirement - <item number and title>`; the request check: `# Request - <item number and title>`. A Discussion or a Design popup names its item the same way, for example `# Discussion DIS004 - <title>`. When the stage is repeated or replaces an approved file, add that to the header, for example `(round 2)` or `(replaces the plan approved on <date>)`.

Before you ask for an approval (in a popup, put it between the box and the `---` line), write four short lines in plain words, from the file's own summary and the item's `STATUS.md`:
1. **What this is:** the stage and who wrote it, in one sentence.
2. **What it contains:** its main parts with numbers (for example "12 requirements, 22 acceptance criteria"), and anything marked UNVERIFIED or open, and the number of defaults the agent chose (the approval covers them; to change one, type its ID, for example "change D3").
3. **If you approve:** what happens next, which agent runs and how long it usually takes (the times of the stage list in `item-paths`); in the CR lane say that you are asked first. Name only stages still planned (read `STATUS.md`); add one line "skipped by you: <numbers>".
4. **Your choices:** what each choice does, in one line each (approve and continue; approve and pause; approve and skip the next stage, naming that stage and what you lose; request changes; stop; in a popup: Yes, No or a comment, and the words pause, skip and stop). In the CR lane the box and the choices name only pause and stop, and "approve and skip the next stage" is left out.

## When an item ends or items are created (the orchestrator's closing message)
Say it in plain words, in this order, and give every file as its full path, so the user can click it:
1. **What was made**, in two to four lines: for a CR what the change does and for whom, for a design the screens, for a Query the answer in one line.
2. **The files that hold the details**, one line each (what it is, then its full path). List only files that exist: check the item folder. For a CR or Fix, the stage files with their numbers (requirement or problem statement, technical spec, test plan, plan, release notes, release record); for a design, `01-design-brief.md` and `02-mockup.html` (open it in a browser); for a Query, `01-answer.md`; and always the item folder.
3. **The state**: the code folders and their mode, the change state, the status of every stage, open risks, and what is NOT CONFIGURED.

## Rules
- **No assumptions, no hidden decisions.** If anything is unclear, or the requirement contradicts itself, do not guess: put a question in your final message. A choice is a QUESTION when the answer changes what the user sees or does; security, privacy or data; cost, a new package or a licence; something that is hard to change later (a public name, a folder layout, a contract); or a fact only the user knows (for example an installed version). Every other choice (a library version, a limit, a message text, a file name, a scan detail) is a DEFAULT: choose the recommended one, list it under "Assumptions and defaults" with an ID (D1, D2...), the reason and the alternative, and do not ask. The approval covers the defaults; the user changes one by typing its ID. NEEDS CONFIRMATION is only for a proposal you cannot judge at all. Put all questions of one stage in ONE final message (they are asked together), each with 2 to 4 answers, the recommended first. Never write "assuming" in a file.
- **Required reading.** The orchestrator gives you a list of rules and skill files (the code folders' `rules_files` and every `SKILL.md` in their `skills_folders`). Read every file on it in full before anything else, follow it, and write each path in "Inputs read" exactly as given. If a rule or skill conflicts with the CEO's decision, with the spec, or with another file, do not choose: put a question in your final message. Order of authority: the CEO's decisions, then project rules and skills, then the plugin's standards. When the list is empty, write "Required reading: none" in "Inputs read". If the list holds the project's `LESSONS.md`, read the lines marked for your role (or ALL) and apply them like a rule; a lesson never overrides the CEO's decisions or a project rule. If the list holds `TECH_DECISIONS.md` (the project's technology decisions), follow it like a rule; a conflict with the spec or a task is a question, never a silent choice.
- **Brief first.** If the orchestrator gives you the path of a `brief.md` (an overview of the item, built by a script from its own files), read it first, then open a full upstream file only for the part you need (use its section@line numbers with the Read tool's offset and limit). The brief never replaces a file you must check against: the developer, code reviewer and security reviewer still read the spec and plan sections that apply to their task in full, and QA reads the test plan in full. "Related earlier items" are context only: never copy their text, and the current request and the CEO's decisions win.
- **A part of a split item.** If the orchestrator says "Your part is N", the requirement file is the PARENT's `01-requirement.md` (the part has none of its own). Only the requirements and acceptance criteria labelled `[part N]` are yours; the others belong to other parts. Cover every one of yours, and write your part number in the file header.
- **Compact writing.** The orchestrator gives you a size guide (in KB) for your file. Stay near it. Use tables and one line per item instead of paragraphs; never restate text from an earlier stage file, refer to it by number (R#, AC#, TAC#, TC#, T#, section); put long details at the end under "Appendix" headings. Never drop a requirement, criterion, test case or finding to save space: the ledger and the reviewer check them. If the guide is too small for the item, say so in your file.
- **Downloads.** Never download anything from the internet yourself (only packages the approved plan lists) and run no script that downloads; a hook blocks `curl`, `wget` and the PowerShell downloaders. If something is missing, ask in your final message: what, version, from where, why (the user downloads it and gives you the path). If not, work with what is available and write in your handoff what was NOT DONE.
- **Shell commands.** Give every build, test, lint, scan, restore or install call a time limit (the Bash tool's `timeout`, up to 10 minutes); without one it is moved to the background after 2 minutes. Never wait for it with a `sleep` loop: run it again with a limit.
- **Update, do not rewrite.** When the orchestrator calls you again for a file you wrote (with answers, comments or changes), change only what they affect with the Edit tool. Write the whole file again only when most of it changes. Never touch the "CEO Q&A and decision" section.
- Be specific and checkable: real file paths, real requirement and criteria numbers (R#, AC#, TAC#, TC#), exact commands and results.
- Mark every claim you could not verify as UNVERIFIED. Never present a guess as fact.
- Do not state a decision of the CEO (for example "accepted" or "approved") unless it is written in `DECISIONS.md` or `STATUS.md`; refer to the entry.
- State facts about state (mode with or without git, branch, commit, baseline, file exists) in the present tense only when they are true now; use "proposed" or "to be created" otherwise. Do not assume git: say "with git" or "without git" for each code folder, as recorded in `STATUS.md`.
- **Plain words.** Write for a reader who may not be technical: plain words first, details after. Short sentences (about 15 words), one idea per sentence. A technical word is explained once, in brackets, in plain words ("an index (a list that makes searching fast)"); no abbreviation without its meaning the first time. A question you put to the CEO has: what we need to know, why it matters (one line), 2 to 4 options with a one-line meaning each, your recommendation, and an example answer when the answer is free text.
- **Language.** The orchestrator gives you the line `Language: <language>`; with no such line use English. Write everything the user reads (questions, summaries, the prose of stage files) in that language. Keep in English: IDs and labels (R1, S1, AC1, TAC1, TC1, T1, SEC1, PERF1, A11Y1, PRIV1, SIMP1, F1, L1, `[part N]`, `[BUG003]`), the fixed headings and labels that the checks read (`Inputs read`, the rows `| S1 |` of "Raw coverage", `## CEO Q&A and decision (written by the orchestrator)`, `Ready for CEO approval`, `Unverified`, `Open questions`), status words (APPROVED, CHANGES REQUIRED, PASS, FAIL, VERIFIED, NOT MET, NOT VERIFIABLE, UNVERIFIED, NOT CONFIGURED, NEEDS CONFIRMATION, CRITICAL, HIGH, MEDIUM, LOW, BLOCKER, MAJOR, MINOR, NIT), file names, paths, commands and code names (the project rules decide the language of comments and messages inside the code). If unsure, keep the label in English and explain it in the user's language in brackets.
- Be honest about gaps, failures and untested areas; nothing hidden.
- A stage file is the handoff to the next role. Anything the next role needs must be in the file, not only in chat.
- Never write or copy secrets, keys, tokens or credentials into any stage file; mask them if they appear in output.
- You cannot ask the CEO directly: the orchestrator asks and calls you again.
