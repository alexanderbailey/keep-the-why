---
name: distill
description: Turn meeting notes, a transcript summary or the text of a ticket or story into the few decisions worth keeping, with why, who and when, and drop the rest. Use when the user pastes notes or ticket text, or asks to distill, extract decisions, or "keep the why" from a discussion.
argument-hint: "[paste notes or ticket text, or give a file]"
---

# Distill: keep the decisions, drop the noise

The user gives you notes from a discussion, a transcript summary or the text of a ticket or story.
Plans, task lists and implementation detail go stale. Decisions and their reasons don't. Keep only those.

## 1. Find the decisions

A decision is something the group **agreed** that should still guide work later:
a direction, a trade-off, a constraint, a choice between options, a "not this, because…".

Not a decision, so leave it out:
- tasks, steps, estimates, acceptance-criteria wording, who does what this week;
- implementation guesses ("add a column to the orders table"), file names, line numbers;
- ideas raised but not agreed; open questions (mention them to the user, don't keep them).

For a ticket or story, separate three things: **the goal** (why it exists), **the decisions** (agreed constraints),
and **the noise** (suggested implementation). Keep the goal as the why of the decisions. Drop the noise:
an agent that follows it literally can miss the goal.

## 2. Write each one plainly

Each entry is a short **title** and **one sentence** that says the decision.

- **Title**: a few words that name it, so people can find it and refer to it.
- **Decision**: one sentence in plain English, as you would say it to a colleague. Everyday words, normal grammar,
  plain punctuation (commas and full stops, no dashes), and say who does what instead of packing conditions into
  dense noun phrases. Say what to do, not how to code it.
  If it won't fit in one clear sentence, it is probably two decisions, or it carries detail that will go stale.
- **Why**: only when a reason was actually given. A plain preference is a fine decision without one. Never invent a reason.

Then the rest of the entry:

- By: the people who agreed it, as named in the notes ("Priya (product), Sam"). If unclear: "the team".
- Source: where it came from, in generic words: "meeting notes 2026-12-02", "story text", "discussion summary".
  Never name the tool or product the text came from.
- About: the area in a few plain words ("checkout", "customer-facing wording"). No paths.
- Ends when: only if the notes say it is temporary: `branch \`name\` is merged`, `release \`2.0\` ships`, or a date.

## 3. Check against what is already kept

Run `ktw list` first, and read the project's instruction files (`CLAUDE.md`, and any in subfolders). For each decision:
- The same as one already kept: `ktw add` again; it marks it "said again" instead of duplicating.
- It changes one already kept: `ktw replace "<old>" "<new title>" --decision "..." --by "..." --source "..." --date ...`.
  `replace` takes every flag `add` takes; give them all, or the new entry gets today's date and the git user. The old one moves to history.
- It contradicts a line in an instruction file (the meeting ruled out a tool, a rule or a name that the file still
  tells Claude to use): edit that line in place, or delete it, so only one version remains. `ktw add` also lists
  lines that look related; check them.

## 4. Keep them

```bash
ktw add "When to charge the card" \
  --decision "We charge the card when the order ships, not when the customer checks out." \
  --why "Refunding orders that turned out to be out of stock was costing us card fees." \
  --by "Priya (product), Sam" --source "meeting notes 2026-12-02" --about "payments, checkout"

ktw add "Button colour" --decision "Buttons are red." --by "Dana (product)" --source "design review"
```

When the notes give the meeting date, add `--date 2026-12-02` so "Agreed by" carries the day it was agreed.

## 5. Report back briefly

One line per decision kept or replaced, one line for what was left out and why (not agreed, a task, an implementation guess),
then the open questions the notes left unanswered. No summary of the notes themselves, no repeating each decision's why.
