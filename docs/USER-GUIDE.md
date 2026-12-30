# Orchestrifly user guide (beta)

**Stuck while working?** Type `/orchestrifly:help` and ask in your own words. It answers from this guide.

1. [Set up](#1-set-up)
2. [Your first item](#2-your-first-item)
3. [Item types](#3-item-types)
4. [The stages](#4-the-stages)
5. [Auto or Manual](#5-auto-or-manual)
6. [Approve, pause, resume, go back](#6-approve-pause-resume-go-back)
7. [The files of an item](#7-the-files-of-an-item)
8. [Your project's rules](#8-your-projects-rules)
9. [Working in a team](#9-working-in-a-team)
10. [My lanes](#10-my-lanes)
11. [Review a pull request](#11-review-a-pull-request)
12. [Security assessment](#12-security-assessment)
13. [Shortcuts](#13-shortcuts)
14. [Problems and answers](#14-problems-and-answers)

## 1. Set up
Install the plugin as the [README](../README.md#install) says and start a new chat. Then:

1. Open your project folder and run `/orchestrifly:init`.
2. Answer the questions: where to keep the `Orchestrifly` folder, a notice about your files and Claude, your role, and for each project its name and code folders. **Not sure? Choose the answer marked (Recommended).**
3. Look at the files it shows you and approve them.
4. Start a new chat once, so Claude loads the new project information.

Run `/orchestrifly:init` again to add a project or a code folder, or to check the setup.

**Your role.** You see your own work first. Type "change my role" to change it.

| You are | You see first &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|
| PM, BA, Product Owner | Write a requirement, report a bug, talk an idea through |
| Designer | Design a screen |
| Developer | Start or continue an item |
| Team Lead | Review an item or a pull request |
| Tester | The tests of an item, tests left for later |
| Support, operations | Report a problem, ask a question, a one-off request |

**No code on your computer?** Choose "No, or I do not know". You can still write requirements, report problems and design screens.

**Azure DevOps or Jira?** Type `connect` at the item list. See [Connectors](CONNECTORS.md).

## 2. Your first item
1. Run `/orchestrifly:work-item`, or say in the chat what you want.
2. Choose the project and the item type (section 3), and describe what you want in your own words and language.
3. The plugin shows your request. Check that it is complete, then say yes.
4. Choose how it runs: Standard, Quick or Custom (section 4), then Auto or Manual (section 5).
5. Read each document and approve it, or ask for changes. In the documents you may see the word "CEO": it means you.
6. At the end you get release notes with the files to commit and a commit message. Test the result, then commit, push and merge yourself.

## 3. Item types
![How work flows: think first or bring your own request, the _inbox, the types that build, and the types that only give an answer or a check](images/flow-types.svg)

| You want | Choose | What happens |
|:--|:--|:--|
| A new feature or a change | **CR** | All stages. A small, clear change takes the shorter **Express** path: a short design, one review and short notes. |
| Only the requirement | **CR**, shortcut `new requirement` | The Business Analyst asks its questions and writes the requirement. Somebody can go on with the design later. |
| Something is broken | **Bug** | The Team Lead describes the problem, then it is fixed. |
| It works, but not as agreed | **Defect** | Same as a Bug. |
| An answer from the code or data | **Query** | The team investigates and answers. |
| You are not sure what it is | **Ad-Hoc** | The team investigates first and tells you what it needs. |
| To talk an idea through | **Discussion** | The plugin writes down the decisions and can turn them into requests. |
| Only the screens | **CR, UI design** (mock-up only; shortcut `new ui`) | The designer asks questions, then writes a design brief and an HTML mock-up. |
| The tests that items left for later | **Test** (TST) | QA writes and runs them. |
| Your project checked for security gaps | **Security Assessment** (PEN) | See section 12. |
| A pull request reviewed | **PR review** (PRR) | See section 11. |

## 4. The stages
![The seven stages: Plan, Design, Development, Build and gates, Review, Test and Deploy. Problems go back to the developer.](images/flow-stages.svg)

| # | Stage | Who | What you get |
|:--|:--|:--|:--|
| 1 | Plan | Business Analyst | The requirement, with acceptance criteria. For a big or unclear item also a feasibility study. |
| 2 | Design | Team Lead | One document: the design, the size and the task list. |
| 3 | Development | Senior Developer | The code, and a report of what was built, file by file. |
| 4 | Build and gates | a script, or you | The result of your build, tests and lint. |
| 5 | Review | Code Reviewer and Security Reviewer | Two reviews, made at the same time. |
| 6 | Test | QA Engineer | Test cases, test code and the results. |
| 7 | Deploy | Release engineer, then you | Release notes, a commit message and a deploy plan. |

When a stage finds a problem, the work goes back to the developer.

**Paths: Standard, Quick or Custom.** You choose after you confirm the request:

| Path | What runs | Choose it when |
|:--|:--|:--|
| **Standard** (recommended) | All seven stages | most items |
| **Quick** | Only Plan, Design and Development. The tests are left for later. | you build, review and test the code yourself |
| **Custom** | The stages you tick | you want something else |

Leaving out a review is your decision. For login, permissions, money or personal data, please keep the Review stage.

**Build and gates: you choose who builds and tests.**
- **The plugin runs it:** it runs the commands of your project profile.
- **I build and test myself:** you answer **Passed** or **Failed** and paste the error.
- **Skip it.**

You can save your usual choice for the project.

**The tests** can be written in the item, or left for later: type `Demo1 test` when you want them.

**After Deploy** tell the plugin how it went: `Demo1 CR014 deployed`. `Demo1 followups` shows what is still open.

**When something breaks later, in production.** Type `Demo1 incident`. The plugin writes a Bug or a Defect that is linked to the item it came from.

## 5. Auto or Manual
- **Auto:** the stages run one after another. It comes back to you when it has a question or a problem.
- **Manual:** it asks you before and after each stage.

Type `auto` or `manual` at any time to switch. The change starts with the next stage.

If you want to walk away during Auto, start the chat in a Claude Code permission mode that does not ask for every step, and understand what that mode allows.

**Add your own details.** Type `note: <stage>: <your text>`, for example `note: tests: also test an empty list`. Without a stage, the note goes to the next one.

**A readable page (artifact).** You can get a private page of the requirement, the design, the mock-up or the release notes, for people who do not read the files. **A normal run makes no page and asks nothing about it.** Type, for example, "make an artifact of the requirement". Some shortcuts ask you at the start.

## 6. Approve, pause, resume, go back
- **Approve.** Read the document first. You can approve, approve and pause, ask for changes, or stop.
- **Pause.** Type `pause`. You get one line to paste into a new chat. A new chat also costs less than a long one.
- **Resume.** Run `/orchestrifly:work-item` and choose the item, or type `Demo1 CR014`.
- **Skip a stage.** Say "skip to development", or leave the stage out at the start.
- **Go back.** With git, the item has its own branch: review it, merge it or delete it. Without git, say "revert this item" to use the copies the plugin made.
- **Two items at once.** Use two chats, and items that do not change the same files.

## 7. The files of an item
Each item has a folder: `Orchestrifly/projects/<Project>/work-items/_items/<Type>/<Number>-<Title>/`. New requests wait in `_inbox/<Type>/`.

| File | What it is |
|:--|:--|
| `source/request.md`, `attachments/` | Your request |
| `01-requirement.md` | The requirement (a Bug: the problem; a Query: `01-answer.md`) |
| `02-design-and-plan.md` | The design and the task list |
| `03a-progress-log.md`, `04-dev-handoff.md` | The progress, and what was built |
| `04a-build-gate.md` | The build and test result |
| `04b-code-review.md`, `04d-security-review.md` | The reviews |
| `05-test-plan.md`, `06-test-report.md` | The test cases and results |
| `07-release-notes.md`, `08-release-record.md` | The release |
| `STATUS.md`, `DECISIONS.md` | Where the item stands, and every question and answer |

Please do not edit these files or the project profile by hand. Ask the plugin to change them.

## 8. Your project's rules
**Understand your project (skills and rules).** `Demo1 understand` reads your code and drafts rules and skills that the team then follows. You choose which ones to add to your code folder, and commit them yourself. Run it again later to update them. For one folder type `Demo1 understand api`.

**A new project without code.** The plugin asks about the technology in plain words (screens, server, database, login, hosting and more) and writes your choices in `TECH_DECISIONS.md`. `Demo1 architect` reviews them later.

**REVIEW.md, your team's review checklist.** Put a short file `REVIEW.md` at the top of a code folder, for example with "every API checks the tenant". The reviewers go through its points. "Understand" can draft one for you.

**Build and test commands** are in the project profile. Ask the plugin to add or change one. It shows you the commands and asks before it runs them for the first time.

## 9. Working in a team
**Working in a team.** Each person can run only their own part and hand the item to the next one. At setup, choose which part is yours.

![Working in a team: each person takes work from the inbox, runs their own part and sends the result to the next person](images/flow-team.svg)

| Person | Runs | Usually sends it to &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|:--|
| PM, BA | Plan | Designer, Team Lead or developer |
| Designer | The UI design | Team Lead or developer |
| Team Lead | Design, later Review | Developer, then tester |
| Developer | Development, Build | Team Lead |
| Tester | Test | Release person, or back to the developer |
| Release person | Deploy | |

- **Send:** `Demo1 CR001 handover`. You get a folder with the documents and a cover page. Look at the files, then send the folder yourself, for example by e-mail or a shared drive. The code is not in it; share it the way your team does.
- **Take in:** `Demo1 handover`, then give the folder, a zip or a single file. It becomes an item on your computer, shown as "CR007 (from CR001)".
- **A newer version** joins the item you already have. You see what changed first.

## 10. My lanes
**My lanes.** Save the stages you often use: type `Demo1 new lane`, give it a name and a prefix, choose how it starts and tick the stages. Start it with `Demo1 new <name>`.

| Example | Stages &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|
| Requirement and test cases | Plan, Test (only the cases) |
| Small support fix | Plan, Development, Build and gates |
| Design only | Plan, Design |

## 11. Review a pull request
**Review a pull request.** Type `/orchestrifly:work-item review <PR URL>`.
- It works with GitHub, Azure DevOps and GitLab. For another site it asks for the two branch names and your local copy.
- Sign in first with `gh auth login`, `az login` or `glab auth login`.
- Choose the code review only, or the code review and the security review together (it costs more tokens).
- You get the findings in the chat and as files. Copy what you want to post on the pull request yourself.
- After new commits, type the same line again for the next round.

## 12. Security assessment
Type `Demo1 security`, or say "check my project for security gaps". Use it only for code that you own or may assess.
1. Choose what to check: everything, some areas, one folder, or a security report you already have.
2. Confirm the areas and their order. The team goes through them one by one, and asks before it goes on with a big area.
3. You get a report with the findings, their severity and the suggested fixes.
4. Choose which findings become Bugs or CRs. After the fixes, `Demo1 PEN001 retest` checks them again.

It looks at the code only, and it can miss things. It does not replace a penetration test.

## 13. Shortcuts
Type a shortcut after `/orchestrifly:work-item`. For example: `/orchestrifly:work-item Demo1 CR014`.

`Demo1` is the name of your project. Without it, the plugin asks which project you mean. `review <PR URL>` and `help` need no project.

**Start or continue**

| Type&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | What it does &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|
| (nothing) | Shows your items |
| `Demo1` | Chooses the project |
| `Demo1 CR014` | Continues an item |
| `Demo1 INB015` | Starts that inbox request |
| `Demo1 new bug` | Starts a new item: `cr`, `bug`, `defect`, `query`, `adhoc` or `ui` |
| `Demo1 new requirement` | Writes only the requirement |
| `Demo1 new lane` | Saves or changes your own lane |
| `help` | Shows the list of shortcuts |

**One stage of an item**

| Type&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | Stage | Needs first |
|:--|:--|:--|
| `Demo1 CR014 plan` | 1. Plan | the request |
| `Demo1 CR014 feasibility` | Only the feasibility study | the requirement |
| `Demo1 CR014 design` | 2. Design | the requirement |
| `Demo1 CR014 develop` | 3. Development | the design and plan |
| `Demo1 CR014 build` | 4. Build and gates | the development |
| `Demo1 CR014 review` | 5. Review | Build and gates |
| `Demo1 CR014 test` | 6. Test: the cases, or the test run | the requirement for the cases; the reviews for the run |
| `Demo1 CR014 deploy` | 7. Deploy | the reviews and the tests (or the tests left for later) |

If something is missing, the plugin asks: run it now, skip it on purpose, or stop.

**After a stage, and with other people**

| Type&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | What it does &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|
| `Demo1 CR014 results` | Reports your manual test results |
| `Demo1 CR014 deployed` | Reports how the deploy went |
| `Demo1 CR014 handover` | Prepares the item for the next person |
| `Demo1 handover` | Takes in work from another person |
| `review <PR URL>` | Reviews a pull request |

**The whole project**

| Type&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | What it does &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|
| `Demo1 discuss` | Talks an idea through |
| `Demo1 incident` | Reports a problem in production |
| `Demo1 followups` | Shows the open follow-ups |
| `Demo1 test` | Writes the tests that were left for later |
| `Demo1 security` | Checks the project for security gaps |
| `Demo1 PEN001 retest` | Checks the findings again after the fixes |
| `Demo1 architect` | Reviews the technology decisions |
| `Demo1 understand api` | Learns the rules of the code folder `api` |

## 14. Problems and answers
| Problem | What to do |
|:--|:--|
| The commands do not appear | Start a new chat. Check with `claude plugin list` that `orchestrifly` is enabled; if not, run `claude plugin enable orchestrifly@happenspace`. |
| "node is not recognized" | Install Node.js (LTS) from nodejs.org, or run `/orchestrifly:init` and let it help you. Then open a new terminal. |
| "not a registered Orchestrifly project" | Run `/orchestrifly:init` and choose "Add a project". |
| It cannot find the workspace | Run `/orchestrifly:init` in the folder that holds the `Orchestrifly` folder. |
| A command was stopped with a message | The message says why. If you want the command, run it in your own terminal. |
| A file "changed outside the plugin" | Look at the difference and say whether you want to keep it. |
| The gate says NOT CONFIGURED | Ask the plugin to add the command. |
| Auto stopped | Read the last message and answer it. |
| Auto keeps asking for permission | These are Claude Code's own questions. See section 5. |
| Azure DevOps or Jira | See [Connectors](CONNECTORS.md). |
| Something else | Ask in the [Discussions](https://github.com/HappenSpace/Orchestrifly/discussions). |

**Can I use my own language?** Yes, in the chat and in the documents.

**Can I use it without git?** Yes, but we recommend git.

**How do I use fewer tokens?** Pause after a stage and go on in a new chat, write clear requests, and use the shortcuts for single jobs.

**Can I use a workspace that somebody sent me?** Read its project profile first: it holds commands that run on your computer.

**How do I remove everything?** Uninstall the plugin as the [README](../README.md#install) says. Then delete, if you want, your `Orchestrifly` folder, `~/.claude/Orchestrifly/` and `~/.claude/Orchestrifly-registry.json`. The rules and skills in your code folders are part of your repository; keep or remove them there.
