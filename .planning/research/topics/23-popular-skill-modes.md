# 23 — Popular skills and habits → three more modes

Checked 2026-12-20 with `gh api`, the skills.sh leaderboard (through Firecrawl's Alexandria provider) and Anthropic's docs. Extends topic 11. Excludes gstack and mattpocock/skills, except where a mattpocock install count is the only evidence a habit is popular (marked "[pocock]"). Anything unconfirmed is marked **(unverified)**.

## 1. Evidence base and its limits

- **Stars:** obra/superpowers 341k; anthropics/skills 210k; anthropics/claude-plugins-official 50k; anthropics/claude-code-security-review 7.4k; ComposioHQ/awesome-claude-skills 82k; hesreallyhim/awesome-claude-code 60k; PatrickJS/awesome-cursorrules 41k; openai/codex 139k.
- **Installs (skills.sh "installs" column):** this is the only ranking I could query. It looks inflated: the Lark skills sit at about 1.0M each and clone sites such as `*.surge.sh` show 100k. Use it for relative order only.
- **anthropics/skills** holds 18 skills (docx, pdf, frontend-design, skill-creator, mcp-builder…). None is a prompt modifier.
- **awesome-cursorrules** has 257 rule folders, almost all stack-specific (TypeScript, React, Next.js, Python). It adds no modifier habit.
- **Codex's system prompts** (`codex-rs/core/gpt_5_2_prompt.md`) do hold two of the habits, quoted below.

## 2. Ranked list: what people ask an agent to do as a modifier

Ranking combines installs, official built-in support, and how well it works appended to a spoken prompt.

| # | Habit | Evidence | Best published wording | One-shot append? |
|---|---|---|---|---|
| 1 | **Plan first, don't code yet** | superpowers `writing-plans` 344k installs, `brainstorming` 473k. Plan mode is built into Claude Code. Anthropic's workflow: "Explore, plan, code, commit" | "Ask Claude to make a plan… before coding" (anthropic.com best practices). Superpowers: "Lay out the approaches… have your human partner pick one" | **Yes.** "Plan only, no edits, wait for my go-ahead" |
| 2 | **Verify before claiming done** | `verification-before-completion` 323k. Official docs: "Give Claude a check to run… Claude stops when the work looks done" | "NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE" (superpowers). Docs: "run the auth tests after, and keep going until they pass" | **Yes.** Needs a command to run, but the agent can find one |
| 3 | **Review critically, find the bugs** | `requesting-code-review` 319k, `receiving-code-review` 275k, addyosmani `code-review-and-quality` 110k, `doubt-driven-development` 87k, [pocock] `code-review` 1.03M. Built-in `/code-review`; `/security-review` exists as a built-in skill; `claude-code-security-review` 7.4k stars | Codex: "default to a code review mindset: prioritise identifying bugs, risks, behavioural regressions, and missing tests. Findings must be the primary focus." addyosmani: a reviewer "biased to **disprove**, not approve" | **Yes.** Needs no tool beyond reading |
| 4 | **Debug systematically, find the root cause** | `systematic-debugging` 384k [pocock `diagnosing-bugs` 1.06M] | "NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST"; "Symptom fixes are failure." Anthropic's own example prompt: "write a failing test that reproduces it, then fix it" | **Yes**, but only on bug prompts. Narrower than 1–3 |
| 5 | **Write the test first (TDD)** | superpowers `test-driven-development` 320k; addyosmani 93k; [pocock] `tdd` 1.38M | "Write the test first. Watch it fail. Write minimal code to pass." | **Yes**, for features and fixes. Meaningless on non-code prompts |
| 6 | **Interview me / challenge my idea** | Anthropic docs: "Interview me until you could write the spec." [pocock] `grill-me` 1.74M (top coding skill on the board). superpowers `brainstorming` is the same habit | Docs: "Claude comes back with multiple-choice questions about the parts you haven't pinned down" | **Yes.** But it overlaps Research first, which already offers options and waits |
| 7 | **Simplify / smallest change** | Official `code-simplifier` plugin and a `/simplify` skill. multica-ai `andrej-karpathy-skills` 242k stars ("Simplicity", "Surgical Changes", from topic 11). ponytail 217k | Karpathy: "Surgical Changes". Ponytail: "the smallest change that fully solves the task" | **Yes**, and it's the cheapest to apply |
| 8 | **Think harder** | `ultrathink` still works per the docs: "deeper reasoning on that single turn". `think hard` and `think harder` are officially retired: "ordinary prompt text… rather than keywords that raise it" | Single keyword | **Yes**, but it is a model-effort knob, not a behaviour. The rewrite model can't make it work in a chat box |
| 9 | **Explain / teach me** | [pocock] `teach` 1.07M. Official `explanatory-output-style` and `learning-output-style` plugins exist | Plugin names only; wording not read **(unverified)** | **Yes**, low risk |
| 10 | **Ship it: commit and open a PR** | `commit-commands` plugin exists; `/ship` skill exists. I found no install count **(unverified)** | Not read | **Poor.** It has side effects (push, PR), and the product rule is that nothing leaves the machine unprompted |

Habits already covered by existing modes, so not ranked: Codex "Persist until the task is fully handled end-to-end" → Keep going. `dispatching-parallel-agents` → Swarm. "Search before building" → Research first.

## 3. Recommendation: add these three

The first three modes cover **before** (research) and **during** (swarm, keep going). The three additions cover **before the work** (plan), **the end of the work** (prove it) and **a second pair of eyes** (review). This is the widest everyday range with the least overlap.

**A. Plan first** — habit #1.
- It is the most-installed workflow in the superpowers set and is built into the product (plan mode).
- Overlap with Research first is real but narrow. Research looks *outward* (web, GitHub, other projects). Plan looks *inward*: steps and files in this codebase.
- Drop Research's "give options" line from Plan, and keep Plan's output to numbered steps.

Default snippet:
> Don't write or change any code yet. Read what's relevant, then give me a short numbered plan: the steps, which files each touches, and the main risk. Stop there and wait for my go-ahead.

**B. Prove it** — habit #2, with #4's root-cause rule folded in.
- Two top-five habits share one principle: evidence over assertion.
- On a bug prompt it also bans symptom fixes. One mode with a conditional clause beats two modes that fire together.

Default snippet:
> Don't say it's done until you've run the tests, build or app and read the output. Show me the command and what it printed. If something is broken, find the root cause before changing anything, and if you can't run it, say so rather than claiming it works.

**C. Review it** — habit #3.
- This is the biggest installed family outside the top skills: three superpowers skills, addyosmani's, Codex's built-in review mindset, and the `/code-review` built-in.
- Overlap with Prove it is limited: Prove it *runs* things, Review it *reads* critically.

Default snippet:
> Review this critically as if someone else wrote it. List the bugs, risks, edge cases and missing tests first, most serious first, with the file and line for each. Don't fix anything until I've seen the list.

Gestures are the owner's call. MediaPipe's other built-ins are Open_Palm, Closed_Fist, Pointing_Up, Thumb_Down and ILoveYou, none used yet. Open palm ("stop") suits Plan first; Thumb_Down suits Review it. Closed fist or Pointing_Up suit Prove it. I did not test how reliably these separate from the existing three.

## 4. Runners-up

1. **Simplify** (#7). Cheap, popular and nearly overlap-free. It only loses because it matters less on non-code prompts. Snippet: *"Make the smallest change that solves this. Reuse what's already there, add nothing I didn't ask for, and touch only the files you must."*
2. **TDD** (#5). Strong evidence (320k–1.4M installs) but it's code-only and overlaps Prove it. Snippet: *"Write a failing test for this first and show it fails. Then write the minimum code to make it pass, and run the tests again."*

Not recommended as modes: **Grill / interview** (#6) overlaps Research first and Plan first. **Ultrathink** (#8) isn't behaviour a rewrite can express. **Ship it** (#10) breaks the "paste, never act" spirit.

## 5. Caveats

- The install counts are skills.sh's own figures. I could not check them against another source, and the board visibly contains inflated entries.
- I did not read the `/security-review`, `/simplify` or `commit-commands` skill bodies, only their listings and descriptions. The Claude Code docs I read are Anthropic's own, fetched 2026-12-20.
- Quotes are short and from MIT-licensed repos (superpowers, addyosmani, openai/codex Apache-style licence not checked) or Anthropic docs. The snippets are original.
- A Hacker News thread and the skillleaderboard.com site appeared in search results but I did not read them, so they are not used as evidence.
