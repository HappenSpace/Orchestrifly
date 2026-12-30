<h1 align="center"><img src="assets/brand.jpg" alt="Orchestrifly" width="100%"></h1>

<p align="center">
  <a href="#quick-start"><b><ins>Quick start</ins></b></a> ·
  <a href="docs/USER-GUIDE.md"><b><ins>User guide</ins></b></a> ·
  <a href="docs/CONNECTORS.md"><b><ins>Connectors</ins></b></a> ·
  <a href="https://github.com/HappenSpace/Orchestrifly/discussions"><b><ins>Discussions</ins></b></a> ·
  <a href="CHANGELOG.md"><b><ins>Changelog</ins></b></a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
  <a href="https://github.com/HappenSpace/Orchestrifly"><img src="https://img.shields.io/github/stars/HappenSpace/Orchestrifly?label=stars&color=blue" alt="GitHub stars"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/status-beta-orange" alt="Status: beta"></a>
  <a href="docs/USER-GUIDE.md"><img src="https://img.shields.io/badge/Claude%20Code-plugin-5865F2" alt="Claude Code plugin"></a>
</p>

> **Beta.** Orchestrifly uses AI and can make mistakes. Please review the results and keep your code in version control. Your project files are processed by Claude, as in any Claude Code session.

## What it is
Orchestrifly (say: OR-kes-tri-fly) is an agent team for Claude Code. You describe a change, a bug or a question, and the team takes it from request to release: a Business Analyst, a Team Lead, a Senior Developer, a Code Reviewer, a Security Reviewer, a QA Engineer and a Release engineer. You decide; the team does the work and reports back.

![The seven stages: Plan, Design, Development, Build and gates, Review, Test and Deploy. Problems go back to the developer.](docs/images/flow-stages.svg)

It is for everybody in a software team: product managers, analysts, designers, developers, testers, support, and people who do everything alone.

**Pick up right where you left off.** Orchestrifly saves the important parts of your work as files in your `Orchestrifly` folder: the request, the decisions, the plan and the progress of each item. Open a new chat or come back later, choose the item, and the team reads its files and continues from the last saved stage.

## Install
You need Claude Code and [Node.js](https://nodejs.org). In a terminal:

    claude plugin marketplace add HappenSpace/Orchestrifly
    claude plugin install orchestrifly@happenspace

Then start a new chat.

- Update: `claude plugin marketplace update happenspace`, then `claude plugin update orchestrifly@happenspace`
- Uninstall: `claude plugin uninstall orchestrifly@happenspace`, then `claude plugin marketplace remove happenspace`. Your `Orchestrifly` folder with the documents stays; delete it yourself when you no longer need it.

## Quick start
1. Open your project folder and run `/orchestrifly:init`. It asks a few questions and creates a folder called `Orchestrifly` for its documents.
2. Run `/orchestrifly:work-item`, or just say in the chat what you want.
3. Read each document, then approve it, ask for changes or pause. Or choose Auto, and the stages run one after another.

`/orchestrifly:help` answers your questions about the plugin.

## Lanes
Each type of work takes its own route, called a lane.

| Item type | Lane | In short |
|:--|:--|:--|
| CR (change or new feature) | CR lane | The full flow, starting with the Business Analyst. A small, clear change can take the shorter Express path. |
| Bug, Defect | Fix lane | The Team Lead describes the problem first, then it is fixed, built, reviewed and tested. |
| Query | Query lane | The team looks into your code or data and gives you an answer with evidence. |
| Ad-Hoc | Ad-Hoc lane | The team investigates first and tells you whether the request is an operation or needs a code change. |
| Discussion | Discuss lane | You talk an idea through with the plugin. It keeps the decisions and can turn them into requests. |
| Test | Test lane | QA writes and runs the tests that earlier items left for later. |
| UI design | UI design (`new ui`) | You describe the screens you need. The designer asks questions, then writes a design brief and an HTML mock-up. |
| PR review | `review <PR URL>` | One line reviews a pull request from GitHub, Azure DevOps, GitLab or another git host, with a security review if you want one. |
| Security Assessment | Security assessment (`security`) | A security agent looks at your project, or the areas you choose, from an attacker's point of view. You get a report with findings and suggested fixes. |

## Shortcuts
Type them after `/orchestrifly:work-item`. `Demo1` is the name of your project.

| Type&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | What it does &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; |
|:--|:--|
| `Demo1 new bug` | Starts a new item (`cr`, `bug`, `defect`, `query`, `adhoc`, `ui`) |
| `Demo1 new requirement` | Writes only the requirement |
| `Demo1 CR014` | Continues an item |
| `Demo1 CR014 develop` | Runs one stage of an item |
| `review <PR URL>` | Reviews a pull request |
| `Demo1 CR014 handover` | Prepares the item for a colleague |
| `help` | Lists all shortcuts |

## More
- **Auto or Manual**, per item. You can switch at any time.
- **Alone or in a team.** Each person can run only their own part and hand the item over.
- **Your own lanes.** Save the stages you often use as a lane.
- **Your project's rules.** The team can learn the rules and patterns of your code and follow them.
- **Connectors.** Start an item from your own Azure DevOps or Jira Cloud work items: see [Connectors](docs/CONNECTORS.md).

Everything is explained in the [user guide](docs/USER-GUIDE.md).

## Questions and contributions
Questions and ideas: [Discussions](https://github.com/HappenSpace/Orchestrifly/discussions). Problems and changes: see [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: see [SECURITY.md](SECURITY.md).

## License
Orchestrifly is available under the [MIT license](LICENSE).
