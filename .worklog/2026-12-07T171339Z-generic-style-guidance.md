**Their words:**

I don't like 'Claude is shown your file-attachment sentence as the "not this, but this" example'. In the spirit of being concise, an eternal reference to a specific example in the skill feels like unnecessary noise. There should be a generic way to explain the required style.

**What I did:**

- I removed the file-attachment example from the session-start guidance, both skills and the title-length error message. I also dropped the example titles from the style guidance.
- I replaced it with a general description: one sentence in plain English as you'd say it to a colleague, everyday words and normal grammar, say who does what instead of packing conditions into dense noun phrases. A plain preference needs no why.
- I checked it in a real `claude -p` session by feeding it a deliberately compressed decision plus a preference with no reason. It wrote both as plain sentences and kept no why for the preference.
- I updated DESIGN.md to match. Tests (42) and `./check` pass.

**Files changed:** `solution/hooks/handler.js`, `solution/skills/keep/SKILL.md`, `solution/skills/distill/SKILL.md`, `solution/lib/core.js`, `DESIGN.md`

**Where it stands:** Done and pushed. The `main` branch question is still open.
