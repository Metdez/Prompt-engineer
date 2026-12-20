<!-- GSD:project-start source:PROJECT.md -->

## Project

**Prompt Engine**

Prompt Engine is a desktop dictation app for people who prompt AI tools by voice (Wispr Flow users, Claude Code users, anyone typing into a chat box). You hold a hotkey and talk; the app transcribes locally, watches you through the webcam while you talk, and turns how you behave — loud, animated, puzzled, pleased, or making a hand gesture — into a better prompt, then pastes it into whatever text field has focus.

It is a fork of OpenWhispr (MIT, Electron) stripped to its core, with a webcam signal layer and a mode system added.

**Core Value:** Hold a key, talk (and gesture), release — a sharper prompt than the one you spoke lands in the focused text field, with nothing leaving the machine.

### Constraints

- **Tech stack**: Electron + React, forked from OpenWhispr — the user chose Electron; OpenWhispr is the only popular Electron dictation app.
- **Privacy**: Fully local; camera only while recording; nothing visual stored — a webcam on the user's face is a trust problem.
- **Platforms**: macOS and Windows.
- **License**: MIT upstream; keep attribution. Avoid GPL code (FluidVoice, VoiceInk).
- **Coupling**: Phases and plans must be independently buildable — the signal layer, the mode engine, the prompt layer, the UI and the fork-strip must meet at small, fixed interfaces so they can be built in parallel.
- **Code style**: Ponytail (smallest change that works) on every coding task; keep the codebase organized.
- **Design**: Mobbin MCP research before any UI work.
- **Delivery**: Work lands through pull requests merged to `main` continuously.
- **Models**: Fable orchestrates, Opus 5.5 executes, Sonnet researches.

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

## Recommended Stack

### Inherited from the fork (keep, do not upgrade during the strip)

| Technology | Fork pin | npm latest today | Decision | Why | Conf. |
|---|---|---|---|---|---|
| Electron | `^43.8.3` (resolves 43.10.1) | 45.8.2 | **Stay on 43.x.** | Electron supports the latest three majors (45/44/43), so 43 is supported today but falls out when 46 ships. Every native helper, `better-sqlite3` rebuild and the camera/TCC behaviour in this research is for 43. Do not combine a fork-strip with a major bump. Schedule a move to 44/45 after v1 ships. | HIGH (versions), MEDIUM (support-window date not fetched) |
| React | 19 | 19.3.1 | Keep | Inherited UI. | HIGH |
| Vite | `^8` | 8.4.4 | Keep | Bundles the renderer; MediaPipe assets go through Vite static copy. | HIGH |
| TypeScript | `^6.0.2` | **7.1.2** | **Keep 6.x.** | `npm run typecheck` (`tsc --noEmit`, `strict:false`, `allowJs`) is tuned for 6. A 7.x jump is unrelated churn. | HIGH |
| Tailwind CSS | v4 (`@theme` tokens) | 4.3.5 | Keep | Tokens live in `src/index.css` and `src/styles/theme-tokens.css`; extend, do not replace. | HIGH |
| shadcn (new-york) + Radix + `cva` + `lucide-react` | as pinned | lucide-react 1.94.0 | Keep | Settings/history UI reuses it. | MEDIUM |
| zustand | `^5` | 5.1.0 | Keep | 38 stores exist; new `signalStore` follows the precedent (topic 01). | HIGH |
| better-sqlite3 | `12.11.1` | 13.2.0 | **Keep 12.11.1.** | Native module rebuilt for Electron by `install-app-deps`. A major bump risks the Electron-43 rebuild for no product gain. Add `mode` column with the existing additive `ALTER TABLE` try/catch pattern. | HIGH (versions), MEDIUM (rebuild risk inferred) |
| electron-builder | `^26.4` | 26.18.0 | Keep `^26.4` range | See signing section for the 26.0.13+ ad-hoc/hardened-runtime trap. | HIGH |
| electron-updater | `^6.8.11` | 6.8.11 | Keep, **disabled/notify-only at launch** | macOS auto-update needs a Developer-ID-signed app (Squirrel.Mac validates signature). | HIGH (version), MEDIUM (signing claim, secondary sources) |
| Node | 24 (`.nvmrc`) | n/a | Keep | CI uses `node-version-file: .nvmrc`. | MEDIUM |
| Test runner | `node:test` via `node --import tsx --test` | tsx 4.23.16 | **Keep. Do not add vitest/jest.** Widen glob to `test/**/*.test.{js,ts}` (one-line `package.json` diff) so TS tests run directly. | Upstream has ~1,500 test files on it; zero new tooling. | HIGH |

### Core technologies we ADD

| Technology | Version | Purpose | Why | Conf. |
|---|---|---|---|---|
| **`@mediapipe/tasks-vision`** | **1.5.0** (exact pin, no caret) | Face Landmarker (52 blendshapes + 4x4 head transform) and Gesture Recognizer (hand landmarks + 7 canned gestures) in the dictation-panel renderer | Apache-2.0, 38k-star repo pushed 2026-12-18, 1.5.0 published 2026-12-18 (npm). One package gives both tasks and one WASM runtime. Hand `landmarks` are already in the Gesture Recognizer output, so no separate Hand Landmarker is needed. Pin exact: the wasm filenames and `.d.ts` shape must stay in sync with the copied assets. | HIGH |
| **`face_landmarker.task`** | float16 "latest" (Google bucket / `litert-community/MediaPipe-FaceLandmarker` on HF, Apache-2.0) | Face model, ~3.8 MB (size from PROJECT.md, not re-measured) | Download once at build time, SHA-256 pin, **bundle in the installer** so camera setup never waits on network. HTTP 200 confirmed today for the Google bucket URL. | HIGH (exists, licence), MEDIUM (size) |
| **`gesture_recognizer.task`** | float16 "latest" (`storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/latest/`) | Hand model, ~8.4 MB | Same handling. HTTP 200 confirmed today. | HIGH (exists), MEDIUM (size) |
| **Own landmark k-NN classifier** (about 100 lines TS, no dependency) | n/a | Custom gestures from webcam samples or photos | Kinivi normalisation (subtract wrist, flatten 42 values, divide by max abs), cosine distance, reject threshold, 300-500 ms hold gate, majority vote over 8-16 frames. Runs in-app, no Python, no new model file, works from a single photo. Kinivi repo is Apache-2.0, so the technique is safe to reuse. | MEDIUM (design from topic 07; not yet run) |
| **Web Audio `AudioWorklet`** (platform API) | n/a | Mic loudness (RMS, dBFS) and VAD-style pause detection | Runs per 128-sample block on the audio thread; not throttled when the window is hidden, unlike `AnalyserNode` polled from rAF. Post `{rmsDb}` about 20 Hz. | MEDIUM |
| **Canvas 64x48 frame differencing** (platform API) | n/a | Whole-frame motion amount | Negligible cost. Weight low; hand-landmark velocity (face-widths per second) is the primary "animated" signal. | MEDIUM |
| **llama.cpp `llama-server`** (already bundled by the fork) | keep upstream pin `b12110` for v1; latest tag today is `b13548` | Local LLM rewrite | Already wired (`llamaServer.js`, `localReasoningBridge.js`). Do not bump during the strip. Re-pin only after the 30-prompt eval passes on the newer build. | HIGH (tags), MEDIUM (pin read from source) |
| **Qwen3.5-2B-Instruct, Q4_K_M GGUF** from `unsloth/Qwen3.5-2B-GGUF` | `Qwen3.5-2B-Q4_K_M.gguf` (~1.3 GB) | **Default rewrite model** | Apache-2.0 (verified on HF today), general instruct model so it can follow an injected mode instruction, non-thinking by default at this size. Required because OpenWhispr's tuned `openwhispr-text-edit-*` / `cleanup-*` models are flagged "can't follow other instructions" and the text-edit weights are **AGPL-3.0** (verified on HF today), which conflicts with our MIT/no-GPL rule. | HIGH (licence, file exists), MEDIUM (fitness; latency is derived, not measured) |
| **Qwen3.5-0.8B-Instruct, Q4_K_M GGUF** from `unsloth/Qwen3.5-0.8B-GGUF` | ~0.58 GB | Weak-machine tier (CPU-only Windows laptops, 8 GB RAM) | Apache-2.0 (verified). On this tier the LLM only cleans up and the mode snippet is always appended in code. Auto-select by measured tok/s on first run; offer "LLM off". | HIGH (licence), LOW (quality for intent injection, unmeasured) |
| **Local STT: whisper.cpp `whisper-server`** (already bundled) | **Mirror `OpenWhispr/whisper.cpp` tag `0.0.12` assets into our own GitHub release, SHA-256 pinned** | Local speech-to-text | See "STT binary source" below. Model choice (which GGML Whisper size is the default) is **not decided by any topic report**; it is an open spike. | HIGH (assets verified), LOW (default model) |

### Fonts, tokens and UI additions

| Item | Version | Purpose | Why | Conf. |
|---|---|---|---|---|
| `@fontsource-variable/inter` | 5.3.2 (already a dependency) | The one bundled face | Identical rendering on macOS and Windows; drop Yowza (licensed) and Noto Sans. Stack: `"Inter Variable", system-ui, -apple-system, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", sans-serif`. | HIGH |
| Mode colour tokens (Okabe-Ito-derived) | n/a | Swarm `#f0b429` / Research `#5bb8f0` / Keep going `#e089b8` (dark solids); light text `#9a5b00` / `#0b6a9e` / `#a3407a` | Colour-blind-safe, distinct icon per mode (`zap`, `search`, `chevrons-right`), no red or green. Contrast ratios were computed in topic 16; **CVD simulation not yet run** (do with Coblis or Stark before sign-off). | MEDIUM |
| Accent | `#6c50e9` (fork's existing violet), dark-mode text `#b4a8ff` | Chrome accent | Already in the fork; avoided by the three mode hues. | MEDIUM |
| Neutral fix | `text-tertiary` `#969393` is 3.05:1 on white, fails AA | Replace with `#656565` (5.83:1) | Computed in topic 16. | MEDIUM |
| SQLite FTS5 (built into better-sqlite3's SQLite) | n/a | History search | Virtualise past 500 rows. Verify the bundled SQLite build includes FTS5 during the spike. | LOW |

### Build, release and CI

| Tool | Version | Purpose | Why | Conf. |
|---|---|---|---|---|
| GitHub Actions: `actions/checkout` | **v7** (latest v7.0.1) | Checkout | Upstream already uses v7; verified exists today. Topic 05 told us to "use versions you know"; we now know. | HIGH |
| `actions/setup-node` | **v7** (7.2.0) | Node from `.nvmrc`, npm cache | Verified. | HIGH |
| `actions/upload-artifact` / `download-artifact` | **v7** (7.0.2) / **v8** (8.0.2) | Stage per-arch mac manifests and installers for one `publish` job | Verified. Upload and download majors differ; that is correct, not a typo. | HIGH |
| `actions/cache` | v6 (6.1.0) | `resources/bin` and model cache | Verified. | HIGH |
| `ilammy/msvc-dev-cmd` | v1 (1.13.0) | MSVC on `PATH` so `cl` compiles `windows-key-listener.c` and `windows-fast-paste.c` | Always compile helpers in our CI; never use the upstream download fallback. | HIGH |
| Runners | `macos-latest` (arm64 builds both arches via `--arch`/`TARGET_ARCH`), `windows-latest` | Mac and Windows jobs | Standard runners in public repos are free (topic 20). Do not use larger runners (billed). Pin third-party actions by SHA like upstream. | MEDIUM |
| `electron-builder.unsigned-win.json` | exists in fork | Windows config with Azure signing off | Use as the Windows base. | HIGH |
| `@playwright/test` (optional, dev-only) | 1.66.1 | One non-blocking Electron smoke job with fake media | `electron.launch` is **experimental**. Chromium flags `--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, `--use-file-for-fake-video-capture=clip.y4m` set via `app.commandLine.appendSwitch` before `ready`, gated by `PE_TEST_FAKE_MEDIA=1`. **Unverified in Electron 43**; spike, not a merge gate. | MEDIUM (version), LOW (works in E43) |

## Resolved contradictions between topic reports

| Question | Reports disagree | Decision and evidence |
|---|---|---|
| **MediaPipe delegate** | 07 example uses `"GPU"`; 06 recommends `"CPU"`; 18 says GPU in try/catch then CPU | **`delegate: "CPU"`, one long-lived instance, no GPU path in v1.** At 10 fps the CPU duty cycle is small. Open GPU bugs: #5970 (open, fails on an M1 Air even with CPU requested for PoseLandmarker), #6433 (open, `close()` traps), plus WebGL context loss. Wrap `close()` in try/catch. Never run two GPU tasks, so Face + Gesture share one `<video>` and one loop on CPU. |
| **Custom gestures: Model Maker vs k-NN** | 15 (UI) assumes Model Maker training; 07 says use landmark k-NN | **k-NN.** Model Maker is deprecated (maintainer, issue #5214, 2026-06-25), PyPI last release 0.2.1.4 in April 2024, Python 3.10 only. It cannot ship in Electron. Offer "import a `.task`" only as a later advanced setting. The UI "Teach a gesture" flow captures 20-30 landmark frames, not images. |
| **Mac ad-hoc signing** | 05 says `identity: null`; 10 says ad-hoc breaks the camera | **Both are partly right, now resolved from electron-builder #9529 (closed).** Since 26.0.13 an ad-hoc signature makes hardened runtime take effect; without camera and mic entitlements `getUserMedia` resolves "live" but delivers no frames. Fixes that work: (a) `identity: "-"` + `hardenedRuntime: true` + **`com.apple.security.device.camera` and `com.apple.security.device.audio-input` in BOTH `entitlements` and `entitlementsInherit` plists**, or (b) `identity: "-"` + `hardenedRuntime: false`. `identity: null` also works but yields "damaged" warnings on Apple Silicon. **Choose (a)** so the same entitlements carry over to a Developer ID build later. |
| **Prebuilt whisper binaries** | 05 says "prefer pinning to upstream `ggml-org/whisper.cpp`" | **Not possible as stated.** `ggml-org/whisper.cpp` latest release (v1.9.6, 2026-11-23) has **no binary assets** (checked today). Only `OpenWhispr/whisper.cpp` `0.0.12` ships `whisper-server-*` zips for darwin arm64/x64 and win32. Mirror those assets (SHA-256 pinned) into our own release, and add a build-from-source job later if we want independence. |
| **Alt+Space on Windows** | 03: should work via `globalShortcut` (`RegisterHotKey`); 18: default to something else | **Keep Alt+Space as the default per PROJECT.md**, registered through `globalShortcut` only (never the low-level hook, which never swallows keys). Check the `register()` return value; on failure show the conflict and offer `Ctrl+Alt+Space`. Remove `"Alt+Space"` from the reserved list at `src/utils/hotkeyValidator.ts:262`. Needs a 5-minute test on a real Windows box. |
| **Hidden camera window** | 06: `setInterval` + `backgroundThrottling:false`; 10: real 1x1 window, not `show:false` | **Combine both:** a real 1x1 non-focusable window shown with `showInactive()`, `backgroundThrottling:false`, loop driven by `setInterval(~100 ms)` (never rAF), `powerSaveBlocker('prevent-app-suspension')` while recording. `show:false` is rejected: Chromium throttles rAF/rVFC when hidden (electron #9567). Spike first. |
| **Which window runs capture** | 01: dictation-panel renderer already owns recording, prompt building and paste | Run the signal layer **in the dictation-panel renderer** (no new IPC for signals). If the occlusion spike fails, fall back to a dedicated 1x1 window that posts the small `FrameFeatures` objects (numbers only, never frames) to the panel. |
| **Rewrite model** | 04/13: recommended cleanup tunes are mode-hostile; 13 flags AGPL | **General instruct Qwen3.5-2B** by default; treat the OpenWhispr tuned models as unusable for the intent pass. |
| **Mode tie-break** | 09 flags swarm vs research as an open decision | Not a stack question; carried to the roadmap as an **open decision** (research is the safer default on a tie). |

## Integration seams (where the new stack plugs into the fork)

## Configuration that must be right (each is a known failure)

| Area | Setting | Why |
|---|---|---|
| macOS camera | `mac.extendInfo.NSCameraUsageDescription`, entitlement `com.apple.security.device.camera` in both plists; also rewrite `NSMicrophoneUsageDescription` and `NSAccessibilityUsageDescription` | Without them the prompt never shows. Fork currently has only the mic string and mic entitlement. |
| Camera permission | `systemPreferences.getMediaAccessStatus('camera')` then `askForMediaAccess('camera')` (macOS only), deep links `x-apple.systempreferences:...?Privacy_Camera` and `ms-settings:privacy-webcam` | The two deep links are unverified. A restart is needed after a flip. |
| Chromium permissions | `session.setPermissionRequestHandler` and `setPermissionCheckHandler` allowing `media` for our own origin only | The fork has no handler (Electron default allows). |
| Camera capture | `getUserMedia({video:{width:{ideal:320},height:{ideal:240},frameRate:{ideal:15,max:15}}, audio:false})`; open on key-down, `track.stop()` on key-up; **never** `track.enabled=false` | Ideal constraints never throw; `stop()` releases the LED. |
| Camera failure | Map `NotFoundError`, `OverconstrainedError`, `NotAllowedError`, `NotReadableError`, or no first frame in about 3 s to audio-only plus one quiet toast. Check `enumerateDevices()` for a `videoinput` first. | Windows camera access is exclusive (Zoom/Teams hold it). |
| Native arch | Ship **native arm64** macOS builds | x64 Electron on Apple-silicon Ventura had 8-10 s camera start and `NotReadableError` (electron #36523). |
| Mic for loudness | `{autoGainControl:false, noiseSuppression:false, echoCancellation:false}` on the meter stream, then software-normalise before STT | AGC squashes the dynamics we measure. Effect on STT accuracy is **unverified**; test on 2-3 mics. |
| MediaPipe assets | Explicit `FilesetResolver.forVisionTasks(<self-hosted dir>)`, wasm copied from `node_modules/@mediapipe/tasks-vision/wasm/*` by a build step with **original file names**, `.task` shipped via `extraResources`/`asarUnpack`, or read the `.task` in main and pass `modelAssetBuffer` | Default fetches from `gstatic.com`, which breaks offline use and the privacy claim. Do not import wasm through the bundler. Ship only `vision_wasm_internal.{js,wasm}` (13.8 MB wasm); skip the 18 MB `mask_tracker_*` pairs. |
| Serving wasm | Privileged custom scheme via `protocol.registerSchemesAsPrivileged` plus `protocol.handle`, `Content-Type: application/wasm` | `instantiateStreaming` needs the MIME type and Chromium restricts `fetch` of `file://`. **Likeliest packaged-build failure; spike first.** |
| Timestamps | `detectForVideo(video, performance.now())`, strictly increasing; `runningMode:"VIDEO"`; hand task about 15 Hz, face about 10 Hz, interleaved | `IMAGE` mode resets tracking each call; web has no `LIVE_STREAM`. |
| Mirroring | Feed the un-mirrored frame; mirror only the preview | A mirrored input swaps Left/Right blendshapes and handedness. |
| Head pose | Read `facialTransformationMatrixes[0].data` as **column-major** (`R[r][c]=d[c*4+r]`), translation at indices 12-14; confirm with a one-time console dump | Doc example shows nested arrays but the `.d.ts` says `{rows, columns, data:number[]}`. JS order is unverified. |
| LLM call | temperature 0, `<transcript>` delimiters, `max_tokens` about 1.5x input tokens + 64, no streaming (paste only validated text), 8 s hard timeout, system prompt + mode text first and transcript last for `cache_prompt` KV reuse | From topic 13. Reject empty output, output over 2.5x or under 0.5x input words, loss of numbers/paths/URLs, outputs starting "Sure"/"Here"/"I'll", or echoed tags; on failure paste raw + snippet. |
| LLM lifetime | `keepLocalModelLoaded` default stays false (5-min idle unload); pre-warm `llama-server` at hotkey press | Keeps idle RAM near zero (a competitor complaint). |
| Cleanup default | Set `cleanupMode:"local"`, pre-select Qwen3.5-2B, download on first run | Upstream default is `"openwhispr"` cloud; without this, modes silently fall back to the snippet. |
| Paste | Keep OpenWhispr's paste core (CGEvent Cmd+V; `SendInput` Ctrl+V / Ctrl+Shift+V by window class). Add `org.nspasteboard.AutoGeneratedType` beside the existing TransientType. Output: single paragraph, **no trailing newline**, never auto-press Enter, do not restore the clipboard unless the paste is confirmed. | Topic 19 (OpenWhispr issues #3034, #1174; Claude Code issues #40909, #47658). |
| Telemetry/network | Repoint or disable `updater.js` feed (hardcoded `OpenWhispr/openwhispr`); set `OPENWHISPR_MODEL_REGISTRY_MODE=bundled`; force local/guest onboarding; remove `.env` extraResource and the OAuth steps from the workflow | Upstream default cloud mode calls `api.openwhispr.com`; the "nothing leaves the machine" claim needs a code-level guarantee. |

### STT binary source

## Alternatives Considered

| Category | Recommended | Alternative | Why not |
|---|---|---|---|
| Face + hands | `@mediapipe/tasks-vision` 1.5.0 | `@mediapipe/holistic`, `face-api.js`, `vladmandic/human` | Holistic/legacy packages are unmaintained, with the only Electron issue (#4140) closed stale. `human` uses its own mesh, not the 52 ARKit blendshapes. |
| Custom gestures | Landmark k-NN (own code) | `fingerpose` | Last push 2023, npm 0.1.0 from 2022, built for old TFJS Handpose, rules must be hand-authored from photos. Copy the curl/direction idea only. |
| Custom gestures | Landmark k-NN | `@tensorflow-models/knn-classifier` | Stale (1.2.6, Oct 2023); the logic is 15 lines. |
| Custom gestures (later) | tiny MLP in tfjs on saved landmarks, only if k-NN accuracy disappoints | `onnxruntime-web` | Extra dependency for a 42-20-10-N net. |
| Loudness | `AudioWorklet` | `AnalyserNode` | Polled from rAF, which Chromium throttles when the window is hidden. |
| Rewrite model | Qwen3.5-2B general instruct (Apache-2.0) | `openwhispr-text-edit-*` / `openwhispr-cleanup-*` tunes | Cleanup-only by design, text-edit weights AGPL-3.0; the `cleanup-*` repo licence is unchecked. |
| Rewrite model (weak CPU) | Qwen3.5-0.8B | `LFM2.5-1.2B-Instruct` | Licence on HF is "other" (unchecked terms); vendor speed claims unmeasured. Benchmark only; do not default to it. |
| Rewrite model (upgrade) | Qwen3.5-4B (M2 Pro and up or a discrete GPU) | 4B as default | About 8-10 s on M1, 12 s+ on a CPU-only laptop (derived, not measured). |
| LLM runtime | bundled `llama-server` | Ollama / LM Studio dependency, `node-llama-cpp` | Adds an install step or a second native binding; the fork already manages the server lifecycle. |
| Tests | `node:test` + fixtures | vitest / jest | Upstream already runs 1,500 files on `node:test`; adding a runner is churn. |
| E2E | Playwright `_electron` (experimental, non-blocking) | Spectron | Spectron is deprecated. |
| Fonts | Inter Variable | SF Pro / Segoe UI only | Layout shifts between OSes; the SF Pro licence is OS-bound. |
| Mac distribution v1 | Ad-hoc (`identity:"-"`) + hardened runtime + entitlements, manual updates | Developer ID ($99/yr, notarised) | Recommended **upgrade path #1**: it makes TCC grants (Accessibility, Mic, Camera) persist across updates and enables Mac auto-update. Not in v1 budget. |
| Windows distribution v1 | Unsigned NSIS, document "Run anyway", publish SHA-256 | Azure Artifact Signing ($9.99/mo Basic) | Upgrade path #2. Individual eligibility (US/Canada, org age) is from secondary sources; recheck before relying on it. |
| Release flow | Tag-triggered workflow, per-arch mac artifacts staged then one `publish` job | `electron-builder --publish always` from three parallel jobs | Three jobs racing to create the same release and the two arches racing on `latest-mac.yml`. |

## What NOT to Use

| Avoid | Why | Use instead |
|---|---|---|
| **`@mediapipe/tasks-vision` default asset URLs (gstatic CDN)** | Network fetch breaks offline use and the privacy claim. | Self-hosted wasm and bundled `.task` files. |
| **MediaPipe GPU delegate** (v1) | Open WebGL bugs (#5970, #6433), context loss, Intel iGPU/blocklist hard failures, SwiftShader is very slow. | `delegate:"CPU"`, about 10-15 fps. |
| **Two MediaPipe tasks on two WebGL contexts** | Context conflicts. | One video, one loop, CPU. |
| **MediaPipe Model Maker** | Deprecated, Python 3.10-only, TensorFlow toolchain that cannot ship in Electron. | In-app landmark k-NN. |
| **`fingerpose`**, **`@tensorflow-models/knn-classifier`**, legacy `@mediapipe/holistic` / `hands` / `face_mesh` | Unmaintained. | Own k-NN; `tasks-vision`. |
| **`show:false` / minimised camera window, `requestAnimationFrame` or `requestVideoFrameCallback` as the loop driver** | Throttled when hidden (electron #9567, #42378). | 1x1 non-focusable shown window + `setInterval` + `backgroundThrottling:false`. |
| **`track.enabled=false` to "stop" the camera** | Does not reliably release the camera or LED. | `track.stop()`. |
| **Persistent camera stream or pre-opened camera** | Violates "camera only while recording" and the privacy promise. | Open on key-down, close on key-up; pre-warm models only. |
| **Sending frames over IPC, or writing any frame/image to disk, history, logs or fixtures** | Core privacy constraint. | Send `FrameFeatures` (numbers only). Fixtures contain landmark JSON, not images. |
| **Absolute loudness thresholds** | Mic gain/distance moves the scale 20-30 dB. | Per-user, per-`deviceId` median/MAD baseline, z-scores. |
| **Hysteresis-free, cooldown-free triggers** | The #1 complaint in Gameface and others (flicker, repeated fires). | Enter/exit thresholds about 20-40% apart, 500-800 ms cooldown, rising edge only, decide once per recording at release. |
| **Mouth-shape signals while speaking as primary cues** | `jawOpen`, `mouthSmile*` and `mouthFunnel` move during speech. | Down-weight while `speaking`; prefer brows, head pose, hands. |
| **`customStyle` / `cleanupPrompt` as the mode carrier** | "Restyle only; do not add information", or it drops the safety rules and dictionary. | New `modeInstruction` argument. |
| **OpenWhispr tuned cleanup models (`s1-mini`, `openwhispr-text-edit-*`, `openwhispr-cleanup-*`) for the intent pass** | Cleanup-only; text-edit is AGPL-3.0. | Qwen3.5 general instruct. |
| **Cloud STT/LLM providers, hosted cleanup, accounts, sync, billing, agent, meetings, notes/qdrant, calendars, enterprise policy** | Network surface, native-helper CI cost, contradicts "nothing leaves the machine". | Strip plan (topic 02). **Stub the policy store and cloudApi first, then delete**; do not delete them cold. |
| **Telemetry/analytics uploads** | `AnalyticsService.ts` uploads to the cloud when signed in. | Delete it with auth/sync; show "no telemetry" only after a grep and a network capture confirm it. |
| **GPL code or ideas copied from FluidVoice, VoiceInk, Viral-Doshi/Gesture-Controlled-Virtual-Mouse, eviacam** | Licence policy. | Read for ideas only. OpenLess is AGPL: do not copy either. |
| **Quoting text from licence-less repos** (`multica-ai/andrej-karpathy-skills`, `anthropics/skills`) into default snippets | No licence reported. | Paraphrase; our default snippets are original. |
| **Bumping Electron, TypeScript, better-sqlite3 or llama.cpp during the strip** | Mixes regressions with a destructive refactor. | Strip first, then upgrade one at a time. |
| **Auto-press Enter after paste; typed-character fallback for text containing a newline; Claude Code multi-line output with a trailing newline** | A typed newline submits and runs terminal commands. | Single paragraph, no trailing newline. Typing only as a last resort for newline-free text. |
| **Naming or showing an emotion anywhere** (UI strings, signal names, LLM instructions, history, logs) | Product decision plus Barrett et al. (2019) and EU AI Act Art. 5(1)(f) exposure. | Neutral signal names (`loudness_p90`, `brow_down`, `pause_max`); toast names the mode only. |
| **`uiAccess` or elevation tricks on Windows** | Needs a signed binary in Program Files. | Detect an elevated foreground window and fall back to clipboard + toast. |
| **Upstream `release.yml` as-is** (701 lines) | Azure signing, 10 OAuth secrets, `.env` step, Linux job, 8-shard tests, registry pin. | The trimmed workflow in topic 05, with the verified action versions above. |

## Stack patterns by variant

- Run loudness, pause (VAD) and transcript signals only. The mode engine must treat `face` and `gesture` as `null`, never as an error. Paste is never blocked.
- Paste the (deterministically cleaned) transcript plus the fixed per-mode snippet, one blank line apart. Toast says which path ran.
- Qwen3.5-0.8B, LLM limited to cleanup, snippet always appended in code. Optional Vulkan llama pack via the existing `gpuBinaryManager` mechanism.
- Copy to clipboard and toast "Copied, press Cmd+V". Do not restore the clipboard. Re-check `isTrustedAccessibilityClient` after every update because ad-hoc builds reset TCC grants.
- Show the conflict (Superwhisper, Alfred, Raycast on Mac; PowerToys Run, Flow Launcher on Windows) and offer `Ctrl+Option+Space` / `Ctrl+Alt+Space`.

## Installation

# Added runtime dependency (exact pin)

# Dev-only, optional, non-blocking Electron smoke test

# Build step (new script): copy MediaPipe runtime assets, keep original filenames

#   node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.{js,wasm} -> <static dir>/mp/wasm/

# Build-time downloads (SHA-256 pinned, bundled via extraResources)

#   face_landmarker.task    https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task

#   gesture_recognizer.task https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/latest/gesture_recognizer.task

# First-run download (user-initiated, huggingface.co)

#   unsloth/Qwen3.5-2B-GGUF   Qwen3.5-2B-Q4_K_M.gguf     (default)

#   unsloth/Qwen3.5-0.8B-GGUF Qwen3.5-0.8B-Q4_K_M.gguf   (weak-machine tier)

## Version compatibility

| Package A | Compatible with | Notes |
|---|---|---|
| `@mediapipe/tasks-vision@1.5.0` | its own `wasm/` dir and `.d.ts` of the same version | Keep exact; copy wasm on every bump. Asset names must be unchanged. |
| Electron 43.x | `better-sqlite3@12.11.1`, native helpers, MediaPipe CPU wasm | The combination upstream ships. MediaPipe in a packaged E43 build is **unverified**. |
| electron-builder 26.x (above 26.0.13) | ad-hoc signing needs hardened-runtime entitlements | See contradictions table. |
| llama.cpp `b12110` | Qwen3.5 GGUF | **Unverified** that `b12110` loads Qwen3.5 Q4_K_M; upstream's registry already lists these models, which supports it. Smoke-test before the strip merges. |
| `actions/upload-artifact@v7` | `actions/download-artifact@v8` | Different majors, both current. |

## Unverified items carried forward (do not treat as settled)

## Sources

- npm registry, queried 2026-12-20: `@mediapipe/tasks-vision` 1.5.0 (Apache-2.0), electron 45.8.2 / 43.10.1, electron-builder 26.18.0, electron-updater 6.8.11, vite 8.4.4, typescript 7.1.2, better-sqlite3 13.2.0, react 19.3.1, tailwindcss 4.3.5, zustand 5.1.0, @playwright/test 1.66.1, tsx 4.23.16, @fontsource-variable/inter 5.3.2. (HIGH)
- GitHub API, 2026-12-20: `ggml-org/llama.cpp` tags `b13548` (latest) and upstream pin `b12110`; `ggml-org/whisper.cpp` v1.9.6 with zero release assets; `OpenWhispr/whisper.cpp` 0.0.12 (assets verified); `k2-fsa/sherpa-onnx` v2.0.4; `OpenWhispr/openwhispr` v1.12.7 (MIT); `actions/*` and `ilammy/msvc-dev-cmd` versions. (HIGH)
- Hugging Face API, 2026-12-20: `unsloth/Qwen3.5-{0.8B,2B,4B}-GGUF` Apache-2.0 with `Q4_K_M` files; `OpenWhispr/openwhispr-text-edit-2b-GGUF` AGPL-3.0; `litert-community/MediaPipe-FaceLandmarker` Apache-2.0; `LiquidAI/LFM2.5-1.2B-Instruct-GGUF` licence "other". (HIGH)
- Google MediaPipe model bucket: both `.task` URLs return HTTP 200. (HIGH)
- electron-builder issue #9529 (closed): ad-hoc plus hardened runtime needs camera and audio-input entitlements in main and inherit plists. https://github.com/electron-userland/electron-builder/issues/9529 (HIGH)
- MediaPipe issues #5970 (open), #6433 (open), #5214 (Model Maker deprecated). https://github.com/google-ai-edge/mediapipe/issues (HIGH)
- Electron support policy (latest three majors): https://www.electronjs.org/docs/latest/tutorial/electron-timelines (HIGH for the policy; dates not provided there)
- Topic reports 01-20 in `.planning/research/topics/` (primary synthesis source; confidence as tagged per row and per item above).

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
