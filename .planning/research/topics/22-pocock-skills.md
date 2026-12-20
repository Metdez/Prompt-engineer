# 22 — mattpocock/skills → candidates for three new modes

Verified 2026-12-20 with `gh api` (repo tree, README, SKILL.md files, issues) and Firecrawl (skills.sh, HN). Extends topic 11, which only covered `grilling`, `research`, `handoff`, `wayfinder` and `implement` in passing. **Unverified** items are marked.

## 1. Repo facts

- 353,666 stars, 29,974 forks, 231 open issues, last push 2026-12-19, MIT. Latest release v1.3.2 (2026-10-29).
- The README says `/grill-me` and `/grill-with-docs` "are my most popular skills".
- The repo has changed since the skill names you may know. There is **no** `write-a-prd`, `to-prd`, `to-issues` or `diagnose` in the tree. They are now `to-spec`, `to-tickets` and `diagnosing-bugs`. `skills.sh` still lists the old names with lower counts.
- `grill-me` is now a one-line stub: `Call the Skill tool with "grilling"`. The real text lives in `grilling`.

## 2. Every skill

**engineering/ (user-invoked)**
- `ask-matt`: router that says which skill fits.
- `grill-with-docs`: grilling plus `domain-modeling`; writes `GLOSSARY.md` and ADRs.
- `triage`: moves issues and PRs through a state machine of roles.
- `improve-codebase-architecture`: scans for "deepening opportunities", makes an HTML report, then grills on the chosen one.
- `setup-matt-pocock-skills`: one-time per-repo setup.
- `to-spec`: turns the conversation into a spec, with no interview.
- `to-tickets`: splits a plan into tracer-bullet tickets with blocking edges.
- `implement`: builds from a spec, runs `tdd`, commits, then runs `code-review`.
- `implement-spec`: whole spec on one branch, with parallel implementer sub-agents.
- `wayfinder`: plans huge work as a map of decision tickets.
- `retro`: suggests improvements to the agent's environment.

**engineering/ (model-invoked)**
- `prototype`, `diagnosing-bugs`, `research`, `tdd`, `domain-modeling`, `codebase-design`, `code-review`, `pr`, `wizard`.

**productivity/**
- `grill-me` and `grilling`.
- `handoff`: compacts the chat into a document for another agent.
- `teach`: multi-session tutor.
- `to-questionnaire`: turns a decision into a questionnaire for someone else.
- `wait-what`: re-pitches the last message in plain words.
- `writing-for-agents`.

**in-progress/** (excluded from the plugin): `loop-me`, `writing-beats`, `writing-fragments`, `writing-shape`, `claude-handoff`, `setup-ts-deep-modules`, `software-factory`, `ea`, `perfect-docs`.
**misc/**: `git-guardrails-claude-code`, `migrate-to-shoehorn`, `scaffold-exercises`. `deprecated/` is empty.

## 3. What is most used

Install counts from `skills.sh/mattpocock/skills` (37.6M total installs across 58 skills):

| Skill | Installs |
|---|---|
| grill-me | 1.7M |
| grill-with-docs | 1.5M |
| improve-codebase-architecture | 1.4M |
| tdd | 1.4M |
| grilling | 1.3M |
| handoff | 1.3M |
| prototype | 1.2M |
| triage | 1.2M |
| diagnosing-bugs | 1.1M |
| code-review | 1.0M |
| research | 0.93M |
| to-spec / to-tickets | 0.94M each |

- Old names: `to-prd` 352K, `to-issues` 339K, `diagnose` 228K.
- I could not tell how `skills.sh` counts installs. It may count pulls of a whole repo. Treat the ranking as relative, not as real daily use.
- Issues: the most discussed (about 9 comments) is #1164, the plugin not updating. The grilling issues #1154, #1430 and #1145 show people use it heavily. #1145 is "agent simply ignores grilling answers". #1089 is "AI keeps turning every tiny decision into an ADR".
- Hacker News: a thread on the `.claude/` folder has the comment "This is why the grill me skill went viral". Replies split. One says "be critical" gets mostly the same result. Another says "design tree" gives a specific structure. A second HN item reached 43 points (the item id was not readable in the search snippet, so **unverified**).
- Coverage: Instagram, LinkedIn and Substack posts on `grill-me` exist (search results only, not read in full). I found **no** Reddit or X posts with counts. Matt's own newsletter claims "~60,000" subscribers, which is his figure.

## 4. The top 8, read from SKILL.md

| Skill | Key wording | One-shot fit? |
|---|---|---|
| `grilling` | "Interview the user relentlessly until you reach a shared understanding." "Ask the whole frontier in one round: number each question and give your recommended answer." "Word each question so 'yes' accepts your recommended answer." | **Yes.** One round is a single reply. Later rounds are the user's choice. |
| `tdd` | "Red before green. Write the failing test first, then only enough code to pass it." "One slice at a time." Anti-pattern: writing all tests first. | **Yes.** The core is one sentence. Seam agreement and the `tests.md` and `mocking.md` files are long extras. |
| `diagnosing-bugs` | "Build a feedback loop … This is the skill." "jumping straight to a hypothesis is the exact failure this skill prevents." Needs a "red-capable" command run at least once. | **Partly.** The first rule works as one instruction. The six phases need a workflow. |
| `improve-codebase-architecture` | Scan for "deepening opportunities", write an HTML report, "Do NOT propose interfaces yet", then grill. | **No.** HTML report plus a grilling loop plus glossary edits. |
| `code-review` | Two axes, Standards and Spec, "run as parallel sub-agents … fresh context window". | **Partly.** "Review the diff on two axes with separate sub-agents" works. It needs a fixed point and a spec source. |
| `to-spec` | "Do NOT interview the user; just synthesize what you already know." Fixed template: problem, solution, user stories, decisions, testing, out of scope. | **Partly.** It publishes to an issue tracker and needs setup. The no-interview rule is portable. |
| `triage` | State machine of roles; every comment starts "This was generated by AI during triage." | **No.** Tied to a tracker and labels. |
| `wayfinder` | "Plan, don't do." Resolves decision tickets one at a time. | **Idea only.** The "plan, don't do" line is portable. The map needs a tracker. |

Also read: `handoff` ("Do not duplicate content already captured in other artifacts … Reference them by path or URL") and `research` (primary sources, background agent). Both are already covered by topic 11.

## 5. Top 5 for the three new modes

Existing modes: Swarm, Research first, Keep going. Pocock's skills are mostly interactive, so each snippet below is a shortened one-shot version of the idea. Wording is original, not copied, in case licence checks matter (the repo is MIT anyway).

**1. Grill me** (from `grilling`)
- *Tells the AI to:* ask every currently open question in one numbered round, each with a recommended answer, then wait.
- *Snippet:* "Before doing anything, interview me about this. List every open decision you can ask now, numbered, each with your recommended answer worded so a plain 'yes' accepts it. Look up anything you can find yourself instead of asking. Then wait for my answers." In a plain chat box it degrades to "ask me your questions with a recommendation each", which still works.
- *Evidence:* the #1 and #2 installs (`grill-me` 1.7M, `grill-with-docs` 1.5M, `grilling` 1.3M). The README calls these his most popular skills. The owner already uses it. It may overlap Research first's "wait for my go-ahead", so keep them distinct: Research first searches outside, Grill me questions the user.

**2. Test first** (from `tdd`)
- *Tells the AI to:* write one failing test, then the least code to pass, one slice at a time, testing behaviour not internals.
- *Snippet:* "Work test-first. Write one failing test for the behaviour I described, show it failing, then write only enough code to pass it, and repeat one slice at a time. Test through the public interface, not internals. If there is no test setup, say so and propose the smallest one."
- *Evidence:* `tdd` 1.4M installs; the README gives it its own section ("The Code Doesn't Work"). Changeset `tdd-mock-drift` shows active upkeep.

**3. Diagnose first** (from `diagnosing-bugs`)
- *Tells the AI to:* build a fast pass/fail reproduction before guessing at a cause.
- *Snippet:* "Don't guess at causes yet. First build a fast, repeatable check that fails on exactly this bug (a failing test, a script, a command you have run once). Then find the cause, fix it, and keep the check as a regression test. If you cannot reproduce it, say so and tell me what you need."
- *Evidence:* `diagnosing-bugs` 1.1M installs plus old `diagnose` 228K; the README names it for debugging. Fits a gesture for "something is broken".

**4. Plan only** (from `wayfinder` and `to-spec`)
- *Tells the AI to:* produce decisions and a plan, not code.
- *Snippet:* "Don't build anything yet. Turn this into a short plan: the problem, the chosen approach, the modules that change, how it will be tested, and what is out of scope. List open decisions with a recommendation each. Stop when the plan is ready."
- *Evidence:* `to-spec` 943K, `to-tickets` 937K, `wayfinder` 933K installs. Weaker than 1–3, because Pocock's versions need an issue tracker. Overlaps topic 11's "Plan first".

**5. Review it** (from `code-review`)
- *Tells the AI to:* review the changes on two axes with fresh-context sub-agents.
- *Snippet:* "Review the changes so far on two axes: does the code follow this project's conventions, and does it do what was asked? Use a separate sub-agent for each if you can; otherwise do them one after the other. Report findings by severity and don't change anything."
- *Evidence:* `code-review` 1.0M installs; `implement` ends by calling it.

**Recommendation:** modes 1, 2 and 3 are the strongest by installs and by how well they fit one instruction. Grill me is the owner's stated favourite and the most popular skill. If a gesture must map to "something broke", use Diagnose first. Keep Plan only and Review it as spares.

## 6. Caveats

- I read frontmatter and the opening of `triage`, `code-review`, `wayfinder` and `research`, not every line, and did not read `ask-matt`, `retro` or `prototype`.
- `skills.sh` counts, HN comments and issue counts will drift. The HN thread was 8 months old.
- Pocock's skills assume a skill runner. Our modes inject text, so none of the "call the Skill tool" behaviour carries over.
