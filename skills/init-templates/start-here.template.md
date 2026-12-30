# Start here - Orchestrifly
Written by /orchestrifly:init on <date>. This page is for everyone, no technical knowledge needed.

## What is this?
Orchestrifly is a small team of AI helpers that works on your software one request at a time. A request is
called a **work item**. The helpers write down what is needed, plan it, build it, check it, test it and prepare
the notes. **You decide:** you approve each step, and you may stop or pause at any time.

## How to use it, in four steps
1. **Describe what you want.** Just tell it in the chat: if it looks like software work (a bug, a defect, a change
   or a question to investigate), the plugin asks you whether to hand it to the helpers (normal chat stays normal chat). Or save a request folder in the project's `_inbox` yourself (a
   `request.md` whose first line is the title, then what you want).
2. **Start the helpers:** type `/orchestrifly:work-item`. It asks which project and which work item.
3. **Answer and approve.** The helpers ask questions when something is unclear. After each step you choose:
   approve and continue, approve and pause, approve and skip the next step, or type your own answer (for example to ask for changes or to stop).
4. **Get your files.** The finished work is in your project folder. Test it, then commit it yourself.

## You can pause any time
Your progress is kept in your files. Next time you start, choose the project and the work item, and go on
where you left off. You can switch to another project or work item in the middle of a job.

## About the AI helpers
The helpers are an AI. An AI may answer a little differently each time, so the same request may be handled differently from one run to another, and a step may be worded in a way that is hard to follow. Please read what you are asked to approve, ask the helpers to explain anything that is unclear, and report it when something looks wrong, so it can be improved.

## Words you may see
- **Project:** one piece of software you are building, with its own folders and work items.
- **Work item:** one request, for example "add a signup page". Numbered like CR001.
- **Approve:** you checked the result and agree.
- **Code folder:** a folder inside your project that holds the software.
- **Git:** an optional tool that keeps the history of your files. Git is recommended,
  not required.

## Where things are
- Your projects: <list of project folders, filled in by init>
- Work items and settings: <Orchestrifly folder path>
- Technical reference for each project: `projects/<Project>/profile/project-runbook.md`

## If something goes wrong
Ask the helpers in plain words ("what happened?", "go back"). If a command was stopped, the message says why; you can run it in your own terminal. For the best result open VS Code in your project's code folder: the rules and skills of that project then load at the start. This plugin sends your project files to Claude, so check that your company allows it (setup asked you once). Work is tracked in registered projects: if you have a folder that is not registered yet, run /orchestrifly:init and choose "Add a project".

## Please use only your own workspace
Please use only a workspace that you created or have read. Please do not use a workspace folder that someone sent you without reading its profile, because the profile holds the commands that may run on your computer.
