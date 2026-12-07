**Their words:**

I also had a strange unexpected behaviour. After distilling a plan, it created a DECISONS-HISTORY.md file with:

Run head -30, not head -40
Ended: 2026-12-07, Not a real lesson. A harmless file check exited non-zero and was misread as a failure.
Why: head -40 failed: ls: DECISIONS.md: No such file or directory
Learned from: a failed command, 2026-12-07
Source: a filed command and the one that worked
Blocked: head -40

**What I did:**

- I found the cause. In `ls DECISIONS.md && head -40 …` the hook skipped `ls` and blamed the last command, `head -40`. When `head -30` then worked, it saw "head failed, head worked" and kept a bogus lesson. Claude in their session spotted it and ended it, which is why it was in the history file.
- I fixed how the failing command is picked: the first command of each pipeline, not the filter after it; the program named in the error ("ls: …") is the one blamed; redirections like `2>&1` are dropped.
- Commands that only look around (`ls`, `cat`, `head`, `grep`, `find`, `git status`/`log`/`diff`…) never become lessons, and neither does a failure they caused.
- I added three regression tests, including their exact case. 45 tests and `./check` pass. The plugin is now 0.2.1.

**Files changed:** `solution/hooks/handler.js`, `solution/lib/core.js`, `solution/.claude-plugin/plugin.json`, `tests/run.js`

**Where it stands:** Fixed and pushed. The `main` branch question is still open.
