# keep-the-why

A Claude Code plugin that keeps the **decisions** behind a project (with why, who and when) and drops the noise around them.

Teams agree a direction in a meeting. It turns into stories and tickets full of detail, agents follow the detail
literally, the reasons get lost, and when the plan changes the old version keeps coming back. keep-the-why keeps only
what should survive: the decisions and the reasons behind them, in one short file that people and agents both read.

[Live Demo](https://www.youtube.com/watch?v=uovJbjBx87s)

## Install

```
/plugin marketplace add alexanderbailey/keep-the-why
/plugin install keep-the-why@keep-the-why
```

Or try it on any project without installing: `./try-plugin ~/some-project`.

Needs Node (Claude Code already has it) and git. No other dependencies.

## What it writes, and where

| File | What | Who reads it |
|---|---|---|
| `DECISIONS.md` (project root) | One entry per active decision: a short title, the decision in one plain sentence, who agreed it and when, where it came from, and, when they apply, why, the area it's about, when it ends, what it replaced, any blocked command. | People, and Claude at the start of every session |
| `DECISIONS-HISTORY.md` (project root) | Decisions that ended or were replaced, with the date and reason. | People only. Never loaded into Claude's context |
| `<temp dir>/keep-the-why/` | Per-session bookkeeping: which decisions were already shown, recent failed commands. Not memory, never in the project. | The hooks |

It never writes to `CLAUDE.md` by itself. When a new decision contradicts or repeats a `CLAUDE.md` line, it points
Claude at that line (file and line number) so Claude edits it in place.

An entry looks like this:

```markdown
## Old checkout page
- Decision: Leave the old checkout page alone until the redesign is live.
- Why: Design is rebuilding it, so any change now gets thrown away.
- Agreed by: Priya (product), Sam, 2026-12-04
- Source: planning meeting notes
- About: checkout page
- Ends when: branch `redesign` is merged

## Button colour
- Decision: Buttons are red.
- Agreed by: Dana (product), 2026-12-05
- Source: design review
```

The title is a label to find and refer to a decision. The decision itself is one sentence, written the way you would
say it to a colleague, not compressed shorthand. "Why" is there only when a reason was given: a plain preference needs
none, and Claude is told never to invent one. Entries have length limits and may not contain file paths or line numbers,
which go stale as soon as the code moves. "About" names the area in plain words; Claude works out what that means in
the moment.

## What it does

| Job | How |
|---|---|
| Remember what was agreed, and why | When a message sounds like a decision ("from now on", "we agreed", "until…"), Claude is nudged to keep it with `ktw add`. If it doesn't, the Stop hook reminds it once. Every new session starts with one line per decision, and asking "why…" brings back the full entry. |
| Know when a decision stops applying | `Ends when` is checked at every session start and prompt: a merged branch, a release tag, a package.json version or CHANGELOG heading, or a date. Met decisions move to history by themselves. Stale instructions are flagged too: a command in `CLAUDE.md` whose script or make target is gone, or a path that was moved (with where it went, from git history). |
| Apply a decision only where it belongs | Decisions come back one line each, with their area. The full entry is shown when a prompt is about that area, or when Claude reads or edits a file in it, once per session. Nothing is shown for unrelated work. |
| Learn from what went wrong | A command that fails in a "this isn't how the project works" way (missing script, unknown command, module not found, service not running…), followed by a related command that works, becomes a lesson: "Run `X` instead of `Y`", with the error as the why. Next session, `Y` is stopped before it fails. If Claude retries it straight away and it now works, the lesson is dropped. |
| Keep the instructions clean | A decision said again is marked "said again", not duplicated. `ktw replace` moves the old version to history. Adding a decision lists the `CLAUDE.md` lines and decisions about the same thing, so Claude fixes them in place instead of letting two versions live on. Editing an instruction file flags duplicate lines. `ktw lint` checks it all. |
| Stop a decision being broken again | A decision with `Blocked:` stops that command, and the reason Claude sees includes the why and who. When the user has to repeat themselves ("I told you…"), Claude is asked to block the command that breaks the rule. Written rules in `CLAUDE.md` are enforced too: "never run `npm publish`" blocks that command, and "don't edit `generated/`" blocks edits there. "Don't forget to run `x`" doesn't. |

### Distill meeting notes and ticket text

`/keep-the-why:distill` takes notes from a meeting (for example an AI summary of a recording), a discussion summary,
or the text of a story or ticket, from any tool. It keeps only the decisions and their reasons, checks them against what
is already kept (replacing, not duplicating), and drops tasks, estimates and implementation guesses.

### Try it on the example project

[`examples/north-pole-site`](examples/north-pole-site) is a small made-up static site with a meeting transcript
(`meeting-transcript.txt`) and a `CLAUDE.md` that has already drifted from reality. Copy it out of this repo, make it a git
repo, and open it with the plugin:

```bash
cp -r examples/north-pole-site ~/north-pole-site && cd ~/north-pole-site && git init -q && git add -A && git commit -qm start
/path/to/this/repo/try-plugin ~/north-pole-site
```

Then run `/keep-the-why:distill meeting-transcript.txt`. What to look for:

- Only the agreed decisions are kept (classic palette, no frameworks, candy-cane stripes on header and footer only,
  no auto-playing audio…), with who agreed and why. The ideas that were turned down and the action items are left out.
- "No animations until the browser-testing branch is done" and "system fonts until the custom-fonts branch is merged"
  get an `Ends when`, and end by themselves once those branches are merged.
- `CLAUDE.md` says to use Bootstrap, which the meeting ruled out: that line gets replaced, not contradicted.
- At session start, `CLAUDE.md`'s `images/logo.svg` is flagged as pointing at a file that isn't there.

### The `ktw` command

The plugin puts `ktw` on Claude's PATH. People can run it too (`solution/bin/ktw`).

```
ktw add "<title>" --decision "<one sentence>" [--why ...] --by "..." [--source ...] [--about ...] [--ends ...] [--block "<cmd>"] [--date YYYY-MM-DD]
ktw replace "<old>" "<new title>" --decision "..."   ktw end "<decision>" --reason "..."
ktw block "<decision>" "<cmd>"                       ktw edit "<decision>" --decision "..."
ktw list [--history]   ktw show "<words>"   ktw check   ktw lint
```

## Network and model calls

**None.** The plugin makes no network calls and no model calls of its own. The hooks are plain Node scripts that read
and write the two files above and run local `git` commands (`log`, `tag`, `merge-base`, `rev-parse`, `config user.name`).
All the judgement (is this a decision? what's the why?) is done by the Claude session you are already running, guided by
what the hooks add to its context.

## Secrets

Nothing it keeps may hold a secret. Every field is passed through a redactor first: key and token formats, private keys,
`NAME=value` where the name sounds secret, passwords in URLs, long random strings. Error excerpts in lessons also lose
home-folder paths.

## Layout

```
solution/
  .claude-plugin/plugin.json
  hooks/hooks.json         SessionStart, UserPromptSubmit, PreToolUse, PostToolUse(+Failure), Stop
  hooks/handler.js         all hook logic, one entry point
  bin/ktw                  the command Claude (and people) use
  lib/                     decisions file, end conditions, instruction-file checks, redaction
  skills/keep/             when and how to keep, change, end or block a decision
  skills/distill/          notes or ticket text in, decisions out
tests/run.js               end-to-end tests of the hooks against a throwaway git project
examples/north-pole-site/  a made-up project with a meeting transcript, to try the plugin on
```

Run the tests with `node tests/run.js`.

License: MIT. Set `KTW_DEBUG_LOG=/some/file` to log every hook input while debugging.
