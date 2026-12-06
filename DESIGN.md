# Design notes (draft, for discussion)

## The pain this plugin is built around

Teams agree a direction and a few key decisions in a meeting. That gets turned into tickets full of
extra detail, and agents follow the detail literally. The decisions and their reasons get lost, the
detail goes stale, and changing it later doesn't stick: the old plan keeps coming back.

## Idea: keep the decision, drop the noise

The plugin keeps **decisions**, not plans. Each one is a short, checkable record:

- **Decision**: one line.
- **Why**: the reason or goal behind it.
- **Who and when**: who agreed it, and the date.
- **Source**: where it came from (a meeting, notes, ticket text, or the chat itself).
- **Applies to**: the folders, tasks or commands it's about. Left out everywhere else.
- **Ends when**: an optional condition that retires it by itself (a release, a merged branch, a date).
- **Replaces**: the decision it supersedes, if any.

Anything else (implementation steps, guesses about the code, wording from the ticket) is not kept,
because that is what goes stale.

## Constraints agreed so far

- **Ticket-agnostic.** The plugin works with whatever text the team pastes in: meeting notes, a
  transcript summary, ticket text. It must not name or assume any ticket or project-management product.
- **Short by design.** Hard limits on how long an entry can be. Claude is told to keep injected
  context to one line per decision.
- **Replace, don't append.** A changed decision replaces the old one. The old version moves to history
  and is never loaded into context again.

## Open questions

- What's the plugin called?
- Where do decisions live in the project? Plain files in the repo, readable in git, seem right.
