# Architecture Research

**Domain:** Local voice + webcam prompting desktop app (Electron fork of OpenWhispr, MediaPipe signal layer, local-LLM rewrite)
**Researched:** 2026-12-20
**Confidence:** MEDIUM. Seams, process topology and contracts are HIGH (read in the fork's code, several re-checked this session). Everything that has to run inside Electron 43 (MediaPipe WASM loading, camera behaviour, Alt+Space on Windows, LLM latency) is unverified and is isolated behind spikes in the build order.

Evidence tags: **[V]** read in code (this session or report cited), **[R##]** from topic report ##, **[U]** unverified. Line numbers are from OpenWhispr `34ff0ff` and will drift; find seams by symbol name.

---

## 0. Decisions in one screen

1. **Everything new lives in one folder, `src/promptengine/`, and meets the fork at 6 tiny contracts (K1-K6) and 11 small seam edits (S1-S11).** The strip never touches the folder; feature work never needs the strip to finish.
2. **The one blocking item is WP0** = `contracts.ts` + verbatim fork import (A0) + a stub facade wired into the seams. About 1 day. Contracts alone (about 1 hour of typing) already unblock *starting* every pure lane; A0 is only needed to *merge into `src/`*.
3. **Signals, engine, prompt layer and UI all run in the dictation-panel renderer, the same renderer that already runs `audioManager`, the cleanup prompt builder and paste [V R01].** No new IPC for signals. Frames never leave the renderer's JS heap.
4. **One LLM pass, not two.** The mode becomes a hidden `modeBlock` appended to OpenWhispr's existing cleanup system prompt. The prompt layer (D) only builds strings and guards output; it never calls an LLM.
5. **PE disabled = upstream behaviour.** Every facade method degrades to a no-op/passthrough and never throws. This is the safety property that lets seams land on day 1.
6. **The only things that need real hardware** are `capture/` (camera + MediaPipe), hotkeys, paste targets, and the LLM eval. Everything else is testable on a Linux CI box with JSON fixtures.

---

## 1. System Overview

### 1.1 Process / window topology

```
┌──────────────────────────── Electron MAIN (CommonJS JS) ───────────────────────────────┐
│ hotkeyManager (F) ─ native key helpers ──► sends  toggle/start/stop-dictation          │
│ clipboard/paste helpers (keep)      llamaServer + localReasoningBridge (keep)           │
│ whisper/parakeet servers (keep)     database.js (SQLite, + mode/via cols)  (S6)         │
│ src/promptengine/main/ (B2): camera permission IPC, session permission handlers,        │
│                              privileged scheme for wasm/.task (only if spike needs it) │
└───────────────▲──────────────────────────────────────────────────────▲─────────────────┘
                │ existing IPC (start/stop-dictation, paste-text,       │ new, tiny:
                │ process-local-reasoning, db-save-transcription)       │ pe-camera-status|ask|open-settings
┌───────────────┴────────── DICTATION-PANEL RENDERER (sandbox, TS+JS) ───┴────────────────┐
│  window = MAIN_WINDOW_CONFIG: frameless, alwaysOnTop, focusable:false,                  │
│           backgroundThrottling:false, shown at hotkey, hidden when idle      [V]        │
│                                                                                          │
│  useAudioRecording.js ──S1──► promptEngine.begin()/end()                                 │
│  audioManager.js  ──S2──► await promptEngine.modeBlock()  (inside processWithReasoning…) │
│                   ──S4──► promptEngine.finalize({rawTranscript, llmText})                │
│  prompts.ts       ──S3──► appends config.modeBlock to the cleanup system prompt          │
│  useAudioRecording.js ──S5──► promptEngine.lastResult() → history save + toast           │
│                                                                                          │
│  src/promptengine/                                                                       │
│    index.ts  (K4 facade: owns the session, wires B → C → D, never throws)               │
│    signals/capture  (B3, impure)  ──K1 SignalTimeline──►  engine/decide (C, pure)        │
│    prompt/ (D, pure)  ◄──K2 ModeDecision + K5 snippets──  engine                          │
│    ui/ (E)  pill extras + toast + chip  ◄──K3 PromptResult / LiveState──  index.ts       │
└──────────────────────────────────────────────────────────────────────────────────────────┘
┌──────────────── CONTROL-PANEL RENDERER (settings, history, onboarding) ─────────────────┐
│ src/promptengine/ui/settings|history|onboarding (E)  — props/stores only                 │
│ reads/writes PESettings (K5) in localStorage; may call capture/ for live meters + the    │
│ gesture-teach flow via the K6 interface (opens its own camera while the page is open)    │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

**Why the dictation panel hosts capture [V]:** `MAIN_WINDOW_CONFIG` (`windowConfig.js:179-205`) already has `backgroundThrottling:false`, `focusable:false`, `alwaysOnTop`, `show:false` (hidden when idle), and `showDictationPanel` runs on every hotkey press. During a recording it is a visible on-screen pill, so rAF/timers are not throttled and it never steals focus from the paste target. This replaces report 10's dedicated 1x1 window as the *default*; the 1x1 window stays as the documented fallback if the spike shows the panel gets occluded or hidden mid-recording. The facade interface is async at the right places, so the move is free (only numbers cross the boundary).

### 1.2 Data flow of one dictation (direction is strictly left to right)

```
hotkey down/tap
  └► main sends start-dictation ─► useAudioRecording.performStartRecording
        └─S1─► pe.begin({source, micDeviceId})            sync, returns at once, never throws
                 ├ snapshot PESettings (re-read from localStorage; no cross-window sync needed)
                 ├ B3 opens mic#2 (AGC off, AudioWorklet) + camera (best effort) in background
                 └ 10 Hz loop: FaceLandmarker + GestureRecognizer + motion → FrameFeatures[]  (K1)
                   every ~500 ms facade runs decide() on the timeline-so-far → LiveState.armed → chip
        (audioManager records and streams exactly as upstream; untouched)
hotkey up/tap
  └► stop-dictation ─► performStopRecording
        └─S1─► pe.end()   sync: camera+mic#2 tracks stopped NOW (LED off);
                          decide(timeline, cfg) → ModeDecision (K2) resolved in background
        STT runs (seconds)  ← the decision is ready long before STT finishes: zero added latency
  └► audioManager.processTranscription(text)
        └ cleanup route → processWithReasoningModel
              └─S2─► config.modeBlock = await pe.modeBlock()       (only if inferenceScope==="dictationCleanup")
                       └─S3─► getCleanupSystemPrompt(...) appends modeBlock; tuned profiles bypassed
              └ llama-server (local) → llmText      (or skipped / unavailable / error → llmText = null)
        └─S4─► pe.finalize({rawTranscript: text, llmText})
                 guard(llmText) fails or llmText == null  → rawTranscript + "\n\n" + snippet   (via:"snippet")
                 mode "none"                              → llmText ?? rawTranscript            (via:"passthrough")
                 else                                     → llmText                             (via:"llm")
                 trim, strip trailing newline (never auto-Enter)  → PromptResult (K3), kept as lastResult()
  └► upstream safePaste(text)  (unchanged)
  └─S5─► history save gets {mode, via} (S6 columns)  +  toast shows ModeChip(mode)  (never an emotion word)
```

Privacy invariant, enforced by structure: the only data leaving `capture/` is `FrameFeatures` (numbers). Only `mode`/`via` strings cross IPC (history). No module outside `capture/` may import `getUserMedia`, `drawImage`, `getImageData`, `toBlob`, `toDataURL` or `MediaRecorder` (one lint rule + one grep test). Recommended hardening: set `connect-src 'self'` in the production CSP of the dictation panel (today only `img-src` is restricted, `src/index.html:16` [V R01]) so a renderer bug cannot upload anything; unverified that no remaining feature fetches from the renderer after the strip.

---

## 2. Components, boundaries, ownership

"Lane" = unit of parallel work (maps 1:1 to a roadmap phase). Each lane owns disjoint paths, so PRs from different lanes cannot textually conflict except at the listed seams.

| Lane | Component | Owns (paths) | Talks to | Pure / impure | Test without Electron? |
|---|---|---|---|---|---|
| **WP0** | Contracts + thin fork import + stub facade | `src/promptengine/contracts.ts`, `index.ts` (stub), `FORK-DIFFS.md`, test-glob fix | all | pure | yes |
| **A** | Fork import (A0), leak fixes, strip, rebrand, local-first defaults | everything *outside* `src/promptengine/` (deletions), `electron-builder*.json`, `package.json` scripts | nothing in PE; obeys the freeze list (§3.2) | n/a | upstream's own tests |
| **B1** | Signal extractors | `signals/extract/*`, `signals/gestures/*` (normalise, k-NN, wave/circle) | emits K1 | **pure** | yes (recorded landmarker JSON, synthetic PCM/ImageData) |
| **B2** | Camera platform plumbing | `main/*`, `electron-builder.json` (`NSCameraUsageDescription`, entitlement), `scripts/download-mediapipe.js`, asar/extraResources | main process | impure | no (needs signed/entitled build) |
| **B3** | Capture loop | `signals/capture/*` (camera, MediaPipe, worklet, watchdog, dev fixture dump, K6 teacher) | B1 functions, K1, K6 | **impure** | only via Chromium fake-device flags, non-blocking |
| **C** | Mode engine | `engine/*` | consumes K1, emits K2 | **pure** | yes (fixtures; property tests: monotone in sensitivity) |
| **D** | Prompt layer | `prompt/*`, `scripts/pe-eval-rewrite.mjs` | consumes K2+K5, emits K3 strings | **pure** (eval script impure, dev-only) | yes (snapshots, fake `llmText`) |
| **E** | UI: tokens, pill extras, toast, chip, settings sections, history tag, gesture library, onboarding steps | `ui/*` | props = K3/K5/K6/`LiveState`; no stores of upstream | pure React | yes (render tests; dev-only sandbox route with fixtures) |
| **F** | Hotkeys: per-hotkey mode, second capture field, validator | `hotkeys/reducer.ts` (pure) + edits to `hotkeyManager.js`, `windowManager.js` dispatch, `hotkeyValidator.ts`, `HotkeysSection.tsx` | upstream IPC only (`toggle/start/stop-dictation`); **does not know PE exists** | reducer pure; wiring needs keyboards | reducer yes |
| **G** | Release CI | `.github/workflows/*`, `electron-builder*.json` publish/icons/updater | needs A0 | n/a | dry run on a branch |
| **I** | Integration (stub → real) | the seam edits S1-S6, S10 | all | n/a | e2e smoke |

### Component responsibilities (what each one refuses to do)

| Component | Owns | Does NOT |
|---|---|---|
| `capture/` (B3) | open/close mic#2 + camera; run both MediaPipe tasks on one `<video>`; per-user loudness baseline (persisted per `deviceId` [R09]); 3 s no-first-frame watchdog [R10]; emit `FrameFeatures`; dev fixture dump | decide a mode; know snippets; touch `audioManager`'s stream; store/send frames |
| `extract/` (B1) | math: RMS→z-score, VAD, whole-frame diff, wrist velocity in face-widths/s, head pose from the 4x4 matrix [R06], gesture k-NN/hold-time/majority vote [R07 R08] | any DOM/MediaPipe type |
| `engine/` (C) | score signals per utterance, sensitivity knob, hysteresis/debounce, nod/tilt/pause detection **from the timeline**, talking guard (down-weight mouth blendshapes while `speaking`) [R08 §7], priority/tie rules, gesture→mode map | clocks, I/O, randomness, strings shown to users |
| `prompt/` (D) | `modeBlock` text (wrapper + snippet), output guard, snippet fallback, paste normalisation, default snippets (written from R11/R12) | call the LLM, read settings, know about camera |
| `index.ts` (facade) | session lifecycle, snapshotting settings, running C every ~500 ms for `LiveState`, swallowing every exception | business logic (delegates to B/C/D) |
| `ui/` (E) | everything visual; the `ModeMeta` registry (label, icon, colour per `ModeId`) | read upstream stores; name an emotion anywhere |

---

## 3. The contracts and the seams

### 3.1 Contracts K1-K6 (`src/promptengine/contracts.ts`, no imports, JSON-serialisable)

Rules: additive changes only after WP0 (new optional field = fine; rename/removal = a contract PR that every lane reviews). Fixtures are K1 JSON, so one recorded clip serves B1 tests, C tests, and the UI's replay.

```ts
// ───────── ids (stored in SQLite + settings; snake_case on purpose) ─────────
export type BuiltinMode = "swarm" | "research" | "keep_going";
export type ModeId = BuiltinMode | "none" | `gesture:${string}`;   // custom gesture ids double as snippet ids

// ───────── K1  B → C (and fixtures, and live meters) ─────────
export type CameraState = "live" | "off" | "unavailable"; // unavailable = denied|busy|missing|no frame in 3 s
export const USED_BLENDSHAPES = [          // B may emit only these (keeps timelines small); adding a name is additive
  "browDownLeft","browDownRight","browInnerUp","mouthSmileLeft","mouthSmileRight",
  "mouthFrownLeft","mouthFrownRight","noseSneerLeft","noseSneerRight",
  "eyeSquintLeft","eyeSquintRight","jawOpen","eyeLookUpLeft","eyeLookUpRight",
] as const;

export interface FrameFeatures {           // one per processed tick, ~10 Hz
  t: number;                               // ms since begin()
  warmup?: boolean;                        // camera not delivering yet; face/gesture/handVel null, motion 0
  face: null | {
    blendshapes: Record<string, number>;   // MediaPipe names, 0..1, from the UN-mirrored frame
    headPose: { yaw: number; pitch: number; roll: number };      // degrees
  };
  gesture: null | { id: string; score: number }; // "Thumb_Up" (built-in label) | "gesture:swarm" (k-NN template)
  handVel: number | null;                  // peak wrist speed, face-widths/s (scale-invariant) [R09]; null = no hand
  motion: number;                          // whole-frame diff / session noise floor, >=0, ~1 = still (fallback signal) [R09]
  loudnessZ: number;                       // robust z vs this user+device baseline; 0 = usual speaking level
  speaking: boolean;                       // VAD; C derives pauses from it
}
export interface SignalTimeline {
  camera: CameraState;
  durationMs: number;
  frames: FrameFeatures[];                 // B caps at the last 120 s (~1200 frames); hands-free beyond that is "last 2 min"
}

// ───────── K2  C ─────────
export interface Evidence { signal: string; value: number; u: number; tStart: number; tEnd: number } // neutral names only ("loudness_p90","brow_down","pause_max")
export interface ModeDecision { mode: ModeId; confidence: number; evidence: Evidence[]; sensitivity: number }
export interface EngineConfig {
  sensitivity: number;                     // 0..1, default 0.6 (liberal) [R09]
  gestureMap: Record<string, ModeId>;      // gesture id → mode/snippet id; unmapped built-in labels are ignored
  disabled: ModeId[];                      // per-mode off switch (settings)
  priority: ModeId[];                      // tie-break order, see §9 decision 5
}
export type DecideMode = (tl: SignalTimeline, cfg: EngineConfig) => ModeDecision;   // pure; no Date/Math.random; empty → "none"

// ───────── K3  D, and what UI + SQLite receive ─────────
export type Snippets = Record<string, string>;                    // key = ModeId (never "none")
export interface FinalPrompt { text: string; via: "llm" | "snippet" | "passthrough"; rejected?: string }
export interface PromptLayer {
  modeBlock(d: ModeDecision, s: Snippets): string | null;        // hidden instruction block for the cleanup system prompt
  finalize(i: { rawTranscript: string; llmText: string | null; decision: ModeDecision; snippets: Snippets }): FinalPrompt;
}
export interface PromptResult { text: string; rawTranscript: string; decision: ModeDecision; via: FinalPrompt["via"]; at: number }

// ───────── K4  the facade the fork calls (the ONLY thing upstream code imports) ─────────
export interface LiveState { camera: CameraState; armed: ModeId }    // pill dot + chip while recording
export interface PromptEngineHost {
  begin(o: { source: "toggle" | "pushToTalk"; micDeviceId?: string }): void;   // sync, never throws
  end(): void;                                                                  // sync: tracks stopped immediately
  modeBlock(): Promise<string | null>;                                          // null on any failure / "none"
  finalize(i: { rawTranscript: string; llmText: string | null }): Promise<PromptResult>; // never throws; worst case = raw
  lastResult(): PromptResult | null;                                            // cleared by next begin()
  subscribe(fn: (s: LiveState) => void): () => void;
}
// DI factory so every lane tests the facade with fakes:
//   createPromptEngine({ capture, decide, prompt, settings, now })

// ───────── K5  data at rest (localStorage key "pe.settings.v1"; gestures exportable as a file) ─────────
export interface PESettings {
  version: 1; enabled: boolean; sensitivity: number; cameraEnabled: boolean; camDeviceId?: string;
  llmRewrite: boolean; snippets: Snippets; gestureMap: Record<string, ModeId>; disabled: ModeId[];
}
export interface GestureTemplate { id: `gesture:${string}`; label: string; vectors: number[][]; snippetId?: string } // 42-d kinivi-normalised [R07]
export interface GestureLibraryFile { version: 1; templates: GestureTemplate[] }

// ───────── K6  UI ↔ B for "Teach a gesture" and live meters (UI builds against a fake) ─────────
export interface GestureTeacher {
  start(o?: { camDeviceId?: string }): Promise<{ camera: CameraState }>;
  onFrame(cb: (f: FrameFeatures & { landmarks: number[] | null; recognized: string | null }) => void): () => void;
  captureSamples(n: number): Promise<number[][]>;        // n normalised vectors
  fromImage(img: Blob): Promise<number[] | null>;        // photo → one template vector (IMAGE mode)
  stop(): void;                                           // track.stop()
}
```

Notes on what changed versus the source reports (reconciliations are in §9): loudness is a z-score not 0..1; both `handVel` and `motion` are carried; mode ids are `keep_going`; D does not take an `llm` function; `evidence` is structured.

### 3.2 Seam register (every edit to an upstream file; mirror it in `FORK-DIFFS.md`)

| # | Upstream anchor (find by symbol) | Change | Size | Lane |
|---|---|---|---|---|
| S1 | `useAudioRecording.js` `performStartRecording` / `performStopRecording` (reached from `onStartDictation`/`onToggleDictation`/`onStopDictation`, `:1669,1842,1891`) | `promptEngine.begin(...)` / `promptEngine.end()` | 2 lines | I |
| S2 | `audioManager.js` `processWithReasoningModel` (`:3606`, the single funnel; called from `:3903,4079,4091,4428,4814,8139` [V]) | `if (config?.inferenceScope === "dictationCleanup") config = {...config, modeBlock: await promptEngine.modeBlock()}` | 3 lines | I |
| S3 | `config/prompts.ts` `getCleanupSystemPrompt` (`:25`), `BaseReasoningService.ts` (`ReasoningConfig.modeBlock?`, pass-through), `ai/inferenceProviders/local.ts` (treat `modeBlock` as "custom prompt" so tuned profiles are bypassed), `ReasoningService.ts ~:639` (skip `assertValidCleanupOutput` when `modeBlock`) | append `\n\n${modeBlock}` after **both** return paths | ~8 lines, 4 files | I |
| S4 | `audioManager.js` `processTranscription` (`:4190`) + a new `_cleanupApplied` flag set only at the success return of `processTranscriptionCore` (`:~4440`) | after Core returns: `finalize({rawTranscript:text, llmText: _cleanupApplied ? result : null})` and return its `.text` (after Chinese-script/English-spelling finalisers) | ~8 lines | I |
| S5 | `useAudioRecording.js` history save (`:1104/:1246`) and paste/toast (`:1344`) | read `promptEngine.lastResult()`; pass `{mode, via}` to save; show toast | ~8 lines | I |
| S6 | `database.js` (`ALTER TABLE ... ADD COLUMN mode, via`, same try/catch pattern as `:1410-1425`), `preload.js:175` (`saveTranscription` options), `ipcHandlers.js:3395` | additive columns + two option fields | ~12 lines | I |
| S7 | `main.js` / session setup | `setPermissionRequestHandler`/`CheckHandler` allowing `media` for our origin only [R10]; `protocol.registerSchemesAsPrivileged` **only if** the spike shows `file://` cannot stream-instantiate wasm [R06] | ~20 lines | B2 |
| S8 | `electron-builder.json`, `resources/mac/entitlements.mac.plist` | `NSCameraUsageDescription`, `com.apple.security.device.camera`, extraResources/asarUnpack for `.wasm`/`.task` | config | B2 |
| S9 | `hotkeyManager.js`, `windowManager.js` dispatch, `hotkeyValidator.ts:262`, `settingsStore.ts`, `HotkeysSection.tsx` | per-hotkey activation mode (two slots), remove `Alt+Space` from the reserved list, second capture field [R03] | ~60 lines | F |
| S10 | dictation-panel `App.jsx` (mount `<PEOverlay/>`), `ControlPanel` nav (one "Prompt Engine" entry), onboarding `flow.ts` (insert camera + try-it steps) | mounts only; all UI is ours | ~15 lines | I |
| S11 | `preload.js` (sandboxed: its only `require` is `electron` [V], so it cannot `require` our files) | inline ≤10 lines exposing `peAPI.cameraStatus/askCamera/openCameraSettings` | ≤10 lines | B2 |

**Freeze list for lane A (the strip may not delete, rename, or restructure these paths without a seam PR landing first):** `config/prompts.ts`, `BaseReasoningService.ts`, `ReasoningService.ts`, `ai/inferenceProviders/local.ts`, `audioManager.processWithReasoningModel` / `processTranscription` / `processTranscriptionCore`, `useAudioRecording.js` start/stop/complete handlers, `database.js` history save, `preload.js`/`ipcHandlers.js` `db-save-transcription`. **Conflict resolution rule:** seam PRs jump the queue (they total about 70 lines); the heavy strip rebases over them, not the other way round.

**Contradiction inside the reports that matters to lane A:** R02 lists `ReasoningService`/`BaseReasoningService`/`services/ai/` as removable "cloud LLM providers" while keeping only `localReasoningBridge.js`, but the dictation cleanup path runs `audioManager → ReasoningService.processText → ai/inferenceProviders/local.ts → process-local-reasoning` [V R04]. The strip must prune cloud providers *inside* those files and keep the local path, not delete them.

---

## 4. Directory structure

```
src/promptengine/                       # ours only; strip never touches it
├── contracts.ts                        # K1-K6 (types + USED_BLENDSHAPES). Single source of truth.
├── index.ts                            # createPromptEngine(deps) + `promptEngine` singleton (K4)
├── settings/{defaults.ts,store.ts}     # PESettings defaults; small zustand store over localStorage
├── signals/                            # lane B
│   ├── extract/{loudness,vad,motion,pose,blendshapes}.ts     # B1 pure
│   ├── gestures/{normalize,knn,dynamic,library}.ts           # B1 pure (kinivi-style 42-d, hold-time, vote)
│   └── capture/{capture,camera,mediapipe,loudness.worklet.js,watchdog,teacher,devDump}.ts   # B3 impure
├── engine/{decide,scoring,nod,pauses,defaults,meters}.ts     # lane C pure
├── prompt/{modeBlock,guard,finalize,normalize,snippets.default}.ts   # lane D pure (defaults as .ts, not JSON)
├── ui/                                 # lane E
│   ├── tokens.css  modeMeta.ts  PEOverlay.tsx  ModeChip.tsx  CameraDot.tsx  Toast.tsx
│   ├── settings/{ModesEditor,Sensitivity+Meters,Gestures+Teach,Hotkeys,Models}.tsx
│   ├── history/{ModeTag,Filters}.tsx   onboarding/{CameraStep,TryItStep}.tsx
│   └── sandbox/                        # dev-only route that renders every component from fixtures
├── hotkeys/reducer.ts                  # lane F pure state machine (toggle vs hold, debounce)
└── main/{cameraPermissions,protocol}.js    # lane B2, CommonJS (main is CJS JS)
scripts/{pe-eval-rewrite.mjs,download-mediapipe.js}
test/promptengine/{signals,engine,prompt,ui,hotkeys}/**   fixtures/*.json (K1 timelines, landmarker dumps)
FORK-DIFFS.md                           # the seam register above, kept current
```

Rules that keep lanes decoupled: pure modules use **relative imports only** (no `@/` alias, so `tsx` runs them with zero config); nothing outside `capture/` imports MediaPipe or touches `navigator.mediaDevices`; nothing in `engine/` or `prompt/` imports React, Electron or `window`; defaults are `.ts` constants. Test runner is the fork's `node:test` + `tsx`; its glob is `test/**/*.test.js` only [R20], so WP0 adds `"test/**/*.test.ts"` as a second pattern (brace expansion in `--test` globs is unverified, so use two patterns).

---

## 5. Patterns to follow

### Pattern 1: Walking skeleton with stub seams
**What:** WP0 wires S1-S6 to a stub facade (`modeBlock()` returns `null`, `finalize` returns `llmText ?? rawTranscript`, `lastResult` returns mode `"none"`). Each lane then swaps one stub for the real thing.
**Why:** integration risk (the part that usually kills parallel plans) is retired on day 1, in the un-stripped fork where the tests already exist. A property test enforces "PE disabled ≡ upstream output".

### Pattern 2: Record once, replay forever
**What:** a dev-only flag (`PE_DUMP_TIMELINE=1`) makes B3 write the K1 `SignalTimeline` (landmark numbers only, never pixels) for each recording. Trimmed clips are committed as fixtures. C's thresholds, the live-meter UI and the Windows smoke test all consume the same JSON.
**Why:** all of C's thresholds are guesses until real faces and voices exist [R06 R09: "no published thresholds"]; this is the only way to tune without a camera in CI.

### Pattern 3: Snapshot per session
`begin()` reads `PESettings` once and the session uses that snapshot. No cross-window settings sync is needed (the control panel only writes localStorage), and a session is deterministic.

### Pattern 4: Fail to upstream behaviour
Every facade method is wrapped; any exception → `none` / `null` / raw. Camera failure → `camera:"unavailable"` and an audio-only decision (loudness for Swarm, pauses for Research). LLM absent/failed/guard-rejected → snippet fallback. Never block paste, never auto-press Enter [R19].

### Pattern 5: Hold the camera only while recording
Open on `begin`, `track.stop()` on `end` (not `enabled=false`) [R10]. Models lazy-load on first `begin` and are closed after ~5 min idle (mirrors llama-server's 5 min idle [R04]); this reconciles R10's "pre-warm" with R14's "idle RAM near zero". Frames flagged `warmup` until the first frame; recording never waits on the camera.

### Pattern 6: One loop, one video, CPU delegate
One `<video>`, one `setInterval(100)` loop (not rAF), both MediaPipe tasks on it, hands at ~15 Hz and face at ~10 Hz interleaved, `delegate:"CPU"` first with GPU as an opt-in [R06 R07 R18]. Create tasks once; recreate on `webglcontextlost`; wrap `close()` in try/catch [R06].

### Pattern 7: Mic#2 for loudness
B3 opens its **own** microphone stream with `autoGainControl/noiseSuppression/echoCancellation:false` for the loudness meter, so it needs zero edits to `audioManager`'s recorder and cannot degrade STT [R09 §1]. Unverified: that Chromium applies a second constraint set independently of the STT stream on the same device (spike). Fallback: an `AudioWorklet` tap on the existing stream, which means one more upstream seam.

---

## 6. Anti-patterns

| Anti-pattern | Why bad | Instead |
|---|---|---|
| Carry modes through Tone & Style / `customStyle` (R01's `consumeToneStyle` idea) | its suffix says "Restyle only; do not add or remove information", is gated on tone settings and off by default [V R04]; modes must add content | dedicated `modeBlock` (S3) |
| Second LLM pass for the mode | doubles a 1-9 s latency (derived, R13) | one pass; mode is part of the cleanup system prompt |
| Use the shipped tuned cleanup models (`openwhispr-text-edit-*`) for modes | they "can't follow other instructions" [R04]; their weights are **AGPL-3.0** [R13], at odds with the MIT/no-GPL constraint | general instruct model (Qwen3.5-2B Q4_K_M default, 0.8B weak-machine fallback); remove tuned models from registry/setup table in lane A |
| Pass frames or canvases between modules | privacy and perf | K1 numbers only |
| Put thresholds in B or settings UI | un-testable, spread out | thresholds only in `engine/defaults.ts`, scaled by one `sensitivity` |
| Edit upstream files for new features | permanent merge debt | only the S1-S11 seams |
| Wholesale merge of upstream after the strip | the strip is a permanent huge diff | hard fork with attribution; cherry-pick STT/security/hotkey/paste fixes only [R20] |
| Name or imply an emotion in output, evidence strings, toast or history | project constraint; also the legal/ethical risk in R17 | neutral signal names and action-oriented mode names |
| Auto-press Enter, chunk-paste, or restore the clipboard after an unconfirmed paste | runs commands, loses text [R19 #1174 #3034] | single paragraph, trimmed, no trailing newline; unconfirmed paste keeps text on clipboard |
| Ad-hoc signing (`identity:"-"`) for mac builds | camera resolves "live" but no frames, no prompt [R10 #9529] | `identity:null` unsigned, or a real Developer ID |

---

## 7. Build order

### 7.1 Dependency graph

```
        contracts.ts  (1 h; unblocks STARTING every lane — needs no fork)
              │
        A0 verbatim fork import (hours)  ← only gate for MERGING code into src/
              │
        WP0 stub facade + S1-S6 stub seams + test glob + Linux PR gate (≈1 day total with A0)
              │
 ┌─────┬──────┼──────┬───────┬───────┬────────┬──────────┐        (all of these run concurrently)
 A      B1     C      D       E       F        G
strip  extract engine prompt  UI     hotkeys  release CI
(leaf  +B2     (fix-  +eval   (props,  (reducer  (first unsigned
first) plumbing tures) harness sandbox)  + wiring) installer of the
 │      │                                                 rebranded UN-stripped build)
 │      B3 capture spike (real Electron 43 + camera, both OSes) ── records fixtures ──► tunes C
 │
 └──────────────── I: integration swaps stub → real, seam by seam ───────────────┐
                                                                                  ▼
                                      tuning on real clips, Windows verification, LLM eval, RC releases
```

### 7.2 The single blocker and how it shrinks

**Blocker: WP0 (A0 + contracts + stub seams).** Nothing can *land in the app* before the repo contains the fork and `src/promptengine/` has a home.

Shrink it:
1. **Write `contracts.ts` first.** It needs no fork. B1, C, D, E components and F's reducer can start on branches immediately and merge once A0 lands.
2. **A0 is a verbatim import at the pinned upstream commit.** No deletions, no rebrand beyond name strings. Verify with `npm ci`, `typecheck`, a test subset on a Linux runner. Keep LICENSE + add NOTICE (MIT attribution).
3. **Stub seams next day** (S1-S6 behind the no-op facade), so later lanes only replace implementations.
4. **The strip never blocks features.** It runs as a stream of small leaf-first PRs under the freeze list. Only three things genuinely wait for it: the "nothing leaves your machine" claim (A1 leak fixes), installer size/CI time, and a clean settings/onboarding shell for E to mount into. E avoids the third by building standalone sections and mounting with one nav line (S10).
5. **Prove the release pipe early:** G ships an unsigned installer of the *un-stripped, rebranded* fork in week 1 (upstream's `prebuild` chain downloads yt-dlp/qdrant etc. but works). That retires the CI/native-helper/unsigned-distribution risk before features exist.

### 7.3 Lanes: start / merge / hardware / definition of done

| Lane | Can start | Merges after | Needs real hardware | Done when (without any other lane) |
|---|---|---|---|---|
| WP0 | now | none | no | stub facade + PE-off≡upstream property test green on Linux CI |
| A | after A0 | A0 | no | A1 first: updater repointed/disabled, registry mode bundled, force local/guest, `AUTH_URL` gone; then leaves (mobile, docs, non-`en` locales, billing UI), calendars, meetings (shrinks native CI), notes/qdrant, agent/chat/connectors, cloud STT/LLM routing, last stubs for policy/auth/cloudApi [R02]. Each step = 1 PR, lint+vite build+dictation smoke |
| B1 | contracts | A0 | no | extractors reproduce expected `FrameFeatures` from recorded landmarker JSON, synthetic PCM, synthetic `ImageData` |
| B2 | A0 | A0 | **yes** (entitled mac build, Windows) | permission status/ask/deep-link IPC; `NSCameraUsageDescription`+entitlement; wasm/.task packaged and loadable |
| B3 | B1 + B2 | A0, B1 | **yes** | spike answers (§10 items 1-4); camera opens on key-down, closes on key-up, falls back to audio-only; dev dump produces fixtures |
| C | contracts | A0 | no | table + property tests on synthetic fixtures; re-tuned on real fixtures later |
| D | contracts | A0 | eval only | snapshots per mode; guard rejects answer/duplicate/over-long/dropped-number outputs; `pe-eval-rewrite.mjs` runs the 30-prompt set against llama-server on 3 machine classes; model default chosen |
| E | contracts + design research (R15 R16 done) | A0 | no | every component renders from fixtures in the sandbox route; a11y/contrast checked; no emotion words (a test greps the strings) |
| F | contracts | A0 | **yes** (both OSes) | pure reducer tests; both bindings active at once; `Alt+Space` accepted; conflict toast on failed `register()`; 5-minute Windows test of Alt+Space |
| G | A0 | A0 | runners | tag push builds mac arm64 + x64 + win and attaches installers to a GitHub Release |
| I | WP0 | the lane it integrates | partly | swaps stub → real one seam at a time, e2e smoke with fake camera flags (non-blocking) |

### 7.4 Waves (suggested roadmap phases)

| Wave | Contents | Parallelism |
|---|---|---|
| 0 | WP0 | sequential, about 1 day |
| 1 | A (long-running), B1, B2, C, D, E-components, F, G; B3 spike starts as soon as a dev build runs | 7-8 lanes concurrently |
| 2 | I: real facade (B3→C→D), prompt seam (S2-S4), history columns (S6), pill/toast mount (S5, S10), settings sections, hotkey wiring, onboarding steps (registered into `flow.ts` here, not earlier, because the strip edits that file) | up to 5 concurrent, disjoint seams |
| 3 | tuning on recorded clips; Windows pass (AltGr, elevated windows, VS Code/Windows Terminal paste matrix [R18 R19]); LLM eval and default model; sign/notarise later | mostly sequential, hardware-bound |

### 7.5 True critical path

`A0 → dev build runs → B3 camera/wasm spike on packaged Electron 43 (mac + win) → fixtures recorded → C thresholds tuned → liberal-but-not-random modes`. The lanes C, D, E, F finish early on synthetic data; the product feels right only after the last step. Schedule the spike in the first week.

---

## 8. Reconciliations between source reports

| Conflict | Resolution here |
|---|---|
| R01: carry the mode via `consumeToneStyle`/`customStyle` (3 lines) vs R04: don't, use a dedicated field | **R04 wins** (`modeBlock`). R01 itself noted a dedicated param is cleaner. Tone & Style says "do not add information" and is gated by tone settings. |
| R04 passes `modeInstruction` through config at 3+ sites; R20 puts an `applyMode` call in `prompts.ts` | One funnel: `processWithReasoningModel` (S2) fills `config.modeBlock`, `getCleanupSystemPrompt` appends it (S3). D owns the wrapper text, so prompt tuning stays in our folder. |
| R20's `Rewrite(input, llm)` calls an injected LLM vs R04's reuse of the existing cleanup pass | D builds strings and guards output; the LLM call stays in OpenWhispr's path. No second pass. |
| R13: deterministic cleanup first, then an instruct pass; tuned cleanup models | v1 single pass with a general instruct model; tuned models rejected (mode-hostile and AGPL weights). Two-stage is a later optimisation if eval shows quality loss. |
| R09: landmark velocity beats frame differencing; R20 contract only had `motion` | K1 carries `handVel` (primary) and `motion` (fallback, low weight). The wrist landmarks already come from the Gesture Recognizer, so `handVel` is free. |
| R20: loudness 0..1 "per-user-calibrated" vs R09: robust z-score | K1 `loudnessZ`. B owns calibration (persisted baseline per `deviceId`), C owns thresholds in z units. |
| R09 `keep_going` vs R20 `keepGoing` | `keep_going` (stored in SQLite/JSON). |
| R09 structured evidence vs R20 `string[]` | structured `Evidence[]` (needed for the debug panel and "which signal tipped it"). |
| R09: priority swarm>research>keep, but prose prefers research on a tie; PROJECT lists Swarm first | **Open owner decision.** Recommendation: a gesture always wins; otherwise on a near-tie (<0.15) prefer `research` over `swarm`, because acting with less information is the costlier error. It is just `EngineConfig.priority`, so it is not a blocker. |
| R10: dedicated 1x1 capture window vs R01: same renderer | Dictation panel (verified: visible during recording, `focusable:false`, throttling off). 1x1 window only if the spike fails. |
| R10: pre-warm models vs R14: idle RAM near zero | Lazy load on first use, close after ~5 min idle. |
| R09: one stream feeds meter and STT vs "do not edit audioManager" | Separate mic#2 (AGC off) for loudness; zero audioManager edits. Spike to confirm independence. |
| R03: Alt+Space should work on Windows via `RegisterHotKey` vs R18: use another Windows default | Keep the PROJECT default (Alt+Space) with a failed-`register()` fallback to `Ctrl+Alt+Space`; both unverified until a real Windows test. |
| R15: toast has Undo vs R19: never auto-Enter, restore only after confirmed read | v1 toast has no Undo (not in K3); `PromptResult.rawTranscript` keeps the door open for "paste without mode" later. |
| R05: updater repoint vs R05/R02: no signing, so mac auto-update fails | Disable the updater (or show "new version on Releases") until a Developer ID exists. |
| R15 notes the gesture capture flow assumed Model Maker | superseded by R07/R08: in-app k-NN over normalised landmarks (K5/K6), no Python and no `.task` training. |

---

## 9. Open decisions for the owner (do not block parallel work)

1. Tie priority `research` vs `swarm` (above).
2. Whether camera-off voice-only mode keeps `swarm` (loudness/motion-free) enabled; recommended yes, with the frown/gesture inputs simply absent.
3. Whether the custom "swarm" gesture is a static pose (k-NN covers it) or circular motion (dynamic detector, `signals/gestures/dynamic.ts`); undefined until the photos arrive.
4. Default model download size at first run (~1.3 GB for Qwen3.5-2B): bundle nothing, download in onboarding with real sizes [R17]. MediaPipe `.task` files (3.8 + 8.4 MB) are bundled in the installer.
5. Whether `Undo` is wanted at all (needs paste-helper support; not in v1 contracts).

---

## 10. Spikes and unverified items, in the order they should run

| # | Spike (owner) | Question | If it fails |
|---|---|---|---|
| 1 | B3: packaged Electron 43, mac arm64 + win x64 | Do the MediaPipe WASM + `.task` load from the bundle (file://, `modelAssetBuffer`, or a privileged scheme)? ms per `detectForVideo` for both tasks at 10 Hz? [R06 R10] | switch asset serving (S7), reduce hand rate |
| 2 | B3: dictation panel as host | Is the panel always visible and un-occluded during a recording (is there a setting that hides the pill while recording)? Does `setInterval` hold 10 Hz? Time from `getUserMedia` to first frame, both OSes? | use the 1x1 `showInactive()` window fallback [R10] |
| 3 | B3: mic#2 | Does a second `getUserMedia` with AGC off leave the STT stream's processing unchanged? | tap the existing stream with a worklet (one more seam) |
| 4 | B2: entitlements | Does `identity:null` or Developer ID deliver frames on a hardened-runtime build (`com.apple.security.device.camera`, helper split)? [R10] | never ship ad-hoc signed |
| 5 | F: Windows | Does `globalShortcut.register("Alt+Space")` swallow the system menu? AltGr layouts and Right Alt? [R03 R18] | `Ctrl+Alt+Space` default on Windows |
| 6 | I/S2: funnel check | Do `:4814` and `:8139` both go through `processWithReasoningModel` with `inferenceScope==="dictationCleanup"`? Do all other cleanup paths use it? | add the same 3 lines at the extra site |
| 7 | D: LLM eval | Latency and fidelity of Qwen3.5 0.8B/2B on M1, M3, CPU-only Windows (derived table in R13, not measured). Does the model carry the intent into the text when it must also "not answer the transcript"? | snippet fallback becomes the default on weak machines |
| 8 | A: local-only | Does the app boot with sign-in absent and `localOnly` forced? Can `localOnly` be forced without MDM? [R02] | stub auth/policy first |
| 9 | I: paste | Does Claude Code treat a pasted (collapsed) prompt as less trusted so the Swarm text is ignored? [R19] | keep prompts short and inline (about 700 chars) |
| 10 | E: toast host | In-panel toast (needs the panel to stay visible about 3 s after paste) vs notification window (`windowManager.js:2523`) | whichever keeps focus on the target |

Also carried forward as unverified: whether local-LLM cleanup is on by default (cloud is the default `cleanupMode` [V R04], so lane A must flip it to local and preselect a model or modes silently fall to the snippet); analytics defaults (R02 found no SDK; do not print "no telemetry" until the lockfile is checked); the licence of the `openwhispr-cleanup-*` repos (R13); Mac CI runners have no camera (fake-device flags only, unverified in Electron 43).

---

## 11. Scalability considerations (desktop: machine class, not user count)

| Concern | Weak Windows laptop (8 GB, CPU only) | Apple Silicon M1-M3 | Long hands-free session (10 min) |
|---|---|---|---|
| MediaPipe (CPU, 10 Hz, 2 tasks) | likely the tightest budget; cap to 8-10 Hz, drop hand rate to ~5 Hz; GPU delegate can hard-fail on Intel iGPUs so default CPU [R18] | comfortable (15-40 ms/frame estimate, unmeasured [R06]) | same |
| LLM rewrite latency | 0.8B: ~3-5 s, 2B: ~6-9 s (derived [R13]); auto-select by measured tok/s on first run, offer "LLM off" (snippet only) | 0.8B ~1-2 s, 2B ~2-5 s | n/a |
| Idle RAM | models closed after ~5 min; llama-server idle-unloads at 5 min [R04] | same | same |
| Timeline memory | cap 120 s ≈ 1200 frames x ≤14 blendshapes ≈ a few MB | same | only the last 2 min feeds the decision (documented limit) |
| Camera contention | Windows camera is exclusive: Zoom/Teams → audio-only toast [R10] | mostly shareable | same |

---

## 12. Integration points summary

| Boundary | Mechanism | Contract |
|---|---|---|
| Fork → PE | 5 sync/async calls on `promptEngine` from S1, S2, S4, S5 | K4 |
| B → C | in-process array | K1 |
| C → D | in-process value | K2 + K5 snippets |
| PE → LLM | existing `process-local-reasoning` IPC with a longer system prompt | string (`modeBlock`) |
| PE → history | existing `db-save-transcription` + two columns | `{mode, via}` strings |
| UI ↔ capture (settings only) | `GestureTeacher` | K6 |
| Settings storage | localStorage `pe.settings.v1`, `pe.baseline.v1`, `pe.gestures.v1` (+ import/export file) | K5 |
| Renderer → main (new) | `peAPI.cameraStatus/askCamera/openCameraSettings` | 3 channels |
| Hotkeys → app | unchanged upstream IPC (`toggle/start/stop-dictation`); F never imports PE | none |

## Sources

- Topic reports in `.planning/research/topics/`: 01 (flow + seams), 02 (strip plan), 03 (hotkeys), 04 (cleanup prompt injection), 05 (build/release), 06 (MediaPipe face), 07 (gestures), 08 (prior art), 09 (signals + fusion), 10 (Electron camera), 11-12 (prompting wording), 13 (local LLM), 14-17 (competitors, UI, design, onboarding), 18 (Windows), 19 (paste targets), 20 (architecture + testing). Their own sources are listed there.
- Re-verified in the fork clone this session (read-only): `src/helpers/windowConfig.js:179-205` (panel config), `src/helpers/audioManager.js` (`processWithReasoningModel :3606` and its six call sites, cleanup config `:505-525`, `processTranscription :4190`, no existing `_cleanupApplied`), `preload.js:1` (only `require("electron")`), `src/hooks/useAudioRecording.js` (start/stop handlers, paste at `:1344`).
