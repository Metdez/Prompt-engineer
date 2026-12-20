# Builder brief (shared by every implementer agent)

Repo: github.com/Metdez/Prompt-engineer (public), integration branch `integration` (NOT `main`; another contributor works on `main`). Main checkout: "/Users/zackhanna/Desktop/Prompt engineer " (the folder name ENDS WITH A SPACE; always quote it).

## Setup
1. `git -C "/Users/zackhanna/Desktop/Prompt engineer " fetch -q origin`
2. `git -C "/Users/zackhanna/Desktop/Prompt engineer " worktree add ~/Desktop/pe-worktrees/<ticket> -b <ticket> origin/integration` and work ONLY in that worktree.
3. `ln -s "/Users/zackhanna/Desktop/Prompt engineer /node_modules" ~/Desktop/pe-worktrees/<ticket>/node_modules`. Dependencies are being installed in the main checkout; they are ready when `node_modules/.pe-ready` exists there. Read and write code while you wait. Never run `npm install`/`npm ci` yourself and never add a dependency.
4. Another contributor also pushes to `main`. Before you start, and again before opening your pull request, fetch and check that nobody has already built your ticket's files. If they have, build on their work or stop and report; never overwrite it.

## Read before coding
- `CLAUDE.md` (product rules)
- `.planning/phases/01-foundation/01-CONTEXT.md` (locked decisions: ids, seams, rules)
- `src/promptengine/contracts.ts` (the contracts; import types from here, do not redefine them). If a contract needs an additive change, make it in your PR and say so in the PR body.
- The research file named in your ticket.

## How to build
- Test-first, one behaviour at a time (red, then green), testing through the public interface only. Expected values are literals, never recomputed the way the code computes them.
- Ponytail: the smallest change that fully works. No abstractions, options or config nobody asked for. Keep upstream's structure and conventions when editing upstream files, and keep edits to upstream files as few lines as possible.
- Tests: `node:test`. Run one file with `node --import tsx --test <file>`. TS tests go under `test/promptengine/<area>/`. Typecheck promptengine with `npx tsc --noEmit -p tsconfig.json` (root config, strict). Upstream typecheck is `npm run typecheck`.
- Fixtures are JSON numbers only. Never commit an image, a camera frame or anything under `Hand signles/`.
- Never use a word that names an emotion or describes the user's state in code, signal names, strings, tests or logs.
- Never open the camera, the microphone or any visible window, and never launch the Electron app. Anything that needs that is listed in your report as "needs the owner".
- Do not run the whole test suite (20k tests); run your own files plus any upstream test file that covers code you touched.

## Ship
- Commit with plain `git` (end messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`), push your branch, open a pull request with `gh pr create --base integration`. PR body sections: Summary (smallest diagram or tree that makes the point), Evidence (the test output before and after), Merge Danger (one-way or two-way door; blast radius). End the body with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Before merging: `git fetch origin && git merge origin/integration`, resolve conflicts keeping both sides' intent, re-run your tests. Then `gh pr merge --squash --delete-branch`. If a required check named `Gate` exists, wait for it (`gh pr checks --watch`) and fix what it reports.
- After merging: `git -C "/Users/zackhanna/Desktop/Prompt engineer " worktree remove ~/Desktop/pe-worktrees/<ticket> --force`.

## Report (your final message)
What merged (PR number), what you ran and the exact pass/fail counts, what you did not check, anything that needs the owner, any contract change. Plain statements; no claims beyond what you ran.

## Node
The project needs Node 24. It is installed at `~/.local/node24/bin`; start every shell command with `export PATH="$HOME/.local/node24/bin:$PATH"`.
