# Roadmap: Prompt Engine

## Overview

Prompt Engine is built as one short foundation phase, then seven phases that run at the same time on separate paths, then one integration phase and one tuning-and-ship phase. Phase 1 imports OpenWhispr verbatim at a pinned commit, rebrands it, writes the contracts every other phase builds against (including the mode list, held as data), wires a do-nothing Prompt Engine stub into every upstream seam, and turns on the pull-request gate. Phases 2 to 8 depend only on Phase 1. Each one owns its own paths, tests against fixtures and fakes rather than against another phase's code, and starts with the hardware spikes that de-risk it. Phase 9 swaps the stubs for the real pieces. Phase 10 tunes detection on the owner's recorded sessions, runs the real-hardware checks on both platforms, and publishes v1.0 installers on GitHub Releases.

## Dependency Graph

```
                              Phase 1  Foundation
                                       |
     +-----------+-----------+---------+---------+-----------+-----------+
     v           v           v         v         v           v           v
  Phase 2     Phase 3     Phase 4   Phase 5   Phase 6     Phase 7     Phase 8
  Local-first Signal      Gestures  Mode      Prompt      Interface   Hotkeys
  fork and    capture               engine    layer and
  release pipe                                rewrite model
     +-----------+-----------+---------+---------+-----------+-----------+
                                       v
                              Phase 9  Integration
                                       v
                              Phase 10 Tuning and ship  ->  v1.0 live on GitHub Releases
```

- **Wave 1:** Phase 1 alone. It is the only blocker, so keep it short. Once `contracts.ts` is merged, the pure work in Phases 4, 5, 6, 7 and 8 can start on branches before the rest of Phase 1 lands.
- **Wave 2:** Phases 2, 3, 4, 5, 6, 7 and 8 run at the same time, each with a separate agent. None of them depends on another.
- **Wave 3:** Phase 9. Its plans run in parallel on separate seams, and each plan waits only for the phase it wires in.
- **Wave 4:** Phase 10. It depends on real hardware and runs mostly in sequence.

## Coupling Rules

1. **Contracts are fixed after Phase 1.** `src/promptengine/contracts.ts` (K1-K6 plus the mode list) may only gain new optional fields or new data entries. A rename or removal needs a contract PR that every active phase reviews.
2. **One owner per path.** The ownership table below gives each path exactly one phase. If a phase needs a change in a path another phase owns, it opens a seam PR of 20 lines or fewer. The owning phase reviews it, the seam PR jumps the queue, and the owner rebases. Every seam PR is logged in `FORK-DIFFS.md`.
3. **The strip never gates features.** Phase 1 lands every shared-file seam (S1-S8, S11, and the settings and dispatch lines for the hotkey slots) as stubs or config. Phase 2 then deletes around those lines and never changes them (the freeze list in `FORK-DIFFS.md`).
4. **No live cross-phase wiring before Phase 9.** Wave-2 phases test against contract fakes and JSON fixtures. Real-to-real wiring happens only in Phase 9.
5. **Prompt Engine off means upstream behaviour.** The property test from Phase 1 stays green on every PR.
6. **Pull requests only.** Every change reaches `main` as a pull request that passes the Phase 1 gate (tests, typecheck, Windows build).
7. **Numbers only.** No photo, frame or video ever enters git. Fixtures hold landmark and signal numbers only. Pasted text, UI strings and stored history never name an emotion.

## Path Ownership

| Phase | Owns (only this phase edits these paths) |
|-------|-------------------------------------------|
| 1 Foundation | `src/promptengine/contracts.ts`; `src/promptengine/index.ts` (the stub; handed to Phase 9); `src/promptengine/settings/**`; one stub entry file per lane folder; the seam lines S1-S8, S11 and the hotkey-slot settings/dispatch lines of S9 in upstream files; `FORK-DIFFS.md`; `NOTICE`; `THIRD_PARTY_NOTICES.md`; `.github/workflows/ci.yml`; test globs; the pinned `@mediapipe/tasks-vision@1.5.0` dependency; app name, id and icons |
| 2 Local-first fork and release pipe | Every upstream file outside `src/promptengine/`: deletions, defaults, `src/updater.js`, `package.json` scripts, `electron-builder*.json`, `resources/mac/*.plist`, `.github/workflows/**` (except `ci.yml`), `README.md`. **Excluded:** the frozen seam lines, Phase 6's model-catalogue data and Phase 8's hotkey files |
| 3 Signal capture | `src/promptengine/signals/extract/**`, `src/promptengine/signals/capture/**` (also the K6 teacher and live-meter source), `src/promptengine/main/**`, `scripts/download-mediapipe.js`, `resources/mediapipe/**`, `test/promptengine/signals/**`, `spikes/capture/**` |
| 4 Gestures | `src/promptengine/signals/gestures/**` (including the classify function the capture loop calls), `tools/gesture-recorder/**` (dev-only, never shipped), `test/promptengine/gestures/**`, `test/fixtures/gestures/**` |
| 5 Mode engine | `src/promptengine/engine/**`, `test/promptengine/engine/**` |
| 6 Prompt layer and rewrite model | `src/promptengine/prompt/**`, `scripts/pe-eval-rewrite.mjs`, the eval set, `test/promptengine/prompt/**`, and the local model-catalogue data (registry data, setup table, cleanup prompt profiles) |
| 7 Interface | `src/promptengine/ui/**`, `test/promptengine/ui/**`, `.planning/design/**` |
| 8 Hotkeys | `src/promptengine/hotkeys/**`, `hotkeyManager.js`, `hotkeyValidator.ts`, `HotkeysSection.tsx`, the native key-listener sources, `test/promptengine/hotkeys/**` |
| 9 Integration | `src/promptengine/index.ts` (the real facade), the S10 mount lines (dictation panel, control-panel nav, onboarding flow, history list), and from this phase on, any file that needs a cross-lane change |
| 10 Tuning and ship | Engine default thresholds (taken over from Phase 5), recorded timeline fixtures (numbers only), release notes, the v1.0 tag |

## Early Spikes (hardware-bound unknowns)

Each spike is the **first plan** of the phase it de-risks. Phases 2 to 8 all start right after Phase 1, so every spike runs in the first wave of parallel work, not at the end.

| Unknown | Phase | Where it runs | If it fails |
|---------|-------|---------------|-------------|
| Cleanup funnel: does every dictation cleanup call go through `processWithReasoningModel`? | 1 | While wiring the seam stubs | Wire the extra call site with the same three lines |
| App boots local-only; leak list from a packaged stock build | 2 | Owner's Mac, traffic capture | Stub auth and policy before deleting them |
| MediaPipe inside packaged Electron 43 | 3 | Mac Apple Silicon; Windows x64 on a hosted runner with a fake camera | Serve wasm through a privileged scheme or pass models as buffers; lower the hand-tracking rate |
| Camera and Mac signing | 3 | Browser-downloaded (quarantined) build on a fresh macOS user account | Use whichever config delivers frames (no signing identity, or ad-hoc without hardened runtime). Never ship an untested config |
| Dictation panel as capture host | 3 | Owner's Mac: panel covered, other app full-screen | A 1x1 non-focusing capture window from `src/promptengine/main/` |
| Second mic stream for loudness | 3 | Owner's Mac | Tap the existing stream (one seam PR) |
| The six gestures on the owner's Mac, including backlit | 4 | Owner records samples with the dev recorder | Retune guards and hold times. If one gesture stays unreliable, the owner picks a backup (ILoveYou or Pointing_Up) |
| Local LLM eval | 6 | Owner's Mac; hosted Apple Silicon runner; hosted CPU-only Windows runner | Smaller model by default; snippet-only on weak machines |
| Paste into real Claude Code | 6 | Owner's terminal(s) | Shorter inline output; move the snippet to the front |
| Alt+Space on Windows | 8 | Hosted Windows runner now; physical machine when available | Offer Ctrl+Alt+Space when registration fails (HOTK-04) |

## Honest Constraints and External Dependencies

- **No Windows machine.** REL-06 needs a physical Windows machine, which is an external dependency to borrow or rent before release. It is not dropped. Until then, hosted Windows runners cover the build, a paste-into-Notepad smoke test, Alt+Space registration, CPU-only LLM latency and MediaPipe loading with a fake camera. The real camera, AltGr layouts and Windows Terminal and VS Code paste wait for the physical pass in Phase 10.
- **Gesture samples.** The owner has supplied one photo each for three gestures. The photos stay out of git; only their hand-landmark numbers may be committed. Phase 4 includes an owner step to record more webcam samples (numbers only): every gesture, plus resting, typing and talking hands, in normal and backlit light. Phase 10 records tuning sessions the same way.
- **No Apple Developer ID.** Mac builds are unsigned or ad-hoc. The release notes give the Gatekeeper "Open Anyway" steps. macOS permissions (Accessibility, microphone, camera) may need re-granting after each update. Mac auto-update cannot work, so REL-04 is notify-only.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

- [ ] **Phase 1: Foundation** - Verbatim fork import, rebrand, contracts with a data-driven mode list, stub facade wired into every seam, PR gate
- [ ] **Phase 2: Local-first Fork and Release Pipe** - Strip cloud features, fix leaks, keep dictation working, publish unsigned installers from a tag
- [ ] **Phase 3: Signal Capture** - Camera, MediaPipe and mic loudness turned into numbers while recording, with a voice-only fallback
- [ ] **Phase 4: Gestures** - Six mode gestures plus thumbs-up recognised only when deliberately held; learn new gestures from samples or a photo
- [ ] **Phase 5: Mode Engine** - Pick at most one of the six modes per recording from signal numbers, liberal but not random
- [ ] **Phase 6: Prompt Layer and Rewrite Model** - Grounded mode wording, measured local rewrite model, guarded output that is safe to paste
- [ ] **Phase 7: Interface** - Researched design system, pill extras, toast, settings, gesture library, onboarding, built from fixtures
- [ ] **Phase 8: Hotkeys** - Toggle and push-to-talk side by side on both systems, rebindable, with conflict handling
- [ ] **Phase 9: Integration** - Swap stubs for real pieces so one dictation flows end to end into paste, toast and history
- [ ] **Phase 10: Tuning and Ship** - Tune on real recordings, run the real-hardware checks, publish v1.0 live on GitHub Releases

## Phase Details

### Phase 1: Foundation
**Goal**: The rebranded fork runs as Prompt Engine from a repo where every later phase has a fixed contract, its own folder and a stub already wired in, and nothing reaches `main` without passing checks.
**Depends on**: Nothing (first phase)
**Parallel with**: Nothing (single blocker; merge `contracts.ts` first so pure work can branch early)
**Requirements**: FORK-01, REL-02
**Owns**: see Path Ownership, row 1
**Early spikes**: The cleanup funnel check, and a dev build that dictates on the owner's Mac.
**Success Criteria** (what must be TRUE):
  1. The owner can install, launch the app on their Mac and dictate into another app. The app is named Prompt Engine, has its own app id and icons, is imported from a pinned upstream commit, and keeps OpenWhispr's MIT licence and copyright in a NOTICE.
  2. With Prompt Engine disabled, the pasted text equals unmodified OpenWhispr's output for the same input (property test). The stub facade is already called at every seam without changing behaviour.
  3. `contracts.ts` holds K1-K6 and a mode list kept as data with six entries: Swarm, Research first and Keep going (multi-signal), plus Plan first, Grill me and Review it (gesture only). A test shows that a seventh entry is accepted as a data change with no code edits.
  4. `FORK-DIFFS.md` lists every seam, the strip's freeze list, and one owning phase for every path, so Phases 2-8 can open PRs on separate files from day one.
  5. A pull request to `main` cannot merge unless JS and TS tests, typecheck and a Windows build pass. A deliberately broken PR is shown to be blocked.
**Plans**: TBD

### Phase 2: Local-first Fork and Release Pipe
**Goal**: Prompt Engine is a stripped, local-only dictation app that anyone can download as an unsigned installer from a GitHub pre-release.
**Depends on**: Phase 1
**Parallel with**: Phases 3, 4, 5, 6, 7, 8
**Requirements**: FORK-02, FORK-03, FORK-04, DICT-01, DICT-02, DICT-03, DICT-06, DICT-07, REL-01, REL-03, REL-04
**Owns**: see Path Ownership, row 2 (never the frozen seam lines, the model-catalogue data or the hotkey files)
**Early spikes**: Boot with sign-in absent and local-only forced from a constant. Capture the traffic of a packaged stock build to list every leak. Write the dictation smoke test against the unmodified fork before the first deletion. Ship a first unsigned pre-release of the rebranded, un-stripped fork to prove the pipe.
**Success Criteria** (what must be TRUE):
  1. With all non-loopback traffic blocked, a packaged build completes a dictation using local speech-to-text and the local rewrite engine with no account. A traffic capture shows no request to OpenWhispr servers or any cloud service (auth, cloud cleanup, model-registry poll, upstream updater, CDN).
  2. Cloud sync, accounts, billing, enterprise policy, meeting recording, notes and agent features, and the mobile app are gone. The dictation smoke test (hotkey, transcribe, rewrite, paste, history row) has passed after every strip PR.
  3. On the owner's Mac, the user can pick a microphone and download and choose a speech-to-text model with its size shown first. The recording pill never takes focus, Esc cancels, and the text is pasted into the focused field with the user's clipboard restored. A Windows CI smoke test pastes into Notepad.
  4. Pushing a version tag builds installers for macOS Apple Silicon, macOS Intel and Windows x64 and publishes them as a public (not draft) GitHub pre-release. The release page gives unsigned-install steps for both systems and SHA-256 checksums.
  5. The app never contacts upstream's updater. When a newer Prompt Engine release exists, it tells the user and opens the download page, without breaking criterion 1 (see the FORK-02 / REL-04 note in STATE.md).
**Plans**: TBD

### Phase 3: Signal Capture
**Goal**: While recording, the app turns the user's voice, face, hands and movement into numbers on the machine. The camera is on only while recording, nothing visual is kept, and the app falls back to voice alone whenever the camera is unavailable.
**Depends on**: Phase 1
**Parallel with**: Phases 2, 4, 5, 6, 7, 8
**Requirements**: SIG-01, SIG-02, SIG-03, SIG-04, SIG-05, SIG-06, PRIV-01, PRIV-02, PRIV-03
**Owns**: see Path Ownership, row 3
**Early spikes** (first plan, before the capture loop is built):
  1. MediaPipe loads inside packaged Electron 43, on Mac Apple Silicon and on Windows x64 (hosted runner with a fake camera), offline, with ms per frame recorded.
  2. The dictation panel keeps about 10 Hz while covered (otherwise use the 1x1 fallback window).
  3. A second mic stream with gain control off leaves speech-to-text unchanged.
  4. The camera and Mac signing matrix, run on a browser-downloaded build on a fresh macOS user account. The winning config goes to Phase 2's build config as a seam PR.
**Success Criteria** (what must be TRUE):
  1. A packaged build downloaded through a browser (quarantined) and run on a fresh macOS user account, with the network off, loads MediaPipe and its models from inside the installer and receives real camera frames. The signing configuration that makes this work is recorded.
  2. During a recording on the owner's Mac, a dev readout shows:
     - loudness against the user's own baseline, and pauses
     - brow, mouth and smile movement, plus nod and tilt
     - built-in hand gestures, including thumbs-up
     - hand speed and whole-frame motion

     The settings screen can read the same numbers live through the teacher and meter interface.
  3. The camera light comes on when recording starts and goes off when it ends. With the camera switch off, the camera is never opened. With no camera, permission denied, or the camera held by another app, recording still works from voice signals and the user is told once.
  4. Only numbers leave the capture code. A test fails if any module outside it touches camera or frame APIs, and a recording session writes no image or video anywhere.
**Plans**: TBD

### Phase 4: Gestures
**Goal**: The six mode gestures and thumbs-up are recognised on the owner's Mac only when deliberately held. New gestures can be learned from a few webcam samples or a photo, and all gestures are stored as numbers.
**Depends on**: Phase 1
**Parallel with**: Phases 2, 3, 5, 6, 7, 8
**Requirements**: GEST-01, GEST-02, GEST-03, GEST-05, GEST-06, GEST-07
**Owns**: see Path Ownership, row 4
**Early spikes**: Convert the owner's three photos (kept out of git) to landmark numbers. Then measure the first recogniser against the owner's recorded samples: hit rate and false fires per gesture, in normal and backlit light.
**Owner action**: Record more webcam samples with the dev recorder: each of the six gestures, plus resting, typing and talking hands, in normal and backlit light. Only landmark numbers are saved.
**Success Criteria** (what must be TRUE):
  1. On the owner's recorded samples, including backlit ones, each gesture is recognised and mapped as follows, with measured hit and false-fire rates written down:
     - two fingers up: Swarm
     - "L": Research first
     - OK: Keep going
     - open palm: Plan first
     - "call me": Grill me
     - thumbs-down: Review it
  2. A gesture counts only after a steady hold (about 0.3-0.8 s, depending on the gesture). Thumbs-down is told apart from thumbs-up by orientation, and open palm needs the palm toward the camera. The resting, low-in-frame, typing and talking-hand samples fire nothing.
  3. A new gesture learned from a few webcam samples, or from one photo, is recognised afterwards and does not make any existing gesture misfire.
  4. The gesture library (built-in and learned) stores only hand-position numbers and can be exported and re-imported. The repo contains no photo or frame.
**Plans**: TBD

### Phase 5: Mode Engine
**Goal**: From one recording's signal numbers, the engine picks at most one mode (or none) by the owner's rules, liberal but not random, reading the mode list as data.
**Depends on**: Phase 1
**Parallel with**: Phases 2, 3, 4, 6, 7, 8
**Requirements**: MODE-01, MODE-02, MODE-03, MODE-04, MODE-06, MODE-07, MODE-09, MODE-10, MODE-11
**Owns**: see Path Ownership, row 5
**Early spikes**: None. This is pure code on synthetic fixtures; tuning on real recordings happens in Phase 10.
**Success Criteria** (what must be TRUE):
  1. On fixture timelines, each mode fires on its triggers:
     - Swarm: a loud voice, a lot of motion, a frown, or two fingers up
     - Research first: a furrowed brow, a head tilt, long pauses, or "L"
     - Keep going: a smile, a nod, a thumbs-up, or OK
  2. Plan first, Grill me and Review it fire only on open palm, "call me" and thumbs-down, and never from face, voice or motion.
  3. Every recording yields at most one mode, and a gesture always wins. On a near-tie, Research first beats Swarm. With the camera off, Swarm and Research first still fire from voice alone.
  4. A signal must persist to count, a mode cannot fire again immediately, and mouth movement while speaking is discounted, so talking-only fixtures yield no mode.
  5. Raising sensitivity never makes any mode less likely (property test). A mode added to the data list is decided on without engine code changes.
**Plans**: TBD

### Phase 6: Prompt Layer and Rewrite Model
**Goal**: Each mode becomes wording grounded in published practice, a local rewrite model is chosen by measurement, and every output is safe to paste: one paragraph, no emotion words, nothing answered or dropped.
**Depends on**: Phase 1
**Parallel with**: Phases 2, 3, 4, 5, 7, 8
**Requirements**: PRMT-02, PRMT-03, PRMT-04, PRMT-05, PRMT-06, PRMT-08, FORK-05, DICT-04
**Owns**: see Path Ownership, row 6
**Early spikes**:
  1. A 30-prompt eval of general instruct models (a default tier and a smaller tier) on the owner's Mac, a hosted Apple Silicon runner and a hosted CPU-only Windows runner. It measures latency and fidelity, and checks that the mode intent is carried without naming the user's state.
  2. Paste each mode's output into real Claude Code in a terminal to measure the collapse threshold and trailing-newline behaviour, whether the agent acts on the mode text, and the best snippet placement.
**Success Criteria** (what must be TRUE):
  1. The eval results are written down, and the in-app model list offers a default and a smaller rewrite model chosen from them. No OpenWhispr AGPL tuned cleanup model is bundled or offered.
  2. Each of the six modes has a default instruction derived from superpowers, mattpocock/skills, gstack or Anthropic guidance, with its sources recorded. Each of the five library snippets (Prove it, Test first, Simplify, Diagnose first, Careful) can be the target of a gesture. Every default keeps a line that requires confirmation before destructive actions.
  3. The mode's snippet is appended to the transcript instead of the rewrite when the rewrite is off, missing, failing or too slow, or when it is rejected for answering the prompt, ballooning in length, or dropping numbers, names or file paths.
  4. Every output path (rewrite, snippet, plain) produces one paragraph with no trailing newline and nothing that presses Enter, including when a snippet is appended. Pasted into Claude Code, it stays inline and does not submit.
  5. An automated word-list test fails CI if any output (rewrite, snippet or eval run) names an emotion or describes the user's state.
**Plans**: TBD

### Phase 7: Interface
**Goal**: Every Prompt Engine screen and overlay exists, designed from documented research and rendered from fixtures in a dev sandbox.
**Depends on**: Phase 1
**Parallel with**: Phases 2, 3, 4, 5, 6, 8
**Requirements**: UI-02, UI-03, UI-04, UI-05, UI-06, PRMT-07, GEST-04
**Owns**: see Path Ownership, row 7
**Early spikes**: Design research comes before any pixel spec. Use the Mobbin MCP first, then the reference apps' own material (Wispr Flow, Superwhisper and other dictation apps' screenshots and docs).
**Success Criteria** (what must be TRUE):
  1. A design document grounded in Mobbin and the reference apps fixes palette, type, spacing and motion. Light and dark themes pass WCAG AA text contrast, and the six mode colours stay distinguishable in colour-blind simulation.
  2. In the sandbox, the recording pill shows that the camera is live and which mode is leading. The post-paste toast names the mode and offers "Copy original".
  3. The settings screen covers:
     - hotkeys
     - one sensitivity slider with live signal meters
     - per-mode snippet editing, with reset to default
     - a gesture library where each gesture is assigned a mode or a snippet
     - models
     - the camera switch
  4. Onboarding runs in at most six steps: microphone, paste permission, model download, optional camera last, and a demo showing one sentence becoming different prompts under different modes.
  5. Every component renders from fixture data and fake contract implementations, and no UI string names an emotion.
**Plans**: TBD
**UI hint**: yes

### Phase 8: Hotkeys
**Goal**: The toggle and push-to-talk hotkeys work side by side on both systems, can be rebound, and fail loudly with an alternative.
**Depends on**: Phase 1
**Parallel with**: Phases 2, 3, 4, 5, 6, 7
**Requirements**: HOTK-01, HOTK-02, HOTK-03, HOTK-04
**Owns**: see Path Ownership, row 8
**Early spikes**:
  - **Windows:** whether Alt+Space registers and suppresses the system menu, plus Right Alt and AltGr layouts. Test on a hosted Windows runner first, then on a physical Windows machine when one is available (external dependency).
  - **Mac:** Option+Space and Right Option on the owner's Mac, including conflicts with Raycast and Alfred and the non-breaking-space side effect.
**Success Criteria** (what must be TRUE):
  1. Option+Space on macOS and Alt+Space on Windows start and stop hands-free recording.
  2. Holding Right Option on macOS or Right Alt on Windows records for as long as it is held.
  3. Both bindings are active in the same session, and pressing Space while holding the push-to-talk key does not start a toggle session.
  4. The user can rebind each hotkey on the hotkeys settings screen. When a binding cannot be registered, the app says so and offers a working alternative such as Ctrl+Option+Space (macOS) or Ctrl+Alt+Space (Windows).
**Plans**: TBD
**UI hint**: yes

### Phase 9: Integration
**Goal**: The real pieces replace the stubs, so one dictation flows from capture through the mode decision and rewrite to paste, toast and history.
**Depends on**: Phases 2, 3, 4, 5, 6, 7, 8 (each integration plan waits only for the phase it wires)
**Parallel with**: Nothing (its own plans run in parallel on separate seams)
**Requirements**: PRMT-01, DICT-05, HIST-01, HIST-02, UI-01, MODE-08
**Owns**: see Path Ownership, row 9
**Early spikes**: Toast host: an in-panel toast versus a notification window, whichever keeps focus on the paste target.
**Success Criteria** (what must be TRUE):
  1. On the owner's Mac, making a mode's gesture or signal while dictating pastes a rewritten prompt that carries that mode's intent in the user's own voice. The mode is passed to the local model as hidden instructions.
  2. The paste happens with no confirmation step, then a toast names the mode and says how the text was produced (rewrite, snippet or plain). During recording, the pill shows the camera dot and the leading mode.
  3. If the rewrite model, the camera or the mode engine breaks, the raw transcript is still pasted (with the mode snippet when a mode fired).
  4. Each prompt is saved with its mode and how it was produced. The user can browse, search and re-copy past prompts, and each shows its mode tag.
  5. Three things work end to end:
     - Turning off one mode, or the whole mode system, makes the app behave as plain dictation for it.
     - A gesture taught in the app fires its mapped mode or snippet on the next recording.
     - A seventh mode added as data reaches the engine, the prompt layer and the UI without code changes.
**Plans**: TBD
**UI hint**: yes

### Phase 10: Tuning and Ship
**Goal**: Modes feel liberal but not random on real recordings, both platforms pass real-hardware checks, and v1.0 installers are live on GitHub Releases.
**Depends on**: Phase 9
**Parallel with**: Nothing (hardware-bound, mostly sequential)
**Requirements**: MODE-05, REL-05, REL-06
**Owns**: see Path Ownership, row 10
**External dependency**: A physical Windows machine (borrowed or rented) for REL-06. Nobody on the team has one.
**Success Criteria** (what must be TRUE):
  1. After tuning on the owner's recorded sessions (numbers only), modes at default sensitivity fire often enough to be noticed, but on well under 60% of ordinary recordings. The one slider makes every mode fire more or less easily.
  2. A build downloaded from the release page onto a clean Mac gets camera frames, records, rewrites and pastes, including into Claude Code across the terminal paste matrix. A network-blocked run of the release build passes.
  3. The Windows installer is exercised end to end on a real Windows machine before the release is announced: hotkeys, camera, rewrite, and paste into Windows Terminal and VS Code.
  4. v1.0.0 installers for macOS Apple Silicon, macOS Intel and Windows x64 are published as a public release on GitHub Releases, with checksums and unsigned-install steps.
**Plans**: TBD

## Progress

**Execution Order:**
1 first, then 2-8 in parallel, then 9, then 10.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 0/TBD | Not started | - |
| 2. Local-first Fork and Release Pipe | 0/TBD | Not started | - |
| 3. Signal Capture | 0/TBD | Not started | - |
| 4. Gestures | 0/TBD | Not started | - |
| 5. Mode Engine | 0/TBD | Not started | - |
| 6. Prompt Layer and Rewrite Model | 0/TBD | Not started | - |
| 7. Interface | 0/TBD | Not started | - |
| 8. Hotkeys | 0/TBD | Not started | - |
| 9. Integration | 0/TBD | Not started | - |
| 10. Tuning and Ship | 0/TBD | Not started | - |
