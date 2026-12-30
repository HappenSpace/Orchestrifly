---
name: artifacts
user-invocable: false
description: Publishes a readable private page (an artifact) for the requirement, the design and plan, the UX mock-up and the release notes, only when the user asks for one or says yes at the start of a shortcut for that stage, in the background, without code. Load it when the user asks for a page, or when such a shortcut's stage is done and its question got a yes.
---

# Artifacts for the stages people read

**Only when asked for.** A normal run makes no page and asks nothing. A page is made in two cases only: (1) the user asks for it in the chat ("make an artifact of the requirement"): start the helper for that stage; (2) a shortcut whose stage makes a page asked at its start and got a yes (skill `shortcuts`): start the helper when that stage is done. Write `Artifact: <stage> yes` in `STATUS.md` for case 2. If the artifact tools (`mcp__claude-artifacts__*`) are missing, say in one line that artifacts are not available and go on.
The shortcut's question names the cost: artifacts use extra tokens and some extra time.

**Which stages.** Only the requirement (`01`), the design and plan (`02`), the UX mock-up (the HTML file of the design path) and the release notes with the record (`07`, `08`). No other stage, and never a Query answer.

**In the background.** When the stage's checks pass and its summary is shown, start ONE helper with the Agent tool, `run_in_background: true`, agent `general-purpose`, and go on to the next stage at once; never wait for it. Give the helper: the stage file path, the item number and stage, the rules below, and the slug saved earlier for this item and stage, if any. It reads the stage file, finds the look ("The look"), builds the page, publishes it (calls `guide` with `intent` first, then topic `pages`), and returns the link, the slug and which look it used in one line. When it returns, tell the user the link in one line and write "Artifact: <slug>" under the stage in `STATUS.md`. A failed helper is reported in one line and never stops the item. A new version of the same artifact replaces the old one (publish a new version of the same artifact, never a second one).

**What goes in the page.** Plain words for a non-technical reader: what is asked and why, what will change, the screens and flows, the acceptance criteria, the risks, the decisions and the open questions, the size, and the task list as a short list of what each task achieves. Start with a short summary box. For the mock-up page, use the mock-up's own HTML.
**The look.** The user's or the company's own style always comes first; the plugin's look is only the default when there is none, and it never replaces, edits or competes with theirs. The helper looks, in this order, and uses the first it finds:
1. **The user's words** about the look, for this item or this chat.
2. **Their own template or design:** an artifact type or template the artifact server offers for this account (the `intent` answer of `guide`, or `list_types`), a design system or page style named in a `CLAUDE.md` the session loaded, or a skill or plugin the company installed for pages or design (it is in the session's list of skills). Follow it as it says; only "What never goes in" below still applies.
3. **Otherwise, the plugin's plain look**, the same for every page:
   - Light only: a white page, near-black text (`#1f2328`), grey secondary text (`#59636e`), thin grey lines (`#e1e4e8`) and very light grey panels (`#f6f8fa`).
   - One muted accent (`#3b5b7d`), for links only. No coloured blocks, bands, gradients, shadows or filled badges.
   - Labels such as a verdict or a severity are words in an outlined grey label; only BLOCKER and CRITICAL get red text (`#b42318`), never a red fill.
   - Numbers as a small table or simple grey bars (`#c9d1d9`, `#8c9aab`), never a colourful chart.
   - The system font (`-apple-system, "Segoe UI", system-ui, Roboto, Helvetica, Arial, sans-serif`); no downloaded fonts. Body 16px, lines under about 70 characters, headings in plain weight 600.
   - It reads well on a phone and prints cleanly.
Say in the result line which look was used ("the company's template <name>" or "the plugin's plain look"), and use the same one for every page of the item.

**What never goes in:** source code, code blocks, diffs, file or class names from the code, commands, connection strings, secrets, tokens, absolute paths, user names and e-mail addresses. If a sentence needs code to make sense, say it in words.
The page starts private to the user. Never share it or change who can see it: the user does that.
