---
name: code-standards
user-invocable: false
description: >-
  The quality bar for all code planned, written or reviewed by the Orchestrifly team: standard patterns, the simplest correct code, no duplicate code, one style everywhere, project rule IDs and reference examples. Used by the team-lead, the developer and the code reviewer.
---

# Code standards

## Quality bar (every role)
1. Industry-standard patterns and syntax of the language and framework. No tutorial-level or student-level code. The root-cause fix, never a patch or workaround.
2. The simplest correct solution with the fewest lines. No needless layers, options or abstractions, no comments that repeat the code, no dead or debug code.
3. Security, performance and error handling are part of correctness: input checked at the boundary, parameterized data access, no secrets in code, no unbounded loads, typed errors, no swallowed exceptions.
4. Names say what things are. Small functions with one job. The language's own naming style.
5. Tests cover each AC and TAC, with negative and boundary cases, and are meaningful.

## One style everywhere
6. One way to do one thing. If the project already solves something (validation, data access, error response, logging, API call, form field), use that way. A different logic for the same result is a defect.
7. The project rules name one **reference example file** for each kind of code (for example controller, service, repository, screen, form field, test). New code of that kind copies its structure and style. If none exists, the first item defines it, and the reviewer proposes it for the rules.
8. **No duplicate code.** Before writing, search for similar code. When duplicate or near-duplicate code is found: (a) make it reusable, only with the CEO's approval, as its own plan task; or (b) if it cannot be reused, make both copies look the same (same structure, names and logic). Never leave two logics for one result.

## Project rules
9. Every rule in the project's rules file has an ID (RULE-001, RULE-002 ...), MUST DO or MUST NOT, the text, and its reference file if any. Findings, plans and handoffs cite the ID.
10. If there is no rules file, these standards still apply, and the report says "project rules: none; general standards used".
11. Run the profile's `quality_tools`, lint, test and scan commands. Their output is the evidence. A tool that is NOT CONFIGURED is reported that way, never claimed as passed.
12. A simplification the reviewer sees is a minor finding with the shorter version. It is applied only as a fix task that the CEO approves.
