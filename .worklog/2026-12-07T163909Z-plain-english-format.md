**Their words:**

Can you rename the repo

I've renamed the repo and made it public. I tried it with a few projects and I have some feedback:

The decisions are very opus fivey, by which I mean they are hard to understand and don't read like normal English (e.g we had "A file can only be attached if it is already in that record or is the caller's own unsaved upload". A normal person would say "A file can only be attached if it's already in that record or if the caller uploaded it and hasn't saved it yet."). Maybe it's trying to be too concise?
I wonder whether having a very short title to identify the decision but then having a slightly longer line explaining the decision would be a better format. But DON'T make it overly verbose. One sentence is likely sufficient. I'm also wondering if the why field is always needed? You might make a design decision for example "I like red buttons" without always having a why behind it.

(The first message was already answered and logged; it is repeated here because it came before this entry's message.)

**What I did:**

- I found the new repo name (`alexanderbailey/keep-the-why`) with `git ls-remote`, attached it to the session with push access, and pointed this checkout's remote at it. I updated the install command in the README.
- I changed the entry format: a short title to identify the decision, then a `Decision:` line with one plain sentence. `ktw add` now needs `--decision`, and refuses a title over 60 characters.
- I made "Why" optional: no more nagging when it's missing, and Claude is told a preference needs no why and never to invent one.
- I added writing guidance to the session context and both skills, using their own example as the "not this, but this" pair.
- Session lines, the "ended by itself" notices and auto-lessons ("Run `X` instead of `Y`") use the new format.
- I reran `/keep-the-why:distill` on the made-up meeting notes in a real session. The entries now read like normal sentences. I saved the result as the new `examples/distilled-DECISIONS.md`.
- I updated the tests (42 pass), README, DESIGN.md, and bumped the plugin to 0.2.0. `./check` passes.

**Files changed:** `solution/lib/core.js`, `solution/lib/decisions.js`, `solution/bin/ktw`, `solution/hooks/handler.js`, `solution/skills/keep/SKILL.md`, `solution/skills/distill/SKILL.md`, `solution/.claude-plugin/plugin.json`, `tests/run.js`, `examples/distilled-DECISIONS.md`, `README.md`, `DESIGN.md`

**Where it stands:** Done and pushed. Waiting for their next round of feedback. The `main` branch question is still open.
