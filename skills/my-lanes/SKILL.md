---
name: my-lanes
user-invocable: false
description: >-
  My lanes: a way of working that the user names and saves for a project, made only from the stages and agents that exist (for example only the requirement and the test cases). Making, changing and removing one, and running an item in it. Load it for the shortcut `new lane`, for `new <name or prefix of a saved lane>`, and for an item whose STATUS.md has a line "My lane".
---

# My lanes
Custom is a choice for one item; a lane of the user is saved and used again. It adds no agent and no stage, and it takes no check or approval away. The script `lanes.js` (in the `workspace-guide` folder, run with `node`) decides what can work and keeps the lanes in `work-items/my-lanes.json`; never write that file yourself.

## Make one (`new lane`)
1. Ask in one box: **What do you want to call it?** (free text; two examples as choices: "Requirement and test cases", "Small support fix") and **How does it start?** **With a requirement, like a CR (Recommended) / With a problem, like a Bug / With a question, like a Query**. These are the kinds `change`, `problem` and `question`.
2. A question has only the answer: go to step 4. Otherwise show the stage list of `item-paths` and ask, as its Custom choice does, two multi-select questions with all seven stages. Plan is always in; say so.
3. The prefix: suggest 3 letters from the name (`SUP`): **Use <prefix> (Recommended) / Another one**.
4. Run `lanes.js check "<work-items folder>" --name ... --prefix ... --kind ... --stages plan,...`. Refused: say why in plain words and ask only for what has to change. Show the lane in one line per stage, and each `warnings` line as "Without <stage>: <what is lost>".
5. **Save this lane (Recommended) / Change it / Cancel.** Yes: the same with `save`. Say: "Start it with `/orchestrifly:work-item new <name>`." Its folder comes with its first item.

**Change or remove.** `new lane` with the name of a saved lane, or the user's words: show it, then **Change its stages / Remove it / Leave it**. Change: steps 2 to 5 with `save --replace` (the prefix stays; items that run already keep their stages). Remove: `lanes.js remove`; the items and folders stay.

## Run an item in it (`new <name or prefix>`)
In the list of new work the saved lanes stand after the types, by name. `lanes.js get` gives everything below.
1. Start the item as in `item-start`, "2. Start a new item", with the lane's `folder` as the type and its `prefix`. In `STATUS.md` write `Type: <name>`, `Lane: <runsLike>`, `- My lane: <name>`, `Start: my lane`, and the rows of that lane (`status-file`).
2. Write the `rows`: `skipped` as `skipped by CEO (not in the lane <name>)`, `owed` as in `test-lane` (`tests-owed.js add` after the development), `notStarted` as `not started`. Record the choice once in `DECISIONS.md` with the lane's warnings.
3. There is no start choice. Ask Auto or Manual only when more than one stage will run. Then run the stages in their order, each exactly as in the lane it `runsLike` (`item-paths`, `item-lanes`, the stage skills): the same agents, questions, checks, approvals, loops and stops. The size, the Express path and TOO BIG work as always. When the item touches login, secrets, data access or encryption and the lane has no review, ask the question of "Custom skip", "Sensitive area".
4. `test` without development: only `write-cases` of `test-lane`.
5. After the last stage of the lane the item is `done`, with the closing message of `handoff-format`. Stages that are `not started` may be run later by anybody (`<item> <stage>`), or the item is handed over (skill `handover`): then set it `handed over` instead.
A person who runs only a part (skill `handover`) and starts an own lane runs the stages of that lane.
