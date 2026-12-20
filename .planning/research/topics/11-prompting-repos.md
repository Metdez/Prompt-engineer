# 11 — Prompting / agent-skills repos → our three modes

Stars, licence and push dates verified with `gh api` on 2026-12-20. Quotes were read from the files via `gh api …/contents/…`. Anything marked **(unverified)** was not confirmed.

## 1. Survey

| Repo | Stars | Licence | What it is |
|---|---|---|---|
| [garrytan/gstack](https://github.com/garrytan/gstack) | 145k | MIT | Sprint skills (office-hours, autoplan, review, qa, ship, careful/freeze) plus a "captain" for parallel crews |
| [mattpocock/skills](https://github.com/mattpocock/skills) | 354k | MIT | Small, sharp skills: `grilling`, `research`, `implement`, `handoff`, `wayfinder`, `tdd` |
| [obra/superpowers](https://github.com/obra/superpowers) | 341k | MIT | Methodology: `dispatching-parallel-agents`, `subagent-driven-development`, `brainstorming`, TDD, `using-superpowers` |
| [anthropics/skills](https://github.com/anthropics/skills) | 210k | none in the GitHub API (LICENSE not checked) | Official document and creative skills (docx, pdf, skill-creator…). Almost nothing on swarm or research |
| [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | 242k | none declared | A CLAUDE.md of four behaviours (Think Before Coding, Simplicity, Surgical Changes, Goal-Driven) |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 126k | MIT | Includes `interview-me`, `doubt-driven-development`, `source-driven-development`, `spec-driven-development` |
| [wshobson/agents](https://github.com/wshobson/agents) | 44k | MIT | Many plugins. `agent-teams` holds the parallel-dispatch skills; `before-you-build` is a pre-build risk review |
| [VoltAgent/awesome-claude-code-subagents](https://github.com/VoltAgent/awesome-claude-code-subagents) | 27k | not checked | A catalogue of 100+ subagent definitions, so it mostly shows what a role file looks like |
| [bmad-code-org/BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | 57k | `NOASSERTION` (MIT text plus a TRADEMARK file) | Persona-based agile method. Has `bmad-advanced-elicitation` |
| [gsd-build/get-shit-done](https://github.com/gsd-build/get-shit-done) | 64k | MIT | Spec-driven workflow with waves of parallel executors. **Archived**, last push 2026-05-31 |
| [hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code) | 60k | NOASSERTION | An index, not prompts |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | 217k | MIT | The lazy-dev style our own project mandates |

- **GSD:** "opengsd" does not exist on GitHub (`opengsd/opengsd` returned not found). The only active forks I found are tiny, under 1k stars (e.g. `rokicool/gsd-opencode`).
- **"Mapbox skills" exists** as [mapbox/mapbox-agent-skills](https://github.com/mapbox/mapbox-agent-skills): 92 stars, MIT. It is Mapbox's own domain skills (maps, navigation, migrations). It is not a prompting repo.
  - The one reusable idea is `mapbox-location-grounding`, whose description reads "grounded, cited … responses from live data instead of training data". That is a "don't answer from memory, go look" pattern.
  - Treat it as evidence that skill descriptions carry a trigger plus a reason.
  - I could not confirm that this is the repo the user meant.

## 2. Patterns read from the files

**(a) Swarm / parallel sub-agents**
- superpowers `dispatching-parallel-agents`:
  - "Dispatch one agent per independent problem domain. Let them work concurrently."
  - "Issue all three subagent dispatches in the same response — they run in parallel."
  - "Multiple dispatch calls in one response = parallel execution. One per response = sequential."
  - Each agent gets a specific scope, a clear goal, constraints, and an expected output ("Return: Summary of what you found…").
  - It also names when not to use it: related failures, shared state.
- superpowers `subagent-driven-development`: "They should never inherit your session's context or history — you construct exactly what they need." The orchestrator writes the briefs and keeps its own context for coordination.
- wshobson `parallel-feature-development`: assign file ownership per agent (by directory or module) and agree interface contracts first, so parallel agents do not collide.
- GSD `execute-phase`: "Orchestrator coordinates, not executes."
- gstack: a coordinator thread runs parallel crews and lands PRs in batches. It reports 3.0x the PRs in two weeks, which is a self-measured claim with caveats the repo states itself.

*Why it works:* the winning phrase is mechanical ("same response", "one per independent domain"). It tells the model how to emit the tool calls, not just that parallel is good. The exclusions stop over-spawning.

**(b) Research before building**
- gstack `ETHOS.md` §2 "Search Before Building":
  - "has someone already solved this?" rather than "let me design it from scratch."
  - "The cost of checking is near-zero."
  - Three layers: tried-and-true, new-and-popular ("scrutinize what you find"), first-principles.
  - Anti-pattern: "Rolling a custom solution when the runtime has a built-in."
- pocock `research`: "Investigate … against **primary sources** (official docs, source code, specs…)… Follow every claim back to the source that owns it", run in a background agent with a fresh context, with a citation per claim.
- wshobson `before-you-build`: a fixed output of risk verdict, main assumption, evidence to find first, do next, and what to delay. The skill "is not to block building".
- karpathy: "If multiple interpretations exist, present them - don't pick silently."
- pocock `grilling`: each question carries "your recommended answer", and "Word each question so 'yes' accepts your recommended answer."

*Why it works:* a fixed output shape (options, then one recommendation, then a next step) stops research becoming a link dump. Layer 2's "scrutinize" stops the model copying whatever is popular.

**(c) Keep going / autonomous**
- superpowers `subagent-driven-development`:
  - "Do not pause to check in with your human partner between tasks. Execute all tasks from the plan without stopping."
  - "'Should I continue?' prompts and progress summaries waste their time."
  - "Rulings, not stalls." Decide, record the ruling, and keep going.
  - Only four things stop it: irreversible or destructive operations, security-sensitive actions, side effects outside the worktree, and a plan so broken that every path forward is a guess.
- pocock `handoff`: do not re-explain. Point to artifacts by path or URL and "do not duplicate content already captured".
- pocock `implement`: a straight run of implement, commit, then review, with no check-ins.
- gstack `autoplan`: "decide the routine questions itself, and stop at a single approval gate." Mechanical decisions are auto-decided "silently". Bias toward action is principle 6.

*Why it works:* each repo bans the specific filler (check-ins, progress summaries) and gives an explicit short list of stop conditions. Saying only "be autonomous" is the weak version.

## 3. Draft default snippets (written for Claude Code, plain-chat fallback)

Rewrite step: write the intent into the prompt and never name the user's state.

**Swarm**
> Don't ask clarifying questions; make reasonable calls and act. Split this into independent parts and run a separate sub-agent on each at the same time, sending all the dispatches in one message. Give each agent its own scope, constraints, and what to report back, and have them search the web where it helps. Then merge the results and check for conflicts. If you can't spawn agents, work through the parts in turn and say which part each was.

**Research first**
> Before building anything, search the web and GitHub for how popular, well-maintained projects already solve this, and prefer primary sources. Compare two or three real options with their trade-offs, name the one you'd pick and why, and wait for my go-ahead. If you can't search, say so and base the comparison on what you know, marking what is unverified.

**Keep going**
> Continue in the current direction without re-explaining or summarising what's done. Don't stop to ask whether to proceed. Where something is ambiguous, pick the sensible option and note it in one line. Stop only before something destructive or irreversible, or if you're truly stuck.

The final clause of each snippet is the chat-box degradation (no tools, so it falls back to sequential reasoning or an honest "unverified"). "Don't ask" and "Don't stop" are quoted patterns, so they should survive local-LLM rewriting.

## 4. Five further candidate modes

1. **Grill me** (pocock `grilling`): ask the whole frontier of open questions in one round, each with a recommended answer, then wait. Natural for a "puzzled" signal.
2. **Plan first** (pocock `wayfinder`, gstack `autoplan`, superpowers `writing-plans`): plan only, no building ("produce decisions, not deliverables").
3. **TDD** (superpowers and pocock `tdd`): write the failing test first, then the implementation.
4. **Review** (gstack `/review`, pocock `code-review`, superpowers `requesting-code-review`): a fresh-context reviewer over the diff.
5. **Handoff / simplify** (pocock `handoff`; ponytail and karpathy "Simplicity First", "Surgical Changes"): a compact summary for the next session, or "minimum code, touch only what you must". Also available: `doubt-driven-development` (addyosmani), a "challenge your own answer" mode.

## 5. Caveats

- The star counts are very high, and I only checked them through the GitHub API. The `gh search` call was rate-limited at first and worked after the reset.
- anthropics/skills and karpathy-skills report no licence in the API. Check the LICENSE files before copying any wording; paraphrase rather than copy.
- Quoted text is short. All quotes above are from MIT repos except those from karpathy-skills and anthropics/skills (no licence reported). Our snippets are original.
- The GSD repo is archived. Pattern-mine it, and don't depend on it.
- I did not read the BMAD party-mode or elicitation skills, the VoltAgent files, or gstack `/careful` and `/freeze`.
