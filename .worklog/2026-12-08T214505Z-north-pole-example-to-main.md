**Their words:**

Ok I've pushed

**What I did:**

- I merged their two `main` commits into the working branch: the north-pole-site example is now plain files under `examples/north-pole-site/`, replacing the old meeting-notes examples.
- I rewrote the README's example section: how to copy the site out and try the plugin on it, and what to look for.
- I checked those claims before keeping them. Two were false at first, so I fixed the plugin:
  - The `images/logo.svg` line in the site's CLAUDE.md wasn't flagged, because the file never existed in git history. Stale-path checking now also flags a path that doesn't exist when a file of the same name lives elsewhere ("there is `assets/logo.svg`").
  - A real distill run left "Use Bootstrap" in CLAUDE.md, contradicting the no-frameworks decision. Related-line matching now counts a shared name like Bootstrap, and the distill skill has Claude read the instruction files and fix lines the meeting ruled out.
- The same run used dashes mid-sentence in decisions, so the style guidance now asks for plain punctuation.
- I reran distill on a copy of the site in a real session. Six decisions were kept with no dashes; CLAUDE.md's Bootstrap line was replaced and its logo path corrected. In a separate check without the model, merging `custom-fonts` ended its decision by itself.
- 47 tests and `./check` pass. The plugin is now 0.2.2. I pushed the branch and then `main` (a normal push on top of their commits).

**Files changed:** `README.md`, `solution/lib/instructions.js`, `solution/hooks/handler.js`, `solution/skills/distill/SKILL.md`, `solution/skills/keep/SKILL.md`, `solution/.claude-plugin/plugin.json`, `tests/run.js` (plus their `examples/north-pole-site/` files via the merge)

**Where it stands:** Done: `main` is up to date with everything, this entry included.
