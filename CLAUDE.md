# Prompt Engine

A desktop dictation app for people who prompt AI by voice. Hold a hotkey and talk; the app transcribes locally, watches the webcam while you talk, and turns how you deliver the prompt (loud, animated, puzzled, pleased, or a hand gesture) into a better prompt, then pastes it into the focused text field. Fork of [OpenWhispr](https://github.com/OpenWhispr/openwhispr) (MIT, Electron), stripped to its core.

## Read first

1. [.planning/STATE.md](.planning/STATE.md) — current phase and what is done. Wins on status.
2. [.planning/PROJECT.md](.planning/PROJECT.md) — what we are building and the decisions made.
3. [.planning/REQUIREMENTS.md](.planning/REQUIREMENTS.md) and [.planning/ROADMAP.md](.planning/ROADMAP.md).
4. [.planning/research/SUMMARY.md](.planning/research/SUMMARY.md) — research digest; topic reports in `.planning/research/topics/`.

## Product rules

- **Fully local.** No cloud, accounts or telemetry. Nothing leaves the machine.
- **Camera only while recording.** No image or video is ever stored or sent; only numbers leave the capture code.
- **Never name an emotion** or describe the user's state in pasted text. A mode becomes hidden instructions to the local rewrite model, or a fixed snippet if the model is off.
- **Liberal detection.** Modes should fire often; one sensitivity slider tunes it.
- **Paste hygiene.** One paragraph, no trailing newline, never press Enter. If anything fails, paste the raw transcript.
- **Mac and Windows.** No Linux in v1.
- **No regulatory or compliance work** — owner decision.

## Modes and gestures

| Mode | Hand gesture | Other triggers | Adds to the prompt |
|---|---|---|---|
| Swarm | Two fingers up (MediaPipe "Victory") | Loud voice, lots of motion, frown | Act without asking; dispatch parallel specialised sub-agents; use web search |
| Research first | "L" shape (thumb + index out) | Furrowed brow, head tilt, long pauses | Search web/GitHub for how popular projects solve it; give options and a recommendation |
| Keep going | OK sign, thumbs-up | Smile, nod | Continue the current direction without re-explaining |
| Plan first | Open palm | — (gesture only) | Plan and wait for a go-ahead; write no code yet |
| Grill me | "Call me" (thumb + little finger) | — (gesture only) | Question the idea and its assumptions before doing anything |
| Review it | Thumbs-down | — (gesture only) | List bugs and risks, most serious first; change nothing yet |

A hand gesture always wins. On a near-tie, Research first beats Swarm. A gesture counts only when held steadily. Further ready-made skill snippets (Prove it, Test first, Simplify, Diagnose first, Careful) ship in a library users can assign to their own gestures.

## Architecture in one paragraph

All new code lives in `src/promptengine/` and meets the fork through a few contracts in `contracts.ts` and a small set of seam edits. Signal extractors, the mode engine and the prompt layer are pure TypeScript tested on JSON fixtures, so they can be built in parallel without Electron or a camera. Detection uses `@mediapipe/tasks-vision` (Face Landmarker + Gesture Recognizer, CPU, bundled, no CDN), mic loudness, and motion. Custom gestures are matched from saved hand-joint samples in the app (no Python, no Model Maker).

## How we work

- **Tickets, not phases.** Work is cut into small tickets built by parallel agents, test-first, each landing as its own pull request (Matt Pocock's `to-tickets`, `tdd`, `implement` and `pr` skills). The builder brief is [.planning/AGENT-BRIEF.md](.planning/AGENT-BRIEF.md). GSD is no longer used; `.planning/` keeps the research and decisions.
- **Research before building.** Use Firecrawl to find the most-starred repos that already solve the problem and learn from them before writing code.
- **Design work starts with the Mobbin MCP**, then the reference apps' own material. Decide colour, type and spacing as a senior UI designer would.
- **Ponytail on all code:** the smallest change that fully works; keep the codebase organised.
- **Models:** Fable orchestrates, Opus executes, Sonnet researches.
- **Nothing handed over is cut or deferred** without asking the owner. Before saying "done", compare what shipped against the requirement item by item.
- **Low coupling.** Keep phases and plans independent; don't make one part wait on another unless it must.
- **Ship constantly.** Every change goes through a pull request and is merged to `main`; push often.

## Gotchas

- The project needs Node 24 (`~/.local/node24/bin` on the owner's Mac).
- No agent opens the camera, microphone or a visible window on the owner's machine without the owner agreeing to that specific test.
- The project folder name ends with a space (`Prompt engineer `). Always quote paths. Use plain `git`.
- The repo is public. `Hand signles/` (photos with the owner's face) is git-ignored; never commit it or any camera frame.
- Don't use OpenWhispr's tuned `openwhispr-text-edit-*` models: they ignore mode instructions and are AGPL.
- OpenWhispr defaults to its cloud; our fork must default to local.
