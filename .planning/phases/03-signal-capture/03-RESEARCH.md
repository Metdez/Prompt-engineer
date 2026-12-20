# Phase 3: Signal Capture - Research

**Researched:** 2026-12-20
**Domain:** In-renderer webcam + mic capture, MediaPipe Face Landmarker / Gesture Recognizer (CPU wasm), pure-TS signal extractors, privacy guarantees, Electron 43
**Confidence:** MEDIUM-HIGH for API shapes, load paths and telemetry (measured or read this session); MEDIUM for hidden-window behaviour; LOW for anything needing a real camera, a packaged build, a quarantined download, or Windows (all "not run", listed below).

> **Provenance of measurements.** Items tagged `[MEASURED: e43-spike]` come from a **throwaway Electron 43.10.1 app on this Mac (Apple M5 Max, arm64, Chromium 150.0.7871.250)**, run from a scratch folder outside the repo. It used Chromium's **fake** camera/mic switches (`use-fake-device-for-media-stream`, `use-fake-ui-for-media-stream`), so no real camera or mic frames were involved, and public Google sample images for face/hand results. It was an **unpackaged** app loading a `file://` page. The coordinator stopped it mid-run because it opened visible windows on the owner's screen. It has been killed and was not relaunched. Everything it did not finish is listed under "Spikes not run". Treat the numbers as an M5 Max best case, not a target-machine budget.

<user_constraints>
## User Constraints (from CONTEXT.md)

No `03-CONTEXT.md` exists (phase directory was empty; `/gsd-discuss-phase` not run). Constraints come from `CLAUDE.md`, `.claude/CLAUDE.md` and `ROADMAP.md` and are binding:

### Locked Decisions
- **Fully local.** No cloud, accounts or telemetry; nothing leaves the machine.
- **Camera only while recording.** No image or video is ever stored or sent; only numbers leave the capture code.
- **Never name an emotion** (signal names, logs, UI, evidence, tests). Neutral names only: `loudness_p90`, `brow_down`, `pause_max`.
- **Stack:** Electron 43.x (no bump), `@mediapipe/tasks-vision` exact `1.5.0`, **`delegate: "CPU"`**, one video + one `setInterval` loop, no GPU path in v1; `node:test` + `tsx` (no vitest/jest); TypeScript 6.x; pure modules use relative imports only.
- **Contracts K1/K6 are fixed after Phase 1** (additive only). Phase 3 emits K1 `FrameFeatures` / `SignalTimeline` and implements K6 `GestureTeacher`.
- **Path ownership (Phase 3 only):** `src/promptengine/signals/extract/**`, `src/promptengine/signals/capture/**` (also the K6 teacher and live-meter source), `src/promptengine/main/**`, `scripts/download-mediapipe.js`, `resources/mediapipe/**`, `test/promptengine/signals/**`, `spikes/capture/**`. Anything else is a seam PR of 20 lines or fewer, logged in `FORK-DIFFS.md`.
- **Camera on key-down, `track.stop()` on key-up; never `track.enabled=false`; never a persistent/pre-opened camera.** Pre-warm models only.
- **Camera failure never blocks recording or paste**: fall back to voice-only, tell the user once.
- **Mac and Windows only.** No regulatory/compliance work (owner decision).
- **Pull requests only; no commit by this research agent.** Project folder name ends with a space: always quote paths; GSD commit tool fails here, use plain `git`.

### Claude's Discretion
- Hidden-window strategy (dictation panel vs 1x1 window) as decided by the spike.
- Asset delivery mechanism (custom scheme vs buffer vs `file://`) as decided by the spike.
- Loop cadences, adaptive scheduling, extractor internals, fixture format details.

### Deferred Ideas (OUT OF SCOPE)
- Gesture classification (k-NN, hold gates, mapping) is Phase 4; Phase 3 only calls the Phase 4 classify function through a stub seam and emits built-in labels.
- Mode decisions, thresholds (Phase 5), prompt layer (6), UI (7), hotkeys (8), wiring into the facade (9), tuning on real recordings (10).
- GPU delegate, Developer ID signing, Playwright merge gate.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SIG-01 | Loudness vs user baseline; long pauses | AudioWorklet from Blob URL verified at 19.3 msg/s with AGC off `[MEASURED: e43-spike]`; upstream stream already has AGC/NS/EC off `[VERIFIED: microphoneSelection.js:12-17]`; median/MAD z-score and VAD design below |
| SIG-02 | Facial movement and head pose via Face Landmarker | Exact result shape, 52 blendshape names with `_neutral` first, column-major matrix confirmed `[MEASURED: e43-spike]`; pose formulas |
| SIG-03 | Built-in hand gestures incl. thumbs-up via Gesture Recognizer | Result keys, labels, `Thumb_Up`/`Victory` recognised on public samples `[MEASURED: e43-spike]`; landmarks come free for velocity |
| SIG-04 | Hand speed + whole-frame motion | Wrist velocity in face-widths/s formula; 64x48 diff cost 1-2 ms `[MEASURED: e43-spike]` |
| SIG-05 | No camera / denied / busy -> voice-only, told once | Error-name map, `enumerateDevices` check, first-frame watchdog, `getMediaAccessStatus`; fake-device path verified |
| SIG-06 | Models + runtime ship in the installer, nothing fetched at run time | Offline load paths verified unpackaged; **default fileset hits gstatic**; **MediaPipe posts telemetry to `odml.pa.googleapis.com`**: must be blocked |
| PRIV-01 | Camera only while recording, released on end | Open on begin, `track.stop()` -> `readyState "ended"`, `stream.active false` `[MEASURED: e43-spike]`; test design |
| PRIV-02 | No image/video written or sent; numbers only | Forbidden-API grep test, numbers-only fixture test, telemetry block, CSP/webRequest design |
| PRIV-03 | One switch turns camera off entirely | `cameraEnabled:false` -> `getUserMedia({video})` never called; injectable `mediaDevices` test |
</phase_requirements>

## Summary

Phase 3 is two halves with very different risk. The **pure half** (`signals/extract/**`: loudness z-score, VAD/pauses, nod/tilt inputs, head pose, wrist velocity, frame diff, blendshape selection) is plain TypeScript tested with `node:test` on JSON fixtures and needs no Electron. The **impure half** (`signals/capture/**` + `main/**`) owns camera, two MediaPipe tasks, an AudioWorklet, a watchdog and the privacy boundary. The second half is where every real surprise lives, and four of them were found this session.

**Four findings that change the plan.** (1) `@mediapipe/tasks-vision` 1.5.0 **sends telemetry**: every task creation and every `close()` triggers a POST to `https://odml.pa.googleapis.com/v1/log` (also flushed every 60 s). It cannot be disabled by an option. The app must block it in the main process (`session.webRequest.onBeforeRequest`, verified harmless: all tasks kept working with the request cancelled), or "nothing leaves the machine" is false. (2) With **no base path, `FilesetResolver.forVisionTasks()` returns gstatic URLs** and sets `crossOriginStorage:"*"`; always pass an explicit base path. (3) A **single non-increasing timestamp permanently breaks a task** (every later call errors), and **calling a task after `close()` aborts its wasm instance**; both need guard code. (4) **Per-tick cost is large**: on an M5 Max, one Face call is 4-19 ms and one Gesture call 22-41 ms, so face + gesture at the planned rates is roughly half a core on the fastest Mac; on a mid-range Windows laptop it will not fit in a 100 ms tick without adaptive scheduling or a Worker.

Good news, all measured: wasm/`.task` loading works from a `file://` page, from a privileged custom scheme and from Blob URLs in Electron 43.10.1 (unpackaged); the 4x4 matrix is `{rows, columns, data:number[16]}` and **column-major** (translation at indices 12-14); Chromium's fake-device switches work in Electron 43 (a CI smoke path exists); an AudioWorklet created from a Blob URL runs at ~19 Hz on a `file://` page, exactly how upstream already builds its own worklet; and upstream's recording constraints **already disable AGC/NS/EC**, which removes most of the "second mic stream might hurt STT" worry.

**Primary recommendation:** Build `extract/` first as pure, fixture-tested functions; build `capture/` as one DI-friendly module (`createCapture({mediaDevices, mediapipe, clock})`) that is the only importer of `getUserMedia`/canvas APIs; serve MediaPipe assets through a privileged `peasset://` scheme from `main/` (verified working) with explicit base paths; block `odml.pa.googleapis.com` and all non-app http(s) from the dictation session; run the loop with `setInterval` and an adaptive scheduler; make the first plan the four ROADMAP spikes, re-run on **packaged** builds with the owner present for anything that touches the camera.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Camera open/close, frame sampling, MediaPipe inference | Browser/Client (dictation-panel renderer) | Main (permission status/deep links only) | Frames must never leave the renderer heap; `getUserMedia` and wasm run in the sandboxed renderer `[CITED: .planning/research/ARCHITECTURE.md §1.1]` |
| Mic loudness (AudioWorklet) | Browser/Client | — | Audio thread; Blob-URL worklet like upstream |
| Extractors (RMS->z, VAD, pose, velocity, diff) | Browser/Client, **pure TS** | — | No DOM types; testable without Electron |
| Asset serving (wasm, `.task`) | Main process (`peasset://` handler) | Build script (`scripts/download-mediapipe.js`) | Main knows `process.resourcesPath`; renderer does not |
| Permission handlers, telemetry block, camera permission IPC | Main (`src/promptengine/main/`) | Preload (<=10 inline lines, seam S11) | Session-level hooks live in main |
| Baseline persistence (per `deviceId`) | Browser/Client (`localStorage`) | — | Same store pattern as `pe.settings.v1`; no IPC |
| Privacy enforcement | Test/CI (grep + fake-media tests) | Main (webRequest block) | Structural guarantee plus a runtime net |
| Mode decisions from the timeline | NOT this phase (Phase 5) | — | Phase 3 only emits K1 numbers |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@mediapipe/tasks-vision` | **1.5.0 exact** | Face Landmarker + Gesture Recognizer, one wasm runtime | Apache-2.0 Google package, in STACK.md; API shape read from the package's own `vision.d.ts` `[VERIFIED: tarball vision.d.ts, read this session]` |
| `face_landmarker.task` | float16 "latest" | Face model, **3,758,596 bytes**, sha256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` | `[MEASURED]` download + hash from `storage.googleapis.com/mediapipe-models/...` today |
| `gesture_recognizer.task` | float16 "latest" | Hand model, **8,373,440 bytes**, sha256 `97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482` | same. "latest" can change: pin by hash, fail the build on mismatch |
| wasm runtime | from the package | `vision_wasm_internal.js` (345,233 B) + `vision_wasm_internal.wasm` (13,793,926 B) | Ship only these two; skip the 18 MB `mask_tracker_*` and `*_module_*` pairs `[VERIFIED: tarball wasm/ listing]` |
| Web Audio `AudioWorklet` | platform | RMS dBFS at ~20 Hz | Verified 19.3 msg/s, AGC/NS/EC reported false `[MEASURED: e43-spike]` |
| `node:test` + `tsx` | existing | Pure-extractor tests | Fork's runner; test glob is `test/**/*.test.js` at `package.json:81` so Phase 1 must add the `.ts` pattern |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Node built-ins (`https`, `crypto`, `fs`) | Node 24 | `scripts/download-mediapipe.js` (download, sha256 check, copy wasm) | Always; adds no dependency |
| Electron `protocol`, `net`, `session` | 43.10.1 | `peasset://` scheme, webRequest block, permission handlers | In `src/promptengine/main/` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `peasset://` scheme | `file://` base path (worked unpackaged) | Needs the renderer to know the on-disk location; packaged asar/`resources` layout untested. Keep scheme as primary, `file://` as the simple fallback to try first in the spike |
| `peasset://` scheme | Blob URLs from bytes read in main | Works (A6 passed) but copies 14 MB through IPC; only if the scheme fails when packaged |
| Face+Gesture on main thread | Worker | Only if measured jank on target hardware; adds ImageBitmap transfer and untested loader path |
| `setInterval` loop | `requestVideoFrameCallback` | rVFC fired ~50-60 times per 7 s at 15 fps and follows the render cycle; never the driver |

**Installation:** none new. `@mediapipe/tasks-vision@1.5.0` is pinned by Phase 1. Models/wasm come from `node scripts/download-mediapipe.js` (build time, sha256-pinned, into `resources/mediapipe/`).

**Version verification:** `npm view @mediapipe/tasks-vision version` returned `1.5.0`, `license Apache-2.0`, no `postinstall`, first published 2022-11-14, `1.5.0` published 2026-12-18; `1.5.1-rc.20261220` exists and must not be used `[VERIFIED: npm registry]`.

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `@mediapipe/tasks-vision` | npm | package 4 yrs (first publish 2022-11-14); version 1.5.0 is 2 days old | 9,454,297/wk | no `repository` field in package.json (homepage mediapipe.dev; GitHub repo google-ai-edge/mediapipe per STACK.md) | **SUS** (`too-new`, `no-repository`) | Flagged. `@mediapipe/tasks-vision` [WARNING: flagged as suspicious by the legitimacy seam — verify before using.] Context: nine `@google.com` maintainers, Apache-2.0, no postinstall script, huge download count, so this reads as a false positive from a brand-new version of an old package. Phase 1 owns the install; the planner should add a `checkpoint:human-verify` (compare the tarball integrity hash, `npm view @mediapipe/tasks-vision@1.5.0 dist.integrity`, with a second source) before the pin lands |

**Packages removed due to SLOP verdict:** none
**Packages flagged SUS:** `@mediapipe/tasks-vision` (planner inserts `checkpoint:human-verify` before install; Phase 1 owns the dependency line)
Phase 3 adds **no other npm package**. `node:test`, `tsx`, Electron already exist.

## Architecture Patterns

### System Architecture Diagram

```
 hotkey down (via S1 facade call: begin({source, micDeviceId}))
        |
        v
 +-------------------- dictation-panel renderer (sandboxed) --------------------+
 | capture.begin()                                                              |
 |   settings snapshot (cameraEnabled, camDeviceId) --- false --> camera:"off"  |
 |   enumerateDevices has videoinput? --- no --> camera:"unavailable" (toast 1x)|
 |   getUserMedia(video 320x240@15) ---- error/no frame in 3 s --> unavailable  |
 |        |                                                                     |
 |        v   <video> (un-mirrored)                                             |
 |   setInterval(100 ms) --- adaptive scheduler (skip ticks if cost > budget)   |
 |     +-> FaceLandmarker.detectForVideo(video, ts)  -> blendshapes + 4x4 matrix|
 |     +-> GestureRecognizer.recognizeForVideo(...)  -> label + 21 landmarks    |
 |     +-> 64x48 canvas diff                          -> motion (number)        |
 |   extract/*  (pure): blendshape pick, headPose, wristVel, motion norm        |
 |                                                                              |
 |   mic#2 getUserMedia(audio, AGC/NS/EC off) -> AudioWorklet(Blob URL)         |
 |     -> {rmsDb} ~20 Hz -> extract/loudness (z vs baseline) + extract/vad      |
 |                                                                              |
 |   => FrameFeatures (numbers only) -> timeline buffer (<=120 s)               |
 +-------------------------------+----------------------------------------------+
        hotkey up: end() -> track.stop() x2, close mic ctx, SignalTimeline (K1)
                                |
                                v   Phase 5 decide() (not this phase)

 main process (src/promptengine/main/):
   peasset:// handler  <- resources/mediapipe/{wasm,*.task}   (application/wasm, ACAO)
   webRequest.onBeforeRequest: cancel odml.pa.googleapis.com + non-app http(s)
   permission handlers: media only for our origin
   IPC: pe-camera-status | pe-camera-ask | pe-camera-open-settings
```

### Recommended Project Structure
```
src/promptengine/signals/
├── extract/            # pure TS, relative imports only, no DOM/MediaPipe types
│   ├── loudness.ts     # rms->dBFS floor, median/MAD baseline, z-score, persistence shape
│   ├── vad.ts          # speaking flag, pause runs
│   ├── blendshapes.ts  # MediaPipe result -> Record<USED_BLENDSHAPES, number>
│   ├── pose.ts         # column-major 4x4 -> {yaw,pitch,roll}
│   ├── motion.ts       # 64x48 gray diff, noise-floor normalise
│   └── handVelocity.ts # wrist speed in face-widths/s
└── capture/            # impure; the ONLY place that may touch camera/canvas APIs
    ├── capture.ts      # createCapture({mediaDevices, loadTasks, clock}) -> begin/end/timeline
    ├── camera.ts       # open/stop, error map, first-frame watchdog
    ├── mediapipe.ts    # fileset + task creation, timestamp guard, safe close
    ├── loudness.worklet.ts  # source string -> Blob URL (upstream pattern)
    ├── scheduler.ts    # adaptive tick budget
    └── teacher.ts      # K6 GestureTeacher + live meters
src/promptengine/main/  # CommonJS: protocol.js, network.js, cameraPermissions.js
scripts/download-mediapipe.js
resources/mediapipe/    # wasm/ + *.task (gitignored; downloaded; extraResources)
test/promptengine/signals/{extract,capture,privacy}/**
```

### Pattern 1: Explicit fileset, buffers for models
**What:** never call `forVisionTasks()` bare; pass the scheme base and read the `.task` as bytes.
**Example:**
```ts
// Source: vision.d.ts (WasmFileset, BaseOptions.modelAssetBuffer) + [MEASURED: e43-spike A3/A4]
const fileset = await FilesetResolver.forVisionTasks("peasset://mp/wasm");
const buf = new Uint8Array(await (await fetch("peasset://mp/face_landmarker.task")).arrayBuffer());
const face = await FaceLandmarker.createFromOptions(fileset, {
  baseOptions: { modelAssetBuffer: buf, delegate: "CPU" },
  runningMode: "VIDEO", numFaces: 1,
  outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
});
```

### Pattern 2: Monotonic timestamp guard + dead-task flag
**What:** wrap each task; strictly increasing ms; on any thrown error mark the task dead and stop calling it; never call after `close()`.
```ts
// [MEASURED: e43-spike C1] decreasing ts -> "Packet timestamp mismatch", later calls all fail;
// call after close() -> "RuntimeError: Aborted()"
let last = 0; let dead = false;
const nextTs = (now: number) => (last = Math.max(now, last + 1));
function safeDetect() { if (dead) return null; try { return face.detectForVideo(video, nextTs(performance.now())); } catch { dead = true; return null; } }
function safeClose() { dead = true; try { face.close(); } catch {} }
```

### Pattern 3: Capture is injectable
`createCapture({ mediaDevices, loadTasks, now })` so `node:test` drives it with a fake `mediaDevices` (counts `getUserMedia` calls, tracks `stop()`), fake tasks returning canned MediaPipe-shaped results, and a fake clock. This is how PRIV-01/02/03 and SIG-05 are tested with no Electron.

### Pattern 4: Blob-URL AudioWorklet
Upstream builds its worklet from a string via `URL.createObjectURL(new Blob([code]))` (`src/utils/pcmStreamingWorklet.ts:5-` `[VERIFIED: read this session]`), loaded on a `file://` page. Do the same; verified at 19.3 msg/s `[MEASURED: e43-spike E1]`. Floor `20*log10(rms+1e-9)` yields exactly **-180 dB** for silence, so clamp before statistics.

### Anti-Patterns to Avoid
- **Bare `FilesetResolver.forVisionTasks()`:** returns `https://www.gstatic.com/mediapipe/tasks-vision/1.5.0/...` and `crossOriginStorage:"*"` `[MEASURED: e43-spike F1]`.
- **Passing `Date.now()`/clock-jittery or repeated timestamps to `detectForVideo`:** kills the graph.
- **Mirroring the input frame:** swaps Left/Right blendshapes and handedness `[VERIFIED: vision.d.ts doc comments]`. Mirror only the preview.
- **rAF/rVFC as loop driver, `track.enabled=false`, persistent camera, GPU delegate:** see STACK.md "What NOT to Use".
- **Putting thresholds in capture or extract:** only emit numbers; thresholds belong to Phase 5.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Face blendshapes / head transform | Own landmark geometry | `FaceLandmarker` outputs | 52 scores + 4x4 matrix provided |
| Built-in hand labels | Own pose rules | `GestureRecognizer` labels `None, Closed_Fist, Open_Palm, Pointing_Up, Thumb_Down, Thumb_Up, Victory, ILoveYou` `[VERIFIED: vision.d.ts:1019-1020]` | Phase 4 adds only custom/guarded logic |
| Hand landmarks for velocity | A second `HandLandmarker` | `GestureRecognizerResult.landmarks` | Already in the result `[VERIFIED: vision.d.ts]`; one task, one runtime |
| Wasm loading / MIME | Own wasm loader | `protocol.handle` + `application/wasm` | Verified path |
| Worklet file serving | A served `.js` file | Blob URL string | Upstream pattern, works on `file://` |
| Network egress control | Monkey-patching `fetch` | `session.webRequest.onBeforeRequest` cancel | Catches XHR/fetch from wasm glue |
| Test runner / mocks | New framework | `node:test` + hand-rolled fakes | Fork convention |

**Key insight:** the only genuinely custom maths is small (z-scores, VAD runs, pose Euler decomposition, wrist velocity); everything heavy is already in MediaPipe. Hand-rolling inference or loaders is where time and privacy bugs come from.

## Runtime State Inventory
Not a rename/refactor/migration phase. **Omitted.** One persistent item is new: the loudness baseline in `localStorage` keyed by `deviceId` (no migration needed).

## Common Pitfalls

### Pitfall 1: MediaPipe telemetry breaks "nothing leaves the machine"
**What goes wrong:** every task creation and close POSTs a protobuf log to `https://odml.pa.googleapis.com/v1/log` (header `x-goog-api-key`), flushed every 60 s `[MEASURED: e43-spike (request seen and cancelled on every create/close); VERIFIED: read in vision_bundle.mjs logger class]`.
**Why:** logger is constructed inside task creation; no public option turns it off (the `.d.ts` only exposes an `enableLogging` method on the runner, whose effect was not tested).
**How to avoid:** in `main/network.js`, `session.webRequest.onBeforeRequest` cancels that URL (and, defence in depth, anything non-app for the panel's `webContents`). Verified that with the request cancelled, load, detect and close all still succeeded. Note: webRequest `onBeforeRequest` allows **one listener per session**, and upstream's `devicePolicyNetwork.js:55` registers one for enterprise policy on a target session (Phase 2 strips it). Register ours once, and make it the single owner. Add a packaged-build network capture to the Phase 3 gate.
**Warning signs:** any `odml.pa.googleapis.com` or `gstatic.com` line in a capture.

### Pitfall 2: One bad timestamp kills the task
**What goes wrong:** a decreasing timestamp makes the graph error ("Packet timestamp mismatch ... Current minimum expected timestamp is 7472001 but received 2572000", i.e. microseconds); **every following call also errors**; an equal timestamp did not error `[MEASURED: e43-spike C1]`.
**How to avoid:** Pattern 2. Recreate the task after any error, do not retry in place.

### Pitfall 3: Use-after-close aborts the wasm instance
**What goes wrong:** `detectForVideo` after `close()` -> `RuntimeError: Aborted()` plus `Check failed: delegate_graph_context` in the console `[MEASURED: e43-spike C1]`. Double `close()` did not throw.
**How to avoid:** `closed` flag; stop the interval before closing; wrap `close()` in try/catch (also issue #6433 `[CITED: topic 06]`).

### Pitfall 4: Per-tick cost vs a 100 ms interval
**What goes wrong:** `[MEASURED: e43-spike]` on an M5 Max, CPU delegate, 320x240 input: Face median 4-19 ms (face present 19.4; no face 4-10), Gesture median 22-41 ms (hand present 29.8; no hand 22-41), motion diff 1-2 ms; first call 53 / 75 ms. Run-to-run variation was about 2x. Face at 10 Hz + Gesture at 15 Hz would be roughly 0.5-0.6 core on the fastest Mac. A mid-range Windows laptop is likely 2-4x slower `[ASSUMED]`, which does not fit.
**How to avoid:** `scheduler.ts` measures each task's EMA cost; target <=40% of one core; when over budget, stretch the gesture interval first (hands only need ~8 Hz), then face (5-6 Hz), and record the effective rate in the timeline (`FrameFeatures` is per tick; extractors must use real `t` deltas, not an assumed 10 Hz). If still janky on the target hardware, move inference to a Worker (spike item, not run).
**Warning signs:** tick medians above 100 ms, the pill animation stuttering during recording.

### Pitfall 5: Camera "live" but no frames (Mac signing)
**What goes wrong:** ad-hoc + hardened runtime without camera/audio-input entitlements -> `getUserMedia` resolves, no frames `[CITED: electron-builder #9529 via STACK.md]`. Current upstream state: `NSMicrophoneUsageDescription` only in `extendInfo`; the plist has only `com.apple.security.device.audio-input` `[VERIFIED: resources/mac/entitlements.mac.plist, read this session: "<key>com.apple.security.device.audio-input</key>"]`; no camera key.
**How to avoid:** first-frame watchdog (3 s), `readyState>=2 && videoWidth>0` rather than "live". Config goes to Phase 2 as a seam PR after the quarantined-download matrix. Not testable from this Mac session (needs the owner and a fresh macOS user).

### Pitfall 6: Hidden/occluded window throttling
`[MEASURED: e43-spike]` with `backgroundThrottling:false`: a `show:false` window and a shown window both kept `setInterval(100)` at median 100 ms (max 108-129 ms in the hidden runs) and ran rAF at ~280 callbacks per ~5 s; `document.hidden` stayed false for a never-shown window. A full-cover always-on-top window and `win.hide()` after the loop started produced **no visibility events** and no cadence change (median/max tick 100/100-101 over 70 ticks). **Not run:** `backgroundThrottling:true` comparison, minimise, Mission Control, other-app fullscreen Space, lock screen, battery saver. Do not conclude occlusion is safe; the spike "dictation panel covered" must be rerun by hand by the owner.

### Pitfall 7: Baseline poisoned by the first seconds
Short push-to-talk prompts (2-6 s) make a per-recording warm-up useless `[CITED: PITFALLS.md]`. Persist per `deviceId`, update slowly, ship defaults `med=-28 dBFS, mad=4 dB` for the first ever run `[CITED: topic 09; thresholds ASSUMED, tune in Phase 10]`.

### Pitfall 8: Mouth blendshapes while speaking
Emit raw `jawOpen`/`mouthSmile*`; the *down-weighting while `speaking`* is Phase 5, but capture must always emit `speaking` in the same frame so it can.

## Code Examples

### Face result -> FrameFeatures inputs
```ts
// Shapes confirmed [MEASURED: e43-spike B1]: faceLandmarks[0].length 478; faceBlendshapes[0].categories 52 entries,
// first "_neutral"; facialTransformationMatrixes[0] = { rows:4, columns:4, data:number[16] }
const cats = r.faceBlendshapes[0]?.categories ?? [];
const blend = Object.fromEntries(cats.filter(c => USED.has(c.categoryName)).map(c => [c.categoryName, c.score]));
const d = r.facialTransformationMatrixes[0]?.data;           // column-major
// sample data: [0.9994,0.0154,-0.0313,0, -0.0133,0.9976,0.0679,0, 0.0323,-0.0674,0.9972,0, -0.4123,22.4637,-65.4465,1]
// translation = d[12..14], d[15] = 1  => R[row][col] = d[col*4 + row]
```

### Head pose (formula from topic 06, applied to the real matrix above)
```ts
const R = (r: number, c: number) => d[c * 4 + r];
const deg = 180 / Math.PI;
const pitch = Math.asin(-Math.max(-1, Math.min(1, R(1, 2)))) * deg;
const yaw   = Math.atan2(R(0, 2), R(2, 2)) * deg;
const roll  = Math.atan2(R(1, 0), R(1, 1)) * deg;
// near-frontal public portrait gave pitch/yaw/roll = 3.9 / 1.9 / 0.9 deg. SIGN CONVENTIONS NOT VERIFIED
// (needs a moving head: nod down should be one sign, tilt right one sign). Check with a recorded fixture, not by assumption.
```

### Gesture result
```ts
// keys: gestures, landmarks, worldLandmarks, handedness, handednesses(deprecated) [MEASURED: e43-spike B2]
// Thumb_Up 0.75 and Victory 0.78 on Google sample images; handedness "Right" for both; 21 landmarks each
const label = r.gestures[0]?.[0];           // { categoryName, score } | undefined
const lm = r.landmarks[0];                   // NormalizedLandmark[21]; wrist = lm[0]
```

### Hand velocity (face-widths/s)
```ts
// faceWidth = |lm234 - lm454| style distance from face landmarks (normalised image units); keep as a pure function
// speed = hypot(dx,dy) / faceWidth / dtSeconds, peak over last ~300 ms; null when no hand or no face width
```
Landmark indices for face width (234/454 cheek points) are `[ASSUMED]`; confirm against the 478-point mesh in the first extract plan.

### Camera error map
```ts
const UNAVAILABLE = new Set(["NotFoundError","OverconstrainedError","NotAllowedError","NotReadableError","AbortError","SecurityError"]);
// plus: no 'videoinput' in enumerateDevices() BEFORE calling getUserMedia; no first frame in 3 s;
// never retry during a held recording; one quiet toast per session
```

### Fake-device switches (CI/dev only)
```js
// set before app 'ready'. [MEASURED: e43-spike] gave 1 videoinput, 320x240@15 settings, track.stop() -> readyState "ended"
app.commandLine.appendSwitch("use-fake-device-for-media-stream");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");   // gate behind PE_TEST_FAKE_MEDIA=1; never in production
```

### Privileged scheme (pattern that worked)
```js
// main/protocol.js. registerSchemesAsPrivileged BEFORE ready; handler after ready. [MEASURED: e43-spike A3/A4/A6]
protocol.registerSchemesAsPrivileged([{ scheme: "peasset",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
protocol.handle("peasset", async (req) => {
  const u = new URL(req.url);                                   // peasset://mp/wasm/x.wasm -> host "mp"
  const file = path.join(ASSET_ROOT, decodeURIComponent(u.host + u.pathname));
  if (!file.startsWith(ASSET_ROOT + path.sep)) return new Response("forbidden", { status: 403 }); // path-traversal guard
  const r = await net.fetch(pathToFileURL(file).toString());
  const h = new Headers(r.headers);
  if (file.endsWith(".wasm")) h.set("Content-Type", "application/wasm");
  if (file.endsWith(".js")) h.set("Content-Type", "text/javascript");
  h.set("Access-Control-Allow-Origin", "*");
  return new Response(r.body, { status: r.status, headers: h });
});
// ASSET_ROOT: dev = <repo>/resources/mediapipe ; packaged = path.join(process.resourcesPath, "mediapipe")  [ASSUMED packaged path; needs extraResources entry]
```
The traversal guard is added by this research (not in the spike) and must be unit-tested.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Default CDN fileset | Explicit self-hosted fileset | always for offline | Default also enables experimental Cross-Origin Storage when no base path (`crossOriginStorage:"*"`) `[VERIFIED: vision.d.ts WasmFileset]` |
| Legacy `@mediapipe/holistic`/`hands` | `@mediapipe/tasks-vision` | n/a | stale packages unmaintained |
| `result.handednesses` | `result.handedness` (old one `@deprecated`) | 1.x | use `handedness` `[VERIFIED: vision.d.ts]` |

**Deprecated/outdated:** `handednesses`; Model Maker; fingerpose (all per STACK.md).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Mid-range Windows laptops are 2-4x slower than the M5 Max measurement | Pitfall 4 | Budget too loose/tight; adaptive scheduler covers it, but cadence defaults may need a lower start |
| A2 | Packaged mac path is `process.resourcesPath + "/mediapipe"` via a new extraResources entry | Code Examples | Wrong path -> assets 404 in packaged build; spike 1 verifies |
| A3 | Face-width landmark indices (234/454) | Code Examples | Wrong velocity scale; verify on the mesh in plan 1 |
| A4 | `peasset://` also works when the page is the dev `http://localhost` origin (needs the ACAO header) | Standard Stack | Dev-only breakage; test in a plain dev run |
| A5 | Sandboxed preload can/cannot read `process.resourcesPath` (not tested; irrelevant if main serves the scheme) | Alternatives | none if scheme is used |
| A6 | Real cameras deliver the first frame within ~3 s on both OSes; real-camera `getUserMedia` latency 300-1500 ms | Pitfall 5 | Watchdog constant may need change |
| A7 | Median/MAD defaults (-28 dBFS / 4 dB), VAD +3 dB over noise floor, pause >=1.2 s | Pitfall 7 | Mis-tuned until Phase 10; only affects numbers, not structure |
| A8 | Blocking `odml.pa.googleapis.com` via webRequest is enough; the logger sends no image data (it logs task type/timings from the code seen, not inspected on the wire) | Pitfall 1 | If it carried more, it is still blocked; if other hosts exist in other tasks/paths, the broader non-app block catches them |
| A9 | `crossOriginStorage` stays off with an explicit base path (per the `.d.ts` doc comment) | State of the Art | None if base path always passed |

## Open Questions

1. **Does the dictation panel keep ~10 Hz when covered by a full-screen app on another Space (real macOS occlusion)?**
   - Known: with throttling off, never-shown, hidden and covered windows stayed at 100 ms `[MEASURED]`, but no visibility event ever fired, so true occlusion was probably not reproduced.
   - Unclear: Mission Control, full-screen Spaces, lock screen, Windows.
   - Recommendation: spike plan 1b run by the owner at the keyboard; fallback 1x1 non-focusable window from `main/`.
2. **Packaged build with `peasset://` (and `file://` alternative) under asar/extraResources, quarantined, on a fresh macOS user, network off.**
   - Recommendation: plan 1; record the signing config that yields frames.
3. **Is a Worker needed for inference?** Decide from target-hardware ms/tick (Pitfall 4).
4. **Face width / head-pose sign conventions** need one recorded moving-head fixture.
5. **Second mic stream vs STT:** upstream's stream already has AGC/NS/EC off with `channelCount:2`, so a meter stream with the same constraints should be equivalent; Chromium running two captures on one device was not tested here. Fallback: tap the existing stream (seam PR).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | extractors, scripts, tests | ✓ | v22.23.4 locally (project pins 24 via `.nvmrc`) | CI uses `.nvmrc` |
| npm | install | ✓ | 10.9.9 | — |
| Electron 43 | spikes, capture | ✓ (npm `electron@43.10.1` present, from the throwaway) | 43.10.1 | — |
| Google model bucket | `download-mediapipe.js` | ✓ | HTTP 200 both `.task` files today | HF mirror `litert-community/MediaPipe-FaceLandmarker` (face only) |
| Real camera + mic permission | PRIV-01, SIG-05 manual checks | not exercised this session | — | Fake-device switches (verified), manual owner check |
| Fresh macOS user account, quarantined download | Spike 4 / success criterion 1 | not available to this agent | — | Owner runs it |
| Windows machine | Windows spike | ✗ (STATE.md: none) | — | Hosted `windows-latest` + fake camera; physical pass in Phase 10 |
| ffmpeg | making a `.y4m` for `--use-file-for-fake-video-capture` | not checked | — | Not needed: JSON fixtures are the CI path |

**Missing with no fallback:** physical Windows machine for the real-camera pass (blocks only Phase 10 gate).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` via `node --import tsx --test` (tsx ^4.23) |
| Config file | none; `package.json:81` script `"test": "node --import tsx --test \"test/**/*.test.js\" \"model-registry/test/*.test.cjs\""` `[VERIFIED: read this session]`. Phase 1 owns widening it with a second pattern `"test/**/*.test.ts"` (use two patterns, brace expansion unverified) |
| Quick run command | `node --import tsx --test "test/promptengine/signals/**/*.test.ts"` |
| Full suite command | `npm test` (after Phase 1 glob fix) plus `npm run typecheck` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SIG-01 | rms->dBFS floor at -180; baseline median/MAD; z=0 at median; spike/pause runs from `speaking`; pause excludes leading/trailing silence | unit | `node --import tsx --test test/promptengine/signals/extract/loudness.test.ts` | ❌ Wave 0 |
| SIG-01 | baseline keyed per `deviceId`, persists, adapts slowly | unit | `.../extract/baseline.test.ts` | ❌ Wave 0 |
| SIG-02 | MediaPipe-shaped result JSON -> only `USED_BLENDSHAPES`; `_neutral` ignored; matrix column-major -> pose from a known rotation matrix | unit | `.../extract/blendshapes.test.ts`, `pose.test.ts` | ❌ Wave 0 |
| SIG-03 | gesture result -> `{id, score}` or null; `None` -> null; multi-hand picks highest score | unit | `.../extract/gesture.test.ts` | ❌ Wave 0 |
| SIG-04 | wrist velocity scale-invariant (same motion at 2x face size gives same value); null when no hand; 64x48 diff with median-subtract removes global flicker | unit | `.../extract/motion.test.ts`, `handVelocity.test.ts` | ❌ Wave 0 |
| SIG-05 | each of `NotFoundError`, `OverconstrainedError`, `NotAllowedError`, `NotReadableError`, no `videoinput`, no first frame in 3 s -> `camera:"unavailable"`, voice signals still emitted, exactly one notice | unit (fake `mediaDevices`, fake clock) | `.../capture/failure.test.ts` | ❌ Wave 0 |
| SIG-06 | `download-mediapipe.js` rejects a sha256 mismatch; fileset base is never an http(s) URL (fake `FilesetResolver` records the argument); packaged-run network capture shows no gstatic/odml | unit + manual gate | `.../capture/assets.test.ts`; manual capture | ❌ Wave 0 |
| PRIV-01 | `begin()` opens exactly one video stream; `end()` calls `stop()` on every track before returning; nothing opened between recordings; `enabled` never assigned | unit | `.../capture/lifecycle.test.ts` | ❌ Wave 0 |
| PRIV-02 | repo scan: no `getUserMedia`, `drawImage`, `getImageData`, `toBlob`, `toDataURL`, `MediaRecorder`, `createImageBitmap`, `ImageCapture`, `captureStream` outside `signals/capture/**` (and `spikes/`); fixtures contain only numbers/strings (no base64 image, no `data:` URL, no long arrays of byte values); `FrameFeatures` JSON keys whitelist; network deny hook cancels `odml.pa.googleapis.com` | unit (fs walk) | `.../privacy/boundary.test.ts`, `fixtures.test.ts`, `network.test.ts` | ❌ Wave 0 |
| PRIV-02 | emotion lexicon (angry, anger, frustrat, confus, happy, sad, upset, annoy, mood, emotion) absent from `src/promptengine/signals/**`, `main/**`, tests names, fixtures | unit (grep) | `.../privacy/lexicon.test.ts` | ❌ Wave 0 |
| PRIV-03 | `cameraEnabled:false` -> `getUserMedia` never called with `video`; `camera:"off"`; loudness frames still emitted | unit | `.../capture/cameraOff.test.ts` | ❌ Wave 0 |

Manual / hardware-bound (not automatable here): packaged build, quarantined download, fresh macOS user, real camera LED on/off, covered-panel cadence, Windows, ms-per-tick on target machines. Non-blocking dev smoke: Electron with the fake-device switches (verified to work) behind `PE_TEST_FAKE_MEDIA=1`.

### Sampling Rate
- **Per task commit:** quick run command for the touched folder.
- **Per wave merge:** `npm test` + `npm run typecheck`.
- **Phase gate:** full suite green, privacy tests green, and the four spikes recorded in `spikes/capture/RESULTS.md` before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `test/promptengine/signals/extract/*.test.ts` (loudness, baseline, blendshapes, pose, gesture, motion, handVelocity)
- [ ] `test/promptengine/signals/capture/{lifecycle,failure,cameraOff,assets}.test.ts` with fake `mediaDevices` helper `test/promptengine/signals/helpers/fakeMedia.ts`
- [ ] `test/promptengine/signals/privacy/{boundary,fixtures,network,lexicon}.test.ts`
- [ ] Fixtures: MediaPipe-shaped result JSON (face with the real 16-number matrix above; gesture), synthetic PCM RMS series, synthetic gray 64x48 arrays. Numbers only.
- [ ] Phase 1: test glob widened to `.ts`.

## Security Domain

### Applicable ASVS Categories (level 1)
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | no accounts |
| V3 Session Management | no | — |
| V4 Access Control | partly | `setPermissionRequestHandler`/`setPermissionCheckHandler` allow `media` only for our own origin; asset scheme serves only under `ASSET_ROOT` |
| V5 Input Validation | yes | path-traversal guard in `peasset://`; sha256 check on downloaded models; validate IPC payloads in `main/` |
| V6 Cryptography | yes (integrity only) | Node `crypto` sha256; never hand-roll |
| V8/V9 Data protection / comms | yes | no frames persisted or sent; block telemetry and non-app egress |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Library telemetry exfiltration (`odml.pa.googleapis.com`) | Information disclosure | webRequest cancel + packaged network capture gate |
| Default CDN fetch of wasm | Information disclosure / Tampering | explicit self-hosted fileset |
| Frames leaking via IPC, logs, fixtures, history | Information disclosure | numbers-only K1; forbidden-API grep test; fixture scan; dev dump writes `FrameFeatures` only |
| Over-broad media permission | Elevation | origin-scoped handlers; `sandbox:true`, `contextIsolation:true` |
| Path traversal in custom scheme | Tampering | resolve + prefix check, tested |
| Tampered/updated model at "latest" URL | Tampering | sha256 pin at build time |
| Camera left on after error/cancel | Information disclosure | `end()` in `finally`, stop on window `beforeunload`/app quit; lifecycle test |
| Fake-media switches shipped | Spoofing | only behind `PE_TEST_FAKE_MEDIA=1`; test asserts the switch is absent in production path |

## Sources

### Primary (HIGH confidence)
- `@mediapipe/tasks-vision@1.5.0` tarball (`npm pack`, extracted in scratch): `vision.d.ts`, `package.json`, `vision_bundle.mjs`, `wasm/` listing, read this session.
- Upstream OpenWhispr clone @ `34ff0ff`: `src/helpers/microphoneSelection.js:12-17`, `src/helpers/windowConfig.js` (MAIN_WINDOW_CONFIG block, ~L177-205, `backgroundThrottling: false`, `focusable: false`, `show: false`), `src/helpers/windowManager.js:728/740` (`loadURL` in dev, `loadFile` packaged), `src/utils/pcmStreamingWorklet.ts`, `electron-builder.json`, `resources/mac/entitlements.mac.plist`, `package.json:81`, `src/index.html:16` CSP (img-src only), `src/helpers/devicePolicyNetwork.js:55`.
- `[MEASURED: e43-spike]` throwaway Electron 43.10.1 run (see header caveats).
- Project research: `.planning/research/{STACK,ARCHITECTURE,PITFALLS}.md`, topics 06, 07, 09, 10.

### Secondary (MEDIUM confidence)
- electron-builder #9529 and MediaPipe issues #5970, #6433 as cited in STACK.md/PITFALLS.md (not re-fetched this session).

### Tertiary (LOW confidence)
- Windows behaviour, real-camera latency, occlusion on Windows: all `[ASSUMED]`/not run.

## Spikes not run (honest list)
Not run, or not completed, because the spike was stopped: `backgroundThrottling:true` comparison; minimise; Mission Control / other-app full screen / lock; the CORS-off scheme variant (`SPIKE_CORS=0`); `peasset://` from the dev `http://localhost` page; packaged/asar/extraResources layout; quarantined download on a fresh macOS user; signing matrix; real camera and real mic (only Chromium fake devices were used); `--use-file-for-fake-video-capture`; Worker-based inference; GPU delegate; Windows of any kind; two simultaneous real mic captures vs STT; the sign conventions of pitch/yaw/roll under real head motion; the `enableLogging` method's effect.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, read from the package itself plus measured loads.
- Architecture: MEDIUM-HIGH, matches ARCHITECTURE.md; hidden-window part MEDIUM.
- Pitfalls: HIGH for telemetry/timestamps/close (measured); MEDIUM for cost on target machines; LOW for signing/Windows.

**Research date:** 2026-12-20
**Valid until:** 2026-12-27 for the MediaPipe pin (`1.5.1` release candidates are already appearing); 30 days for the rest.
