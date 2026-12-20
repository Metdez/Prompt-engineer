# 21 — gstack and founder skill repos → candidate modes

Verified 2026-12-20 with `gh api`, the Firecrawl tools and skills.sh. Extends `11-prompting-repos.md`. **(unverified)** marks anything not confirmed.

## 1. Repos

| Repo | Stars | Licence | Note |
|---|---|---|---|
| garrytan/gstack | 145k | MIT | v1.113.1.0, pushed today. 67 `SKILL.md` folders (docs say 63) |
| garrytan/gbrain | 34.6k | MIT | Memory tool, not prompting |
| mattpocock/skills | 354k | MIT | `grill-me` has 1.74M installs on skills.sh, `tdd` 1.38M, `handoff` 1.27M (the top of its leaderboard) |
| affaan-m/ECC | 326k | MIT | Not read |
| coreyhaines31/marketingskills | 67k | MIT | Marketing, off-topic |
| JuliusBrussee/caveman | 128k | Apache-2.0 | Terse-output style |
| steipete/agent-scripts | 7.7k | MIT | Not read |

Not found: a YC-partner or founder repo with a skill set bigger than gstack's. gstack is the only YC one I could confirm. The rest are not YC-affiliated, or I could not confirm they are (unverified).

## 2. Every gstack skill (grouped, one line each)

- **Idea / plan:** `office-hours` pushes back on your framing, writes a design doc · `plan-ceo-review` rethinks scope (4 modes) · `plan-eng-review` locks architecture and tests · `plan-design-review` rates design 0–10 · `plan-devex-review` DX plan · `autoplan` runs all four reviews, asks only taste calls · `spec` turns vague intent into a spec/issue · `design-consultation` builds a design system.
- **Review / test:** `review` finds bugs that pass CI · `qa` tests, fixes, adds regression test · `qa-only` report only · `build-check` runs checks until green · `design-review` live visual audit and fix · `devex-review` live DX audit · `health` 0–10 score · `test-audit` · `complexity-killer` · `deslop-shared-libs` · `codex` second-model opinion.
- **Design build:** `design-shotgun` · `design-html` · `design-motion` · `design-taste` · `diagram`.
- **Ship:** `ship` (`/gstack-ship`) merges base, tests, reviews, opens PR · `land-and-deploy` · `canary` · `benchmark` · `document-release` · `document-generate` · `retro` · `modernize` · `merge-queue` · `landing-report` · `ci-audit` · `ubicloud` · `eval-plan` · `benchmark-models` · `port`.
- **Safety:** `careful` warns before destructive commands · `freeze` / `unfreeze` limit edits to a folder · `guard` is both.
- **Browser / state:** `browse` · `scrape` · `skillify` · `connect-chrome` · `open-gstack-browser` · `setup-browser-cookies` · `pair-agent` · `context-save` / `context-restore` · `learn` · `plan-tune` · `make-pdf` · `digital-twin` · `write-skill`.
- **Parallel crews:** `captain` / `crew` · `runaway-stopper`.
- **Housekeeping:** `gstack-upgrade` · `setup-deploy` · `setup-gbrain` · `sync-gbrain`.
- **iOS:** `ios-qa` · `ios-fix` · `ios-design-review` · `ios-clean` · `ios-sync`.
- **Cut:** `/investigate` was removed 2026-11-07 after its own eval found no gain (50.0% vs 47.2% pass, about 43% more cost per passing fix). `/cso` is also listed as deleted.

## 3. Ranking: most used or talked about

I found no usage telemetry. Ranking comes from the README's "start with four", tutorials (SitePoint, Rough Works, claude-codex.fr), Garry Tan's YC video and HN and Reddit threads. skills.sh counts (the whole `gstack` package 25.9k installs; single skills ~450–830, so they undercount git-clone installs) barely separate the skills.

1. `/review`: README "start here", the only skill gstack's own evidence table marks **helps**.
2. `/qa`: claude-codex.fr: "probably the single most useful command".
3. `/office-hours`: Tan says users "spend 80 to 90 percent of their time in office hours, plan CEO review, and auto plan"; a Reddit r/ycombinator thread calls it "a big unlock".
4. `/plan-ceo-review`: an HN commenter found it "interesting (although very token heavy)". gstack's own table says **no difference**.
5. `/autoplan`, `/gstack-ship`, `/plan-eng-review`, `/careful` (on by default in Claude Code).

Critique worth knowing: an HN thread called the README "slop", and a Reddit post found most popular skills made agents worse (unread, scrape blocked).

## 4. Top 8: wording and fit

| Skill | Key wording | One-shot fit? |
|---|---|---|
| review | "bugs that pass CI and break production, fixes the obvious ones, and asks about the rest" | **Yes**. One pass over the diff |
| qa | "Reproduces bugs, fixes the cause, adds a regression test… and re-verifies" | **Mostly**. Needs a browser and a clean tree, but "verify it works" travels |
| office-hours | "**HARD GATE:** Never write code… output only a design doc"; "One question at a time" | **No**. Interactive, many phases |
| plan-ceo-review | "Review only. Do not change code"; "Propose better approaches now, including 'scrap it and do this instead.'" | **Partly**. The challenge stance works, the 4-mode flow doesn't |
| autoplan | "Mechanical: one clear answer; auto-decide silently"; "Eng runs LAST" | **No**. A 5-phase pipeline. Only the "decide silently, ask about taste" rule is portable |
| plan-eng-review | "Boring tech"; "smallest clear change"; every behaviour tested | **Partly**. A long, section-driven workflow |
| ship | merge base, test, review, bump version, push, PR | **No**, and risky: it pushes |
| careful | warns before destructive commands | **Yes** as a sentence. In gstack it's a hook |

ETHOS also carries two portable lines: "Attack the Premise" ("state it back and check it against something observable") and "Search Before Building" (already used by Research first).

## 5. Top 5 candidates for the three new modes

Snippets name no emotion. Each ends with a chat-box fallback.

**1. Verify (from `/qa`, `build-check`).** Prove the work runs before calling it done.
> Before you tell me it's done, run it and check it works: run the tests and the build, and exercise the real behaviour if you can. If something fails, fix the cause and re-run until it passes. If you can't run anything here, list exactly what I should check.

Evidence: `/qa` is top of the claude-codex.fr list and is README start-four. `build-check` is described as "fix and rerun until green". gstack rates the skill **untested**.

**2. Review it (from `/review`).** A fresh critical read of what was just done.
> Now review what you just wrote as a sceptical staff engineer would. Look for bugs that pass tests but break in real use, missing edge cases and silent failures. Fix the clear ones and list the rest. If you only have this text, name the three riskiest spots.

Evidence: README "start here"; the only gstack skill marked **helps**; 597 skills.sh installs.

**3. Challenge it (from `/plan-ceo-review`, `office-hours`, ETHOS §5).** Question the request before building.
> Before building, state the assumption this request rests on and check it against something observable. If a simpler or better approach exists, say "scrap it and do this instead" and why. Then wait for my answer, and don't write code yet.

Evidence: `office-hours` is the most talked-about skill (Tan's YC talk, Reddit). A weakness: gstack's own table says `plan-ceo-review` made **no difference**, so the proof is thin.

**4. Careful (from `/careful`, `/freeze`).** Slow down on risky ground.
> Go carefully: touch only the files this task needs, and don't delete, overwrite, force-push or migrate anything without telling me first. Say what you're about to change before you change it. In a plain chat, list the risks before giving any commands.

Evidence: on by default in Claude Code; 477 installs (unverified how many of those use it).

**5. Grill me (from mattpocock `grill-me`, not gstack).** Ask the open questions first.
> Before starting, ask me everything you need to know, all at once, and give your recommended answer to each so I can just say yes. Then wait.

Evidence: 1.74M installs on skills.sh and 346.8k stars on the repo (Dec 14 Firecrawl list), the most-installed prompting skill I found. Already listed in 11 as "Grill me", so this is confirmation.

**Pick for three modes:** Verify, Review it, Challenge it. Careful and Grill me are the alternates. Grill overlaps Research first and Challenge, and Careful is a guard, not a stance.

## 6. Caveats

- Nothing here shows real usage; install and star counts are proxies.
- The gstack skill bodies are long skeletons that point to `sections/*.md` files. I read only the top-level files.
- Quotes are short and MIT. Snippets are original.
