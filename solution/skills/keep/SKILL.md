---
name: keep
description: Keep a decision, rule or lesson in DECISIONS.md with why, who and when; change, end or block one. Use when the user agrees something that should outlast this session ("from now on", "we decided", "don't … until …"), changes or ends an earlier decision, repeats a rule that was broken, or when a failure taught how the project really works.
argument-hint: "[the decision, in a line]"
---

# Keep the why

`DECISIONS.md` at the project root holds the decisions behind this project, one short entry each.
Everyone, developers and agents, reads it. Keep it short and true.

## When to keep something

- The user states a lasting decision or rule, even in passing: "let's stick with X because Y", "never …", "until the release…".
  Not: instructions that only concern the task in hand.
- The user changes or drops an earlier decision → replace or end it. Never keep both.
- The user repeats a rule that was broken → keep it again (it is marked "said again") and block the command that breaks it.
- A command failed and you found what works, or a setup step the project needs → keep it as a lesson.

Keep it straight away, without asking. People correct mistakes in the file when they see them.

## Commands (`ktw` is on PATH)

```bash
ktw add "<short title>" --decision "<one plain sentence>" [--why "<reason>"] --by "<who agreed>" [--about "<area>"] [--source "<where>"] [--ends "<condition>"] [--block "<command>"]
ktw add "<short title>" --decision "<what to do>" --why "<what failed>" --learned "a failed command" [--block "<failing command>"]
ktw replace "<old decision words>" "<new title>" --decision "..." --by "..."   # takes every flag add takes
ktw end "<decision words>" --reason "<why it no longer applies>"
ktw block "<decision words>" "<command>"        # a rule that keeps being broken becomes a hard stop
ktw edit "<decision words>" --decision "..."    # also --why, --about, --by, --ends, --title
ktw list    |    ktw show "<words>"    |    ktw check    |    ktw lint
```

## How to write an entry

Each entry is a short **title** and **one sentence** that says the decision.

- **Title**: a few words that name it, so people can find it and refer to it ("Attaching files", "Waitlist size").
- **Decision**: one sentence, written the way you would say it to a colleague. Full words, everyday grammar,
  no compressed shorthand, no stacked clauses. Say what to do, not how to code it.
  - Not: "A file can only be attached if it is already in that record or is the caller's own unsaved upload."
  - But: "A file can only be attached if it's already in that record or if the caller uploaded it and hasn't saved it yet."
  - If a sentence feels too long, the decision is probably two decisions, or it carries detail that will go stale.
- **Why**: only when a reason was actually given. A preference with no reason ("I like red buttons") is a fine
  decision without a why. Never invent a reason.

- **By**: who agreed it (a name, a role, or "the team"). Default is the git user.
- **About**: the area in a few plain words ("checkout page", "database migrations"). Leave it out if it applies everywhere.
  Never file paths or line numbers: they go stale when the code moves.
- **Ends when**: only for temporary decisions. Checked automatically for `branch \`name\` is merged`,
  `release \`2.0\` ships` and dates. Anything else: run `ktw end` when it happens.
- **Block**: a command only, for a decision that has already been broken, or that must never happen.

## Keep the instructions clean

`ktw add` lists other decisions and CLAUDE.md lines about the same thing. If one is now outdated or says the same,
edit or delete it in place so there is one version only. Don't append a line that contradicts another.

Reply to the user in one line: what was kept, replaced or ended.
