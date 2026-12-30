---
name: front-door
user-invocable: false
description: >-
  Use when the user's message in a chat looks like software work that needs the full development cycle: a bug (something is broken), a defect (it differs from what was agreed), a change request or new feature, or a question that needs investigation with evidence from the code or data. It decides between normal chat and the Orchestrifly team, asks the user ONCE (Yes as the detected type / Yes but another type / No, just chat), and only after a yes saves the user's words as an inbox request and starts the normal work-item flow. Never use it for normal chat, explanations, advice or wording; never save or start anything before a yes.
---

# Front door: from a chat message to the Orchestrifly team
The SessionStart hook tells you to load this skill when a message looks like software work. Read the user's message, decide,
ask once, and act only on the answer. Speak the user's language, in plain words (see `workspace-guide`).

## 1. Chat, or work for the team?
| Type | Signals | Example |
|---|---|---|
| **Bug** | something does not work: an error, a crash, a wrong result, "not working" | "Login shows a blank page after I click the button" |
| **Defect** | it works differently from what was agreed or delivered earlier | "The export should have 5 columns as we agreed, it has 4" |
| **CR** (change request) | add, change or remove a feature or screen, improve something, a new project | "Add a CSV export to the invoice list" |
| **Query** | a question whose answer needs evidence from the code or data and should be recorded | "Why does signup answer 409 for new emails? Check the code" |
| **Discussion** | the user wants to think something through before building: "what if", "should we", "how should we", "I'm thinking about", options and trade-offs | "Should we move login to a separate service? Let us think it through" |
| **Security Assessment** | find security holes in a project, an attack happened, or a security team's report to find in the code | "We were hacked: find the gaps in the portal" |
| **CR, UI design** | the user wants a design only: screens, layout, look and feel, a mock-up, no code; saved as a CR whose title starts with "UI - " and whose request says `Path: design` | "Design the dashboard screens, I will build them later" |
A Discussion, a design path or a Security Assessment changes no code (after a yes load the skill `discuss` or `design`, or `hacker-lane`). Everything else is **normal chat**: concepts, advice, opinions, wording, a quick explanation, a one-line answer. Answer it as
usual and say nothing about the team. A tiny edit that would change code is a CR: ask (the Express path keeps it cheap).
**Do not propose** for: a slash command, an answer to a question you asked, a message that belongs to an item that is
running right now (follow the work-item flow instead), a thank-you or a short follow-up, a request the user already
declined, or when the user said "just chat from now on".

## 2. Ask once, never start before the answer
Use AskUserQuestion, in the user's language, one question:
"This looks like a <bug / defect / change request / question to investigate>: <one line in the user's own words>. Shall I
hand it to the Orchestrifly team? They plan it, build it, check it and ask for your approval at each step."
- **Yes, run it as a <Type> (Recommended)**: "I save your request in the inbox and start. You can pause or stop at any step."
- **Yes, but as another type**: then ask which: Bug (something is broken) / Defect (it differs from what was agreed) /
  Change request (something new or different) / Question (something to find out).
- **No, just help me here in chat**: "Nothing is saved."
If you are really not sure whether it needs the team, do not guess a type: offer only "Yes, hand it to the team" and "No,
just help me here in chat", and ask for the type after a yes.

## 3. After a yes
1. Load the skill `orchestrifly:work-item` and follow its Start steps (find the workspace, **choose the project, never
   assumed**: if the working folder is inside one project, propose it; ask only if it is unclear).
2. Write the request. Folder `<work-items>/_inbox/<Type>/INB<nnn>-<name>/` (number: `inbox-number.js next`, see `item-folder`) and file `request.md`: first line `# <title>` (a short
   title of at most 8 words in the user's own words and language, no project name), a blank line, then the user's words
   for this request **verbatim** (every message that belongs to it, in order; do not rewrite or shorten them). `<name>` is
   the title as a lowercase slug of letters, digits and hyphens (at most 50 characters; add `-2` if the folder exists; if the
   title has no usable letters use `request-<date>-<time>`). Type folders: Bug, Defect, CR, Query, Security.
3. A picture or file pasted in the chat cannot be handed to the team as it is. Say so in plain words and ask for the file
   path (or ask the user to drop it into `<name>/attachments/`), then copy it there with a copy command. Never say you
   saw a picture that you did not save.
4. Continue the work-item command at "Start a new item" for exactly this request (do not ask which item again; the type
   decides the lane: CR, Fix for Bug and Defect, Query, Discuss). A new project from scratch is a CR; first the technology decisions if the project has none (skill `tech-architect`), then the BA asks what is needed.

**Register first.** If the session says no project is registered, or the folder to change is not a registered project (see
"Registered or not" in `workspace-guide`), do not start the work: explain in plain words that unregistered folders are not
tracked by Orchestrifly and the guard blocks edits there, and offer to register it (or open a session in a registered project)
before the request is saved. A new project from scratch: register an empty project first, then `tech-architect`, then the CR.

## 4. After a no, and the controls
Help in chat as normal and do not mention the team again for that request. "Just chat from now on" (or similar) stops all
proposals for this session. If the user wants them gone for good ("never ask again"), offer to set `"front_door": "off"` in
`Orchestrifly/workspace.json` (show the change first; edit only after the yes). `"front_door": "ask"` is the default.

## Never
Save, start or run anything before a yes. Ask more than once for the same request. Decide the type silently when unsure.
Put the user's words anywhere but the request file. Use this skill for normal chat.
