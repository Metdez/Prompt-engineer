# Project Research Summary

**Project:** Prompt Engine
**Domain:** Local voice + webcam dictation desktop app for prompting AI tools (stripped Electron fork of OpenWhispr)
**Researched:** 2026-12-20
**Confidence:** MEDIUM

## Executive Summary

Prompt Engine is a Wispr-Flow-class dictation app (hold or toggle a hotkey, local STT, local LLM cleanup, paste into the focused field) with one addition no competitor was found to have: a webcam, gesture and loudness layer that picks one of three modes (Swarm, Research first, Keep going). The mode becomes a hidden instruction to the local rewrite LLM, or a fixed snippet when the LLM is off. The builders of this category win on muscle-memory parity (hold plus toggle, filler cleanup, dictionary, history, reliable terminal paste) and on trust (nothing leaves the machine). Parity is table stakes. The camera layer is the differentiator, and it also carries the privacy risk.

The recommended approach is to fork OpenWhispr verbatim, keep its stack (Electron 43, React 19, Vite, Tailwind v4, better-sqlite3, node:test), and put all new code in one folder, `src/promptengine/`. That folder meets the fork at 6 contracts (K1-K6) and 11 small seam edits (S1-S11), about 70 lines in total. Signals, engine, prompt layer and UI all run in the dictation-panel renderer, which already owns recording and paste. The mode engine and prompt layer are pure TypeScript tested on JSON fixtures. Add only `@mediapipe/tasks-vision@1.5.0` (CPU delegate, self-hosted wasm, bundled `.task` files). Use a general instruct model (Qwen3.5-2B Q4_K_M) for the rewrite. Do not use OpenWhispr's tuned cleanup models, which ignore mode instructions and have AGPL weights.

The main risks are, in order:
1. The fork phones home by default (cloud cleanup, upstream updater, model registry).
2. Nothing has run inside a packaged Electron 43: MediaPipe wasm loading, camera frames under mac signing, and a signal loop that stalls when the window is occluded.
3. Liberal detection turns into noise, and a misfired Swarm licenses autonomous action.
4. Paste behaviour into Claude Code (collapse, trailing newline) may neutralise the mode text.
5. The strip of the monolith files can silently break hotkey, paste or STT.

Mitigate with a contracts-first plan, early spikes on real hardware, a leak-fix PR before anything else, a dictation smoke test written before the first deletion, and snippets that keep a destructive-action carve-out.

## Key Findings

### Recommended Stack
Keep the fork's stack as pinned and do not bump Electron, TypeScript, better-sqlite3 or llama.cpp during the strip. Add one runtime dependency. Everything else (k-NN gestures, loudness AudioWorklet, motion diff, mode engine, prompt layer) is plain TypeScript. Details in `STACK.md`.

**Core technologies:**
- `@mediapipe/tasks-vision` 1.5.0 (exact pin): Face Landmarker (52 blendshapes + head matrix) and Gesture Recognizer in one runtime. CPU delegate only, one `<video>`, one loop (`setInterval` about 100 ms, never rAF), un-mirrored input.
- `.task` models bundled in the installer, wasm self-hosted: no gstatic fetch, so the privacy claim holds offline.
- Own landmark k-NN (about 100 lines, kinivi normalisation): custom gestures from webcam samples or photos. Model Maker is deprecated and cannot ship in Electron.
- AudioWorklet (mic loudness z-score, VAD pauses) plus 64x48 frame differencing (low weight) plus hand landmark velocity (primary "animated" signal).
- Qwen3.5-2B Q4_K_M default rewrite model (Apache-2.0), Qwen3.5-0.8B for weak machines. Bundled `llama-server` kept at its pin. Load on hotkey press, 8 s hard timeout.
- whisper.cpp `whisper-server`: mirror `OpenWhispr/whisper.cpp` 0.0.12 assets into our own release with pinned SHA-256 (`ggml-org` ships no binaries). Default Whisper size is undecided.
- Release: tag-triggered GitHub Actions, per-arch mac artifacts staged then one `publish` job, unsigned NSIS on Windows, `electron-builder.unsigned-win.json` as the base. Mac signing config decided by spike (see Gaps). Updater disabled or notify-only.

### Expected Features
All of PROJECT.md's Active list stays in v1. "MVP" is a build order, not a cut line. Details in `FEATURES.md`.

**Must have (table stakes):**
- Hold-to-talk plus tap-to-toggle (two hotkey slots), rebinding with conflict feedback, Esc cancel
- Local STT with model downloader, mic picker
- Filler and self-correction cleanup, dictionary, fast reliable paste, output hygiene (single paragraph, no trailing newline, never auto-Enter), raw-text fallback on any failure
- Recording pill, history with re-copy and search, settings, calm error states
- Permission flow (mic, Accessibility, camera last and optional), installers from CI
- Camera only while recording, nothing visual stored, camera-live indicator and kill switch

**Should have (differentiators):**
- Three modes with hidden-instruction injection and snippet fallback, defaults grounded in published prompting practice
- Signal layer: loudness, pauses, motion, head pose (nod, tilt), face blendshapes, built-in and custom gestures; talking guard, hysteresis and cooldown, one sensitivity knob
- Post-paste toast naming the mode (never an emotion), history tagged with mode and path (llm, snippet, passthrough), editable per-mode and per-gesture snippets
- Trainable custom gestures in-app (webcam samples or photos), live signal meters, three-take onboarding demo with "Force mode"

**Defer (v1.x and v2+):**
- Real toast Undo (use "Copy original" only), spoken mode cue for voice-only Keep going, per-app tone, extra modes, chunked paste, Developer ID and Azure signing
- v2+: Command Mode, multilingual, Linux, Windows ARM64, tfjs MLP gesture classifier

### Architecture Approach
One folder, six contracts, eleven seams, one facade. `contracts.ts` (K1 `FrameFeatures`/`SignalTimeline`, K2 `ModeDecision`/`EngineConfig`, K3 `PromptResult`/`PromptLayer`, K4 `PromptEngineHost` facade, K5 `PESettings`/`GestureTemplate`, K6 `GestureTeacher`) is the only thing lanes share. The facade never throws, and with Prompt Engine disabled every method degrades to upstream behaviour. Only numbers (`FrameFeatures`) leave `capture/`. One LLM pass, not two: the mode becomes a `modeBlock` appended to OpenWhispr's cleanup system prompt (not `customStyle` or `cleanupPrompt`). Mode ids use `keep_going`. The dictation-panel renderer hosts capture, and a 1x1 window is the fallback only if the occlusion spike fails.

**Major components (lanes):**
1. **WP0** — contracts, verbatim fork import, stub facade wired into S1-S6, test-glob fix, Linux PR gate
2. **A** — strip, leak fixes, rebrand, local-first defaults (under a freeze list of upstream paths)
3. **B1 / B2 / B3** — pure signal extractors / camera platform plumbing (entitlements, permissions, asset packaging) / impure capture loop
4. **C** — pure mode engine (scoring, sensitivity, hysteresis, talking guard, priority)
5. **D** — pure prompt layer (modeBlock, guard, snippet fallback, defaults, 30-prompt eval harness)
6. **E** — UI (tokens, pill extras, toast, chip, settings, history tag, gesture library, onboarding), built from fixtures in a sandbox route
7. **F** — hotkeys (pure reducer plus two-slot wiring; does not know Prompt Engine exists)
8. **G** — release CI
9. **I** — integration (swap stubs for real implementations, seam by seam)

### Critical Pitfalls

1. **The fork phones home** (cloud cleanup default, `AUTH_URL`, analytics, model registry poll, updater pointed at upstream, MediaPipe CDN). Make the first strip PR the leak fix, with a network-blocked packaged-run test.
2. **Big-bang strip breaks the real product** (monolith files, policy gates, account-scoped history). Write the dictation smoke test against the unmodified fork first. Stub-then-delete policy, auth and cloudApi. One strip step per PR. Keep the local reasoning path.
3. **Camera returns no frames on a user's Mac** (missing entitlements, ad-hoc plus hardened runtime, TCC reset per update, x64 on Apple Silicon). Treat "no frame in 3 s" as failure, ship native arm64, and test a quarantined CI download on a clean Mac.
4. **Signal loop stalls when hidden or occluded, and modes quietly never fire.** Use `setInterval`, `backgroundThrottling:false`, a frame heartbeat and a voice-only fallback. Spike this first.
5. **Liberal detection becomes noise, and a Swarm misfire licenses autonomous action.** Use rising edge, hysteresis, cooldown, a per-recording decision, a talking guard and a persisted per-device baseline. Keep a destructive-action carve-out in every snippet and never auto-press Enter. Research wins near-ties unless a gesture fired.

Also: the paste can neutralise the product (Claude Code collapses long pastes, a trailing newline submits), so keep output single-paragraph and under about 700 characters. The LLM can answer instead of rewriting or name the user's state, so use output validators and a lexicon test. Windows has no automated runtime tests upstream, so one human pass on a physical Windows machine is a release gate.

## Implications for Roadmap

The owner's top constraint is parts buildable in parallel with almost no dependencies. The research supports that. After a 1-hour contracts file and a roughly 1-day fork import, 7-8 lanes run concurrently on disjoint paths. The roadmap should be shaped as contracts-first waves rather than a serial feature ladder. Lanes map 1:1 to phases.

### The single blocker: Phase 0 / WP0
`contracts.ts` (about 1 hour, no fork needed) unblocks starting every pure lane (B1, C, D, E, F) on branches immediately. Verbatim fork import at the pinned upstream commit (A0) is the only gate for merging into `src/`. A stub facade wired into S1-S6 (`modeBlock()` returns null, `finalize` returns `llmText ?? rawTranscript`) retires integration risk on day 1, with a property test that "Prompt Engine disabled equals upstream output". Add the test-glob fix (`test/**/*.test.ts` as a second pattern) and a Linux PR gate. Nothing else blocks anything. The strip is not a prerequisite for features.

### Phase 0: Contracts, fork import, stub seams (WP0)
**Rationale:** Single blocker, about 1 day. Contracts reconcile the known conflicts (ids `keep_going`, structured evidence, `loudnessZ`, both `handVel` and `motion`) before any lane starts.
**Delivers:** `contracts.ts`, verbatim fork, stub facade, `FORK-DIFFS.md`, PR gate, THIRD_PARTY_NOTICES stub.
**Avoids:** Contract drift (Pitfall 18).

### Parallel lanes (Phase 1, run concurrently after WP0)
- **Lane A: Strip and local-first defaults.** First PR is the leak fix (updater, registry `bundled`, force local/guest, `cleanupMode:"local"`, delete `.env` extraResource). Smoke test authored before the first deletion. Then leaves, meetings, notes, agent, cloud routing, last the stubbed policy/auth/cloudApi. Remove tuned `openwhispr-*` models. Obeys the freeze list; seam PRs jump the queue. Avoids Pitfalls 1, 2, 3, 4.
- **Lane B1: Signal extractors** (loudness z-score, VAD, motion, pose, gesture k-NN, wave/circle). Pure, fixture-tested. Needs only contracts.
- **Lane C: Mode engine.** Pure. Scoring, sensitivity knob, hysteresis, nod/tilt/pause from the timeline, talking guard, priority. Table and property tests (monotone in sensitivity). Avoids Pitfalls 8, 9.
- **Lane D: Prompt layer.** Pure `modeBlock`, guard (length ratio, number/path survival, banned openers, no echoed tags), snippet fallback, output normalisation, default snippets from topic 12's rulebook, 30-prompt eval harness. Avoids Pitfalls 9, 10, 13.
- **Lane E: UI** from fixtures in a sandbox route: tokens, pill extras, toast, mode chip, snippet editor, history tag, gesture library, sensitivity plus live meters, onboarding. Needs Mobbin research before pixel specs. Colour-blind simulation before sign-off.
- **Lane F: Hotkeys.** Pure reducer plus two-slot wiring, remove `Alt+Space` from the validator's reserved list, surface `register()` failure with a `Ctrl+Alt+Space` offer.
- **Lane G: Release CI.** Ship an unsigned installer of the un-stripped, rebranded fork in week 1 to retire CI, native-helper and distribution risk early. Windows PR job from day one. Pin actions by SHA.
- **Lane B2: Camera platform plumbing** (needs real hardware). `NSCameraUsageDescription`, camera entitlement in both plists, permission IPC, session permission handlers, wasm and `.task` packaging.

### Early spikes (start in week 1, on real hardware, in this order)
These are the critical path: `A0, then dev build runs, then B3 spike on packaged Electron 43 (mac and win), then fixtures recorded, then C tuned`.
1. **MediaPipe in packaged Electron 43** (mac arm64 and Windows): wasm loading via file, `modelAssetBuffer` or privileged scheme; ms per detect for both tasks; `Matrix.data` order.
2. **Panel as capture host:** does it stay visible and un-occluded while recording, does `setInterval` hold 10 Hz, time to first frame. Fallback is the 1x1 `showInactive()` window.
3. **Camera and mac signing matrix** on a clean Mac using a quarantined CI download; frames arrive; TCC grants across an update.
4. **Mic#2** (AGC off) independent of the STT stream; fallback is a worklet tap.
5. **Alt+Space on a real Windows machine** (5-minute test), AltGr, Right Alt.
6. **LLM eval** (Qwen3.5 0.8B and 2B on an M1, an M3-class Mac and a CPU-only Windows laptop); picks the default model and fixes the latency promise.
7. **Paste into real Claude Code** with a mode snippet (collapse threshold, trailing newline, whether Swarm text is honoured).
8. **Funnel check:** do all cleanup call sites go through `processWithReasoningModel`? Does the app boot with `localOnly` forced?

### Phase 2: Integration (Lane I)
**Rationale:** Swap stub for real, one seam at a time, so up to 5 integrations proceed concurrently on disjoint seams.
**Delivers:** Real B3 to C to D facade (S1, S2, S4), prompt seam (S3), history `mode`/`via` columns (S6), pill and toast mount (S5, S10), settings, onboarding steps (registered into `flow.ts` here, after the strip stops editing it), hotkey wiring.
**Avoids:** Silent raw paste (toast must say which path ran), wrong-window paste (focus compare at start and paste time, 8 s timeout).

### Phase 3: Tuning, Windows pass, ship
**Rationale:** Hardware-bound and mostly sequential. Thresholds are guesses until real faces and voices are recorded (record once, replay forever, using numbers-only fixtures).
**Delivers:** Threshold tuning on recorded clips (target: a mode on well under 60 percent of recordings), paste matrix, Windows human pass on a physical machine, 30-prompt eval results, idle RSS and CPU budget, network-blocked packaged run, public release with both mac arches and the NSIS exe, SHA-256s and install instructions.

### Phase Ordering Rationale
- Contracts and pure lanes first because they need no fork and no hardware; everything pure is testable on a Linux CI box.
- The strip is decoupled from features by the freeze list and the seam register, so it never gates them. Only the "nothing leaves your machine" claim, installer size and a clean settings shell wait on it.
- Spikes start in week 1 because the product only feels right after the last link of the critical path.
- Integration is deferred until real implementations exist, because stubs already prove the seams.

### Research Flags

Needs deeper research or a spike during planning (use `/gsd-plan-phase --research-phase <N>`):
- **Lane B2/B3 (camera, MediaPipe, signing):** nothing has run in Electron 43; likeliest packaged-build failures.
- **Lane F (hotkeys):** Alt+Space on Windows, Option+Space NBSP, AltGr, Right Option permissions.
- **Lane D (model default and eval):** latency table is derived, not measured.
- **Phase 2 paste seam:** Claude Code paste semantics are unmeasured.
- **Phase 3 Windows pass:** zero upstream runtime coverage.

Standard patterns (skip research-phase):
- **WP0, Lane C, Lane B1, Lane E components, Lane G (CI skeleton):** pure or well-documented, built from fixtures and known workflows.
- **Lane A (strip):** the plan is already in topic 02; it is mechanical, gated by the smoke test.

### Open Owner Decisions (none block parallel work)
1. **Mode tie priority:** recommended: a gesture always wins; on a near-tie (gap under 0.15) prefer Research over Swarm. It is only `EngineConfig.priority`.
2. **Camera-off Swarm:** whether voice-only keeps Swarm enabled (recommended yes, loudness and pauses still work, frown and gesture inputs absent). Keep going is camera-only unless a spoken cue is added.
3. **Swarm gesture:** static pose (k-NN covers it) or motion (dynamic detector), pending the owner's photos.
4. **Undo on the toast:** recommended no for v1; ship "Copy original" only.
5. **Updater behaviour:** disabled versus notify-only "new version on Releases" until a Developer ID exists.
6. **Windows default hotkey** if Alt+Space proves unusable (fallback `Ctrl+Alt+Space`).
7. **Apple Developer ID purchase ($99/yr):** makes TCC grants persist across updates and enables Mac auto-update; otherwise unsigned with a documented re-grant step.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM-HIGH | Versions and licences verified against registries today; MediaPipe in packaged Electron 43, LLM latency and thresholds are unverified |
| Features | MEDIUM | Competitor landscape and code seams verified; signal heuristics, local LLM quality and Windows terminal paste are unproven |
| Architecture | MEDIUM | Seams and contracts HIGH (read in code); everything that runs in Electron 43 is isolated behind spikes |
| Pitfalls | MEDIUM | Fork, paste, licensing and signing findings HIGH; hidden-window and detection pitfalls are MEDIUM-LOW |

**Overall confidence:** MEDIUM. The plan is sound and the structure is verified. The product feel is unproven until real-hardware spikes and tuning.

### Gaps to Address
- **Mac signing config:** STACK picks `identity:"-"` plus hardened runtime plus camera and audio-input entitlements on both plists; ARCHITECTURE prefers `identity:null` or Developer ID. Decide by the clean-Mac quarantined-download test; never ship ad-hoc untested.
- **Default Whisper model size and whether Parakeet stays:** undecided; decide in a spike, delete Parakeet if Whisper latency is acceptable.
- **All detection thresholds and fusion weights:** heuristics only; tune from recorded fixtures, then the sensitivity slider.
- **Local LLM latency and fidelity:** run the 30-prompt eval before fixing the default model or the latency promise. Snippet-only becomes the default on weak machines if it fails.
- **Whether disabling AGC hurts STT** and whether a second mic stream is independent.
- **Claude Code paste behaviour** (800-char and 2-line-break constants, honoured Swarm text): measure; keep prompts short and inline if needed.
- **"No telemetry" claim:** do not publish until a lockfile grep and a network capture confirm it.
- **Which analytics or fetches remain after the strip;** whether `localOnly` can be forced from a constant.
- **Camera deep-link strings, FTS5 availability in bundled SQLite, colour-blind simulation of the mode palette, Electron 43 end-of-support date.** Schedule a post-v1 move to Electron 44/45.

## Sources

### Primary (HIGH confidence)
- npm registry, GitHub API and Hugging Face API, queried 2026-12-20: package versions, licences (Apache-2.0 Qwen3.5, AGPL-3.0 `openwhispr-text-edit`), release assets, action versions
- electron-builder #9529 and #5850: ad-hoc signing, hardened runtime and camera entitlements
- MediaPipe issues #5970, #6433, #5214 (GPU bugs, Model Maker deprecated)
- OpenWhispr source at commit `34ff0ff` (v1.12.7): seams, hotkey, paste and cleanup code paths

### Secondary (MEDIUM confidence)
- Topic reports 01-20 in `.planning/research/topics/` (prompting repos, signal fusion, competitors, UI patterns, Windows, paste targets)
- Claude Code issues #40909, #47658 and OpenWhispr #3602 (paste behaviour)
- Wispr Flow and Superwhisper docs (hotkey defaults)

### Tertiary (LOW confidence)
- Derived local-LLM latency table (from a 7B benchmark), vendor and competitor-authored comparison blogs, and the 800-character collapse constant; all need validation by the spikes above

---
*Research completed: 2026-12-20*
*Ready for roadmap: yes*
