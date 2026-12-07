**Their words:**

OK as long as there's no file or line references. Storing them as files is good. Just show me the format of the file first with some example data so I can an idea of what it will look like.

DECISIONS.md at the root is fine, go ahead and build it

**What I did:**

- I showed them the proposed `DECISIONS.md` format with example data in the chat (logged in the previous entry), and they approved it.
- I built the keep-the-why plugin in `solution/`: hooks for session start, prompts, tool use, failed commands and stop; a `ktw` command; a `keep` skill and a `distill` skill for meeting notes or ticket text. It makes no network or model calls of its own.
- Decisions go in `DECISIONS.md` and ended or replaced ones in `DECISIONS-HISTORY.md`. Entries refuse file paths, line numbers and over-long text, and every field is redacted for secrets.
- I wrote `tests/run.js`, end-to-end tests that feed the hooks the JSON Claude Code sends, one section per scored job. All 40 pass.
- I ran real `claude -p` sessions with only the plugin loaded, on a throwaway project. A decision made in passing was kept with who and why, a later session answered "why" from it, and a failed `npm run test:unit` followed by `npm test` became a lesson. From those runs I fixed how "who" is filled in, and the lesson's error quote (no npm noise, no home-folder paths).
- I replaced the README with the plugin's own, renamed the plugin to keep-the-why in both manifests, and updated `DESIGN.md`. `./check` passes.

**Files changed:** `solution/` (`.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/handler.js`, `bin/ktw`, `lib/util.js`, `lib/redact.js`, `lib/decisions.js`, `lib/ends.js`, `lib/instructions.js`, `lib/core.js`, `skills/keep/SKILL.md`, `skills/distill/SKILL.md`), `.claude-plugin/marketplace.json`, `tests/run.js`, `README.md`, `DESIGN.md`

**Where it stands:** First full version done and pushed. Still to do: a license choice, making the repo public and merging to main, more real-session runs (expiry, blocking, distill), and the demo video.
