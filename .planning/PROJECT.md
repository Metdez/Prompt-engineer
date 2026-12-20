# Prompt Engine

## What This Is

Prompt Engine is a desktop dictation app for people who prompt AI tools by voice (Wispr Flow users, Claude Code users, anyone typing into a chat box). You hold a hotkey and talk; the app transcribes locally, watches you through the webcam while you talk, and turns how you behave — loud, animated, puzzled, pleased, or making a hand gesture — into a better prompt, then pastes it into whatever text field has focus.

It is a fork of OpenWhispr (MIT, Electron) stripped to its core, with a webcam signal layer and a mode system added.

## Core Value

Hold a key, talk (and gesture), release — a sharper prompt than the one you spoke lands in the focused text field, with nothing leaving the machine.

## Business Context

- **Customer**: Wispr Flow users and anyone who prompts AI by voice; first users are the founders (Claude Code in a terminal).
- **Revenue model**: None for v1 — free, local, open source (MIT).
- **Success metric**: People actually use it daily for prompting; modes fire often enough to be noticed.
- **Strategy notes**: Origin brainstorm in `Context.md` (streamer yelling "swarm" at Claude).

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Fork OpenWhispr and strip it to core: dictation, local speech-to-text, local LLM rewrite step, paste into focused app, history. Remove cloud sync, billing, enterprise, meetings, mobile.
- [ ] Hotkeys: Option+Space (Mac) / Alt+Space (Windows) toggles hands-free recording; holding Right Option / Right Alt is push-to-talk. Both rebindable.
- [ ] Speech-to-text runs locally with an existing open-source engine (no custom STT).
- [ ] Webcam is on only while recording; no video or image is ever stored or uploaded.
- [ ] Signal detection, all local, in the Electron renderer: MediaPipe Face Landmarker (blendshapes + head pose), MediaPipe Gesture Recognizer, whole-frame motion amount, microphone loudness.
- [ ] Detection is liberal — modes should fire often. A sensitivity control lets users tune it.
- [ ] Three modes:
  - **Swarm** — loud voice, lots of motion, frown, or the swarm hand gesture → act without asking, dispatch parallel specialized sub-agents, use web search.
  - **Research first** — furrowed brow, head tilt, long pauses → search the web/GitHub for how popular projects solve it, present options, recommend one.
  - **Keep going** — smile, nod, thumbs-up → continue the current direction without re-explaining.
- [ ] The output never names an emotion or the user's state. The detected mode becomes hidden instructions to the local LLM rewrite step, which writes the mode's intent into the prompt. If the local LLM is off, a fixed snippet is appended instead.
- [ ] What each mode adds is grounded in prompt-engineering practice from popular prompting/skills repos (e.g. gstack, Matt Pocock's skills), not invented.
- [ ] Three gesture-only modes from the most-used public skills: Plan first (open palm), Grill me ("call me"), Review it (thumbs-down); plus a library of further skill snippets (Prove it, Test first, Simplify, Diagnose first, Careful) assignable to gestures.
- [ ] Hand gestures map to skills/snippets. First gesture: "swarm". The user will supply photos of further gestures; custom gestures must be trainable and loadable.
- [ ] Each mode and gesture maps to an editable text snippet in settings (defaults written for Claude Code).
- [ ] After paste, a small toast shows which mode fired; no confirmation step before paste.
- [ ] History of past prompts stored in the app (text + which mode fired), local SQLite.
- [ ] Works on macOS and Windows.
- [ ] UI designed from heavy research (Mobbin MCP first; colour palette, spacing, typography) to the standard of a senior UI designer.
- [ ] Shipped: downloadable installers for Mac and Windows published from CI.

### Out of Scope

- Building our own speech-to-text — open-source engines already exist.
- Cloud transcription, cloud LLMs, accounts, sync, billing — everything is local.
- Naming or displaying the user's emotion anywhere in output — the user explicitly rejected it.
- Voice-emotion ML models — 70–95 MB, unknown quality; loudness is enough for v1.
- Linux — Mac and Windows only for v1.
- A standalone chat UI — output goes to the focused field of other apps.
- Plugging into Wispr Flow — it is closed; its API is only paid cloud transcription.

## Context

- **Origin:** `Context.md` — a recorded brainstorm (Zack, Sid, Suhail). Ideas: gestures → skills, volume → emphasis/more agents, motion → more sub-agents, frustration → research instead of asking questions. Reference repo named there: `kinivi/hand-gesture-recognition-mediapipe`.
- **Fork base — OpenWhispr** (`OpenWhispr/openwhispr`, MIT, Electron 43 + React 19, ~385k lines in `src`). Verified by reading the code on 2026-12-20:
  - Global hotkeys: Electron `globalShortcut` for combos; native helpers (`resources/macos-globe-listener.swift`, `resources/windows-key-listener.c`) for key-up events. Push and tap activation modes exist. A lone modifier hotkey must be the right-side key.
  - Paste: Swift helper sends Cmd+V via CGEvent (needs Accessibility permission); C helper sends Ctrl+V via `SendInput`. Clipboard is restored.
  - Local LLM cleanup step exists (bundled llama.cpp `llama-server`); prompt assembled in `getCleanupSystemPrompt` (`src/config/prompts.ts`) — the injection point for modes.
  - Mic `getUserMedia` already runs in the renderer; CSP does not block WASM/WebGL/camera. Camera needs a macOS entitlement and `NSCameraUsageDescription`.
  - History in SQLite (`better-sqlite3`, `src/helpers/database.js`).
  - Large cloud surface (sync, billing, enterprise) to strip; analytics defaults not yet checked.
- **Detection stack** (researched 2026-12-20): `@mediapipe/tasks-vision` Face Landmarker (3.8 MB, 52 blendshapes + head transform) and Gesture Recognizer (8.4 MB, 7 built-in gestures, custom gestures via Model Maker `.task` files). Motion via canvas frame differencing; loudness via Web Audio RMS. Not yet run inside Electron 43.
- **Repo:** `github.com/Metdez/Prompt-engineer` (public). `Reference-claude.md` is another project's guide — kept out of git.

## Constraints

- **Tech stack**: Electron + React, forked from OpenWhispr — the user chose Electron; OpenWhispr is the only popular Electron dictation app.
- **Privacy**: Fully local; camera only while recording; nothing visual stored — a webcam on the user's face is a trust problem.
- **Platforms**: macOS and Windows.
- **License**: MIT upstream; keep attribution. Avoid GPL code (FluidVoice, VoiceInk).
- **Coupling**: Phases and plans must be independently buildable — the signal layer, the mode engine, the prompt layer, the UI and the fork-strip must meet at small, fixed interfaces so they can be built in parallel.
- **Code style**: Ponytail (smallest change that works) on every coding task; keep the codebase organized.
- **Design**: Mobbin MCP research before any UI work.
- **Delivery**: Work lands through pull requests merged to `main` continuously.
- **Models**: Fable orchestrates, Opus 5.5 executes, Sonnet researches.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Fork OpenWhispr, not FluidVoice | FluidVoice is Swift and GPL-3.0; OpenWhispr is Electron and MIT | — Pending |
| Strip fork to core | ~385k lines; cloud/billing/meetings/mobile are not needed | — Pending |
| MediaPipe for face + gestures | Maintained, Apache-2.0, 12 MB, runs in Chromium on both OSes | — Pending |
| Three modes: Swarm, Research first, Keep going | Come straight from the brainstorm; cover negative-intense, uncertain, positive | — Pending |
| Modes are injected into the local LLM rewrite step; snippet fallback | "Prompt it better" without naming emotion | — Pending |
| Toast after paste, no confirmation | Liberal triggers will misfire; user sees it without being slowed | — Pending |
| Option/Alt+Space hands-free, Right Option/Alt hold for push-to-talk | User asked for Option+Space; OpenWhispr only allows right-side lone modifiers | — Pending |
| Gestures: two fingers up → Swarm, "L" → Research first, OK → Keep going (owner's photos); open palm → Plan first, "call me" → Grill me, thumbs-down → Review it | Owner delegated the mapping; new modes are the most-installed public skills (superpowers writing-plans, mattpocock grill-me, gstack/superpowers review) with the least overlap; gestures picked for reliable detection and low accidental use | — Pending |
| "Live" means installers published from CI on GitHub Releases | Desktop app; no server to deploy | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-20 after initialization*
