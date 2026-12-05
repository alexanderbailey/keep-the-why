# Never say it twice
Proxify Hackathon Project
## Challenge
Build a Claude Code plugin that learns your project as you work, notices when something stops being true, and brings back the right thing at the moment it matters. Every project has its own way of doing things: its names, its rules, the decisions behind them, the mistakes already made. Today your coding agent forgets all of it when the session ends, so it starts from zero every morning. By the end of the hackathon, your agent should need you less than it did at kick-off. Solo, with Claude Code, five days to submit.
## What you'll build
Your coding agent forgets what you tell it. Rules that outlive their reason, commands that changed, rules in the wrong folder, and rules it breaks anyway. Build the plugin that makes it learn on the job, so you never say it twice. A few places you could start.
- A memory that keeps who agreed what, when, and why.
- A rule that ends by itself once the release ships.
- A block on the command your agent keeps running against the rules.
## Rules
- Solo only.
- Claude Code only: your plugin runs in Claude Code, so build and test it there.
- You need macOS or Linux, git, and Claude Code signed in with your own login. Building and trying your plugin uses your own Claude usage, plus any model calls your plugin makes. We score the final round on our account.
- Start after kick-off. You get the full brief and starter kit at kick-off. There’s nothing to prepare before then.
- Public templates, generators, and libraries are fine. Code you wrote before kick-off isn't, unless it's a public plugin or skill you wrote that other people already use.
- Keep your plugin plain code, and explain any network call in your README. We read every entry before we run it.
## Starter kit
Everything you need to build and submit: the spec, the folder your plugin goes in and one command to run it. Open the [starter kit](https://github.com/proxify-hackathons/never-say-it-twice-starter).
## Core capabilities
Your plugin is scored on these six jobs. How it does them is your design: hooks, prompts, skills, agents, commands and model calls are all allowed, in any mix.
- **Remember what was agreed, and why**: Keep a decision made in passing, with who said it, when and the reason behind it, and bring it back in a later session.
- **Know when a rule stops applying**: End a rule when its condition is met, and notice when an instruction has gone stale because the code moved.
- **Apply a rule only where it belongs**: Bring a rule up in the folder, task or moment it's meant for, and leave it out everywhere else.
- **Learn from what went wrong**: When something fails, remember how the project really works so the next session doesn't fail the same way.
- **Keep the instructions clean**: Replace an outdated line instead of adding one that contradicts it. Keep the files short, with no duplicates.
- **Stop a rule being broken again**: When a written rule keeps getting broken, block the action rather than repeat the reminder.
## How it's scored
We score every entry automatically, the same way. Your plugin plays unseen versions of the scenarios, three tries each, then a longer project from start to end. A model then reads what your plugin kept and checks that it says why, where it came from, and where it applies.
## What you'll submit
Your plugin repo, which installs with one command and works from a fresh checkout. A README with what it does and where it writes, a work log, your Claude Code configuration, and a demo video of up to 3 minutes. We score your repo's main branch as it stands at the submission deadline. The full checklist comes with the kit at kick-off.
## Questions you answer in your submission
In your submission
- Plugin folder (Optional)
- Does ./check pass? (Required)
- Does your plugin call a model or the network? (Required)
## Helpful links
- [Proxify Hackathons on GitHub](https://github.com/proxify-hackathons)
- [#hackathon-2026 channel on Slack](https://proxify.slack.com/archives/C0CM2646JDD)
## Frequently asked questions
Can I work in a team?
No. It's a solo challenge, with one entry per person.

Can I use any coding agent?
Claude Code only: your plugin runs in Claude Code, so build and test it there.

Do I need Claude Code?
Yes, your own Claude Code login. You build your plugin with it, you try it with ./try-plugin ~/some-project, and both use your own Claude usage. We run the final round in Claude Code, on our account.

Can I use templates or libraries?
Public templates, generators, and libraries are fine. Code you wrote before kick-off isn't, unless it's a public plugin or skill you wrote that other people already use.

Do I share my session logs?
It's not mandatory. We use other files in your submission repository to review how you work with coding agents. If you decide to include session logs, remove any keys and client data first.

How long can my demo video be?
Up to 3 minutes, screen recording only, on a project of your own. Show something being caught, what your plugin kept and where it went. Host it anywhere (YouTube, Vimeo, Loom) and send the link.

Do I need to prepare anything before kick-off?
No. You get the full brief and starter kit at kick-off on Friday, December 4. Start building after that.

Where do I ask questions?
Ask in the #hackathon-2026 channel in the network Slack.
