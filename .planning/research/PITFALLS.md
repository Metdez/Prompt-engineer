# Pitfalls Research

**Domain:** Local voice + webcam prompting desktop app (Electron fork of OpenWhispr, MediaPipe signal layer, local-LLM rewrite step, paste into terminals, unsigned Mac + Windows releases built without a Windows dev machine)
**Researched:** 2026-12-20
**Confidence:** MEDIUM overall. Fork/strip, paste, licensing and signing findings are HIGH (read in code or on primary pages). Everything about MediaPipe inside a packaged Electron 43, hidden-window throttling, signal thresholds and local-LLM latency is MEDIUM-LOW because nobody has run it yet. Section 11 lists the spikes that convert those to HIGH.

**Evidence tags used below**
- **[V]** verified in this pass against a primary source (GitHub API, Hugging Face page, EU AI Act text, Electron/electron-builder issues).
- **[R]** reported by one of the 20 topic reports (`.planning/research/topics/NN-*.md`) after reading OpenWhispr source or a fetched page. Reliable for what the code says; nothing was executed.
- **[U]** unverified: inference, memory, or a single weak source. Treat as a hypothesis to test.

**Phase vocabulary (provisional, for the roadmapper to rename or merge)**
- **P0** Feasibility spikes (Section 11)
- **P1** Fork import, leak fixes, strip, rebrand
- **P2** Contracts + pure cores (signal extractors, mode engine, prompt layer), built in parallel on fixtures
- **P3** Signal capture inside Electron (camera, MediaPipe, mic loudness)
- **P4** Integration (hotkeys, rewrite pipeline, paste, toast, history)
- **P5** UI (onboarding, settings, gestures, design system)
- **P6** CI, release, Windows verification
- **P7** Calibration and dogfood

---

## Critical Pitfalls

### Pitfall 1: The fork still phones home, and the updater offers upstream's builds to our users

**What goes wrong:**
The "nothing leaves the machine" core value is false on day one. Concretely [R: 02, 05]: (a) cleanup defaults to `cleanupMode:"openwhispr"` = cloud, talking to `api.openwhispr.com` after onboarding; (b) `AUTH_URL` is hardcoded to `https://auth.openwhispr.com` even when `OPENWHISPR_API_URL` is empty; (c) `AnalyticsService.ts` uploads usage events to the upstream cloud whenever signed in; (d) the model registry is fetched from `raw.githubusercontent.com` at launch and every 15 minutes (upstream controls which model URLs we offer); (e) `electron-updater` is configured with `owner: OpenWhispr, repo: openwhispr` and checks at +3 s then every 4 h, so a shipped build would offer **upstream OpenWhispr releases as updates to our app**; (f) MediaPipe, if given no explicit fileset, fetches wasm from `https://www.gstatic.com/mediapipe/` [R: 06].

**Why it happens:**
Defaults in a 385k-line app were set for the upstream business. Dev builds skip the updater (release-only), so the leak is invisible until a packaged build is run.

**How to avoid:**
- Make the very first strip PR the leak-fix PR: repoint or disable `publish` and `updater.js`; set `OPENWHISPR_MODEL_REGISTRY_MODE=bundled` as a code constant, not an env var; force local/guest onboarding (`OnboardingFlow.tsx:176-179` already has a `localOnly -> guest` path); set `cleanupMode:"local"` as the default.
- Investigate whether the existing `localOnly` policy (`managedDevicePolicy.js:146`, `effectivePolicyManager.js:106`) can be forced from a build constant. If yes, it is the cheapest interim kill-switch [U: not tried].
- Always pass an explicit `FilesetResolver.forVisionTasks(<local url>)` and a local `modelAssetPath`/`modelAssetBuffer`.
- Add a CI test that runs the packaged app with the network blocked (or with a proxy that fails on any non-loopback request) and asserts a full dictation works.
- Delete the `.env` entry from `extraResources` and the "Create runtime env" workflow step (OAuth ids are cloud-only; the build fails if the file is missing) [R: 05].

**Warning signs:**
`grep -r "openwhispr.com\|gizmolabs\|OpenWhispr/openwhispr"` still hits runtime code; first launch of a packaged build shows any outbound connection in Little Snitch / `lsof -i` / Wireshark; the app asks to sign in; the updater logs a release whose tag is not ours.

**Phase to address:** P1 (first PRs, before any feature work). Network-capture check re-run in P6 on the release artifact.

---

### Pitfall 2: Big-bang strip of the monoliths breaks hotkey, paste and STT, the actual product

**What goes wrong:**
`ipcHandlers.js` (23.7k lines, 584 handlers, 123 top-level requires), `audioManager.js` (8.7k), `database.js` (15.3k), `settingsStore.ts` (5.4k) wire every feature together [R: 02]. Policy gates sit on the local-model path (`localModelPolicyGate`, `localSpeechGate`; `main.js:1288,1688` awaits `effectivePolicyManager` before startup), so deleting policy hangs or breaks launch. Account scoping (`account_id`, tombstones, `legacy_unattributed`) runs through the history schema. The voice pill is entangled with agent state (`isAgentThinking`, `App.jsx:482`). Deleting by feature then fixing compile errors produces a build that runs but silently drops a hotkey or paste path.

**Why it happens:**
The compiler catches dangling imports, not removed behaviour. Tests that would catch it live in the 514k-line `test/` tree that gets deleted with each feature.

**How to avoid:**
- Follow the report-02 order: delete leaves outright (mobile, docs, non-`en` locales, billing UI, calendars, meetings), but **stub-then-delete** for policy ("allow everything" store), auth and `cloudApi`. One strip step = one PR.
- Gate every strip PR on a dictation smoke test: launch, hotkey down/up, STT returns text, cleanup returns text, paste lands, history row written. Write this smoke test **before** the first deletion (against the unmodified fork) so it is the regression oracle.
- Keep upstream's hotkey/paste/STT unit tests; delete only tests for removed features.
- Do not delete `src/locales/en/prompts.json` with the locales: the cleanup prompt lives there [R: 04]. Trim `i18n.ts`, keep `en`.
- Prune `prestart` / `prebuild:*` `download:*` and `compile:*` chains in the same PR that removes the feature, or dev builds stay heavy and CI breaks on missing downloads [R: 01, 05].
- Accept a hard fork. Do not try to track upstream; cherry-pick only security and STT fixes [R: 02, 20].
- Aim for "network surface gone + heavy features gone" (steps 1-5 of report 02), not a pretty minimal codebase. Defer auth/sync/policy deletion behind stubs.

**Warning signs:**
App hangs on a splash screen after policy removal; `Cannot read properties of undefined` on startup from a removed store; history save silently stops; a hotkey registers but nothing happens; PR touches >3 of the monolith files at once.

**Phase to address:** P1. Smoke test authored first thing in P1.

---

### Pitfall 3: Cleanup is cloud-by-default and the model is not downloaded, so modes silently never fire

**What goes wrong:**
With `useCleanupModel` true, `cleanupMode:"openwhispr"` and `cleanupModel:""`, a local-only fork has `cleanupReachable` false and the **raw transcript is pasted** (`REASONING_SKIPPED`, `audioManager.js:4344-4356`). No error, no toast. Even when a model is chosen but not downloaded, `isAvailable` is false and the same skip happens. No GGUF ships in the installer (all via HuggingFace, on demand) [R: 04]. A tester sees dictation work and concludes "modes are flaky" when the rewrite never ran.

**Why it happens:**
The fallback design is "raw text on any failure", which is correct for dictation but invisible for a product whose value is the rewrite.

**How to avoid:**
- Default `cleanupMode:"local"`, pre-select a model id, and make the model download a required, visible onboarding step with real sizes and resumable progress [R: 17].
- The toast must say which path ran (rewrite, snippet-only, or none) [R: 13]. A silent raw paste is a bug, not a fallback.
- Implement the fallback wrapper in `processTranscription` (set `_cleanupApplied` only on the success return; append the snippet otherwise) and unit-test all four paths: LLM off, no model, model error, validation reject [R: 04 section 7].
- Cleanup config is built in at least three places in `audioManager.js` (`~4405`, `~4744-4818`, `~8033-8143`). Introduce one shared helper or the mode field will be missing on some route [R: 04].

**Warning signs:**
History rows with `mode` set but text identical to the transcript; toast absent after a mode fires; first-run on a machine with no internet pastes raw text.

**Phase to address:** P1 (defaults), P4 (wrapper and toast), P5 (model download UX).

---

### Pitfall 4: Shipping or recommending AGPL / instruction-deaf cleanup models

**What goes wrong:**
OpenWhispr's recommended cleanup models (`openwhispr-text-edit-{0.8b,2b,4b}`, `openwhispr-cleanup-*`, listed in `localSetupTable.json` and `modelRegistryData.json`) are **AGPL-3.0 weights** with commercial licences sold separately [V: Hugging Face page read this session; also R: 13]. Bundling, auto-downloading as a default, or building the mode feature on them puts the MIT claim at risk. Separately, these are fine-tunes flagged `runsOnlyDictationCleanup`: they "can't follow other instructions" (`cleanupPromptProfiles.ts:92-94`), so a mode instruction is ignored or garbled [R: 04, 13]. The `cleanup-*` repos' licences were not checked [R: 13].

**Why it happens:**
The default setup table points at them. They are the best cleanup-only models, so they look like the right default.

**How to avoid:**
- Remove every `openwhispr-text-edit-*` / `openwhispr-cleanup-*` entry from the registry, setup table and `cleanupPromptProfiles.ts`. Mark the whole profile mechanism for deletion; `local.ts:34-50` bypasses the normal prompt path for them.
- Default to a general instruct model: Qwen3.5-2B-Instruct Q4_K_M (Apache-2.0 base), with Qwen3.5-0.8B or LFM2.5-1.2B for weak machines [R: 13]. Record each model's licence in a `THIRD_PARTY_NOTICES` file at P1.
- Same discipline for code: the PROJECT.md rule "avoid GPL" must extend to **read-only references**: FluidVoice, VoiceInk, Viral-Doshi/Gesture-Controlled-Virtual-Mouse, eviacam are GPL; OpenLess is AGPL; `anthropics/skills` and `karpathy-skills` report no licence [R: 08, 11, 14]. Paraphrase prompts; do not paste text from repos without a checked LICENSE.
- Keep MIT `LICENSE` and upstream copyright notice; replace OpenWhispr icons, `openwhispr.icon`, `Assets.car`, and the licensed Yowza brand font [R: 05, 16].

**Warning signs:**
A model id containing `openwhispr-` in the registry after P1; a mode snippet works with Qwen general but not with the default model; `THIRD_PARTY_NOTICES` missing.

**Phase to address:** P1 (registry/profile removal, notices), P4 (model default).

---

### Pitfall 5: Camera "works" in dev and in the test build but returns no frames on a user's Mac

**What goes wrong:**
Four distinct macOS failure modes, all invisible to a developer running `npm start`:
1. **Missing plumbing.** `electron-builder.json` has only `NSMicrophoneUsageDescription`, the entitlements plist only `device.audio-input` [R: 01]. No `NSCameraUsageDescription` / `com.apple.security.device.camera` means the prompt never appears.
2. **Ad-hoc + hardened runtime without entitlements.** electron-builder >= 26.0.13 falls back to ad-hoc signing for arm64 and turns hardened runtime on; `getUserMedia` then **resolves with `readyState:"live"` but no frames, no prompt, LED off** [V: electron-builder #9529, closed as completed; root cause confirmed in thread: hardened runtime needs the camera and audio-input entitlements on main **and** inherited plists; `identity:"-"` with `hardenedRuntime:false` also works]. A second failure on the same path is a launch crash from a Team ID mismatch unless `com.apple.security.cs.disable-library-validation` is present [V: electron-builder #5850]. Report 05 recommended `identity:null`; that avoids #9529 but leaves Chromium's overly broad default entitlements and, on arm64, historically produced the "app is damaged" message that the ad-hoc fallback was added to fix [V: #5850].
3. **Dev-time TCC attribution.** In dev the grant attaches to Terminal/IDE or `com.github.Electron`, so the app appears to work [R: 10].
4. **Grants reset on every update.** Ad-hoc signatures have a designated requirement of `cdhash H"..."`, which changes per build, so Accessibility, Mic and Camera grants reset after each update; paste then silently fails until the user re-grants [R: 05, multiple sources].
Plus: an x64 Electron build on Apple Silicon showed 8-10 s `getUserMedia` plus `NotReadableError` [R: 10, electron#36523].

**Why it happens:**
"Stream is live" is treated as "camera works". Signing mode is chosen for convenience, not tested against the one thing that depends on it.

**How to avoid:**
- Treat "no video frame within ~3 s" as camera failure (use `requestVideoFrameCallback` or a canvas readback), not `readyState`. Camera is best-effort and never blocks audio [R: 10].
- Decide the signing configuration by **testing, on a clean Mac, a quarantined download of the CI artifact** (Safari/Chrome download of the DMG, drag to /Applications, first launch): matrix of `identity:null`, `identity:"-"` + `hardenedRuntime:false`, `identity:"-"` + hardenedRuntime + full entitlements (camera, audio-input, disable-library-validation, JIT, unsigned-memory). Pick the one that gets camera frames, Accessibility and mic working. Record the decision.
- Add `NSCameraUsageDescription`, the camera entitlement on both plists, and a `askForMediaAccess("camera")` twin of the mic flow [R: 01, 10].
- Ship native arm64 and x64 builds; never rely on Rosetta for the arm64 audience.
- After an update, run a re-grant check (`isTrustedAccessibilityClient`, `getMediaAccessStatus`) and show a "re-grant" step. Document this honestly in the README until a Developer ID exists ($99/yr is also what makes Mac auto-update and persistent TCC grants work) [R: 05].
- Debug tool: `tccutil reset Camera <bundle-id>`; `codesign -dr - <app>` to inspect the designated requirement.

**Warning signs:**
Camera LED never lights while the track says live; the permission prompt never appears on a fresh user account; works from `npm start` but not from the DMG; paste works once then stops after a release.

**Phase to address:** P0 (signing matrix spike), P3 (frame watchdog, entitlements), P6 (CI signing config, clean-Mac verification).

---

### Pitfall 6: MediaPipe loads in dev and fails (or leaks to a CDN) in the packaged app

**What goes wrong:**
`@mediapipe/tasks-vision` 1.5.0 needs a `.wasm` (13.8 MB), a loader `.js`, and the `.task` models. Pitfalls [R: 06, 05]: default `FilesetResolver` fetches from gstatic (works online, leaks a request, fails offline); `electron-builder.json` `files` excludes most of `node_modules` so assets are not copied automatically; `fetch`/`instantiateStreaming` of `file://` is restricted and needs `Content-Type: application/wasm`; a privileged custom protocol is the likely fix but **was not tested in Electron 43**; wasm filenames must not be renamed; `new URL(..., import.meta.url)` tricks fail in some bundlers; the only Electron-specific issue found (#4140, legacy holistic) was `locateFile` URLs being prefixed with the app path. Whether the vision wasm needs `SharedArrayBuffer`/COOP-COEP was not confirmed. Also: `close()` can trap (`index out of bounds`) when GPU silently fell back to CPU (#6433) [R: 06].

**Why it happens:**
Vite dev server serves wasm with the right MIME and from `localhost`, hiding every packaging problem.

**How to avoid:**
- Copy `node_modules/@mediapipe/tasks-vision/wasm/*` plus both `.task` files into a static dir via a build step (the Google samples' `copy-wasm.js` pattern); `asarUnpack` them.
- Prefer reading the `.task` in the main process and passing `modelAssetBuffer`; serve wasm through `protocol.registerSchemesAsPrivileged` + `protocol.handle` with the correct MIME. Pass absolute URLs.
- Use `delegate:"CPU"` only. Reasons: M1 GPU context creation failure (#5970), WebGL context loss needs full recreation (#4720), Intel/blocklisted GPUs hard-fail or fall to SwiftShader [R: 06, 18]. At 10-15 fps the CPU cost is acceptable (to be measured).
- One long-lived `FaceLandmarker` and one `GestureRecognizer`, one `<video>`, one loop; wrap every `close()` in try/catch.
- Ship the 3.8 MB and 8.4 MB models inside the installer so first run never waits on a network [R: 17].

**Warning signs:**
Console shows a request to `gstatic.com`; `CompileError: WebAssembly.instantiate(): expected magic word`; works with network, fails in airplane mode; works unpackaged, fails from the DMG/NSIS install.

**Phase to address:** P0 (spike), P3.

---

### Pitfall 7: The signal loop dies when the window is hidden, occluded or throttled, so modes quietly never fire

**What goes wrong:**
The recording renderer may be hidden, unfocused or covered. Chromium throttles timers and `requestAnimationFrame`, and `requestVideoFrameCallback` follows the render cycle [R: 06, 10]. `backgroundThrottling:false` does **not** reliably restore rAF in a hidden window (electron#9567), a hidden window with throttling off can go blank after minutes (#42378), and OffscreenCanvas-in-worker did not update under it (#33703) [R: 06, 10]. The failure mode is "no signals", which looks like "user did not emote". There is also an **architecture conflict between two reports**: report 01 says put the signal layer in the existing dictation-panel renderer so no new IPC is needed, while report 10 recommends a separate 1x1 non-focusable window. Splitting them re-introduces IPC between signal layer and `audioManager`/prompt builder and a second window that can steal focus from the paste target (`showInactive()` on Windows, `focusable:false`).

**Why it happens:**
Developers test with the window foregrounded, and the pill window in OpenWhispr is a visible always-on-top panel until proven otherwise (`MAIN_WINDOW_CONFIG`; whether it hides when idle was not verified [U]).

**How to avoid:**
- Spike first which window hosts what. Preferred: keep the signal layer in the dictation-panel renderer (zero new IPC, same renderer as `audioManager`), and confirm that window is "visible" to the compositor during recording.
- Drive the loop with `setInterval(~100 ms)`, not rAF; set `backgroundThrottling:false`; add `powerSaveBlocker.start('prevent-app-suspension')` during recording [R: 10].
- Add a **heartbeat**: the capture loop counts frames processed; if fewer than N in the last second, log and surface "signal layer stalled" in the debug panel and fall back to audio-only. A stalled loop must be loud in dev.
- Test matrix: window hidden, 1x1, other app fullscreen, Mission Control, screen lock, macOS App Nap, macOS fully occluded, Windows battery saver [R: 10].
- Fallback only if the above fails: capture in a Worker via `MediaStreamTrackProcessor` + `OffscreenCanvas` [R: 10, U].

**Warning signs:**
Frame counter near zero while recording with the app behind other windows; modes fire only when the Prompt Engine window is frontmost; timestamps passed to `detectForVideo` are non-monotonic (MediaPipe requires strictly increasing).

**Phase to address:** P0 (spike), P3.

---

### Pitfall 8: "Liberal" detection becomes noise, and noise destroys trust faster than missed detection

**What goes wrong:**
Each failure here is documented in prior art or follows from the design [R: 08, 09]:
- **Geiger-counter double-firing** near a threshold (Gameface #39: flicker around a threshold sends repeated actions; no hysteresis, no cooldown). Our per-utterance model mostly avoids repeats, but the *evidence accumulator* still flickers without hysteresis.
- **Talking contaminates face signals.** `jawOpen`, `mouthSmile*`, `mouthFunnel` move constantly during speech; a smile detector will fire on speech shapes and "Keep going" fires on everything [R: 06, 08]. No prior-art project handles speech; this is our own design problem.
- **Warm-up longer than the recording.** The fusion design suppresses loudness for the first 3 s of each recording and takes a noise floor from it [R: 09]. A push-to-talk prompt is often 2-6 s, so the baseline step eats most of the signal and a user who starts talking immediately biases the baseline high. Absolute dBFS thresholds are 20-30 dB off between mics.
- **AGC squashes dynamics.** Leaving `autoGainControl` on removes the loudness signal; turning it off for STT is untested, and AirPods/Bluetooth device switches change the scale (baseline must be keyed by `deviceId`) [R: 09; effect on STT is U].
- **Motion is mostly not the user.** Frame-differencing sees auto-exposure flicker, a monitor behind the user, a pet. Use landmark velocity primarily; frame difference only as a low-weight fallback [R: 09].
- **Glasses, low light, head rotation, looking down** corrupt blendshapes, blinks and brows (Tracky-mouse #123, Project Gameface #4210 asymmetry) [R: 06, 08].
- **Hands on the keyboard.** The user holds a key with one hand while the other rests on the keyboard; the Gesture Recognizer will see `Closed_Fist` / `Open_Palm` constantly [U, follows from the hold-key design].
- **Left/right and mirroring.** A mirrored frame swaps blendshape sides and hand handedness; feed the model un-mirrored and mirror only the preview [R: 06, 07].
- **Thresholds are guesses.** The only published blendshape threshold found is stack-chan's smile 0.35 on / 0.20 off; every frown/confusion/nod number in report 06 and 09 is `[U]` [R: 06].

**Why it happens:**
Detection thresholds are tuned on the developer's face, in the developer's lighting, while not talking.

**How to avoid:**
- Apply the report-08 checklist as requirements: rising edge only, hysteresis on every analog signal (20-40% gap), N-frame agreement (3 for cheap, 6+ for expensive), 500-800 ms cooldown, per-recording decision (take the strongest window-level evidence, not the last frame), sustained fraction rather than peak.
- **Talking guard:** when `speaking` is true, exclude or down-weight mouth blendshapes from smile/frown; prefer brows, head pose, hands.
- **Persist the baseline** across sessions per `deviceId` (and per camera); never depend on a per-recording warm-up; default `med`/`mad` only for the first ever run.
- Map only *deliberate* gestures to modes (`Thumb_Up`, custom). Do not map `Closed_Fist`/`Open_Palm`. Require a 300-500 ms hold.
- Gate face signals on landmarker confidence >= 0.5 and on head-pose range [R: 09, 08].
- Build the **near-miss log and live signal meters** early (dev-only) so thresholds are tuned from real sessions, not argument. Ship the sensitivity slider as one scalar that scales all thresholds [R: 08, 09, 15].
- Keep a "none" outcome as a first-class result: a liberal default should still mean most casual prompts get no mode. Track "fraction of recordings with a mode" in dogfood; if it is >60% the defaults are wrong.

**Warning signs:**
Mode fires on >half of recordings; Keep going fires while the user reads aloud neutrally; identical utterance gives different modes across takes; same user in different lighting gets different modes; users say "it's random".

**Phase to address:** P2 (engine behaviour on fixtures), P3 (capture quality), P7 (calibration on recorded real sessions). Spike S7 first.

---

### Pitfall 9: A misfired Swarm or Keep going makes Claude Code act without asking

**What goes wrong:**
Swarm's intent is "act without asking, dispatch parallel sub-agents, use web search". Keep going says "don't stop to ask". With liberal triggers (Pitfall 8) these fire on prompts the user meant to be careful. Pasted into Claude Code with permissive settings, the downside is real edits, deletes, commits, and token cost (multi-agent runs about 15x chat tokens [R: 12]). The PROJECT.md decision "no confirmation before paste, toast after" is sensible for reversible text, but the *text itself* licenses autonomy.

**Why it happens:**
Modes were designed around expressiveness, not blast radius. Report 12's own finding is that current models need **damping** of sub-agent use more than encouragement.

**How to avoid:**
- Every default snippet keeps an explicit carve-out: confirm before destructive or irreversible actions, security-sensitive actions, and side effects outside the working tree (the four stop conditions from superpowers `subagent-driven-development`) [R: 11, 12].
- Swarm wording is *conditional* ("split into independent tracks and run them in parallel where the work is genuinely independent; do small work yourself"), never a count [R: 12].
- **Never auto-press Enter** (OpenWhispr issue #1174 shows the demand; terminals run commands on Enter) [R: 19]. The user always reads and submits.
- Resolve the open priority question explicitly: report 09 orders swarm > research > keep but notes research is the safer choice on a tie. Prefer "research" winning ties between swarm-by-frown/loudness and research-by-pause/tilt, unless a swarm *gesture* fired (explicit beats inferred).
- The rewrite must not escalate: no caps, no "CRITICAL/MUST/NEVER", no "be thorough" [R: 12].

**Warning signs:**
Dogfood users report an agent doing something they did not ask for right after a loud sentence; Swarm fires on frown alone with no gesture; snippet text lacks a destructive-action clause.

**Phase to address:** P2 (snippet defaults, tie-breaking), P4, P7.

---

### Pitfall 10: Pasting multi-line rewritten prompts into Claude Code collapses, auto-submits, or hides the text

**What goes wrong:**
- Claude Code folds any paste above ~800 chars or with more than two line breaks into `[Pasted text #N +M lines]`, so the user cannot review what was written before submitting. OpenWhispr issue #3602 is open; the 800-char constant is the reporter's claim and was not checked against Claude Code source [V: issue read this session; constant U].
- A **trailing newline auto-submits** in iTerm2 (anthropics/claude-code #40909, v2.1.87) and a v2.1.105 regression on Windows mintty stripped newlines or submitted early (#47658). **Both were closed `not_planned`** [V: GitHub API this session], so they are not going to be fixed for us. Bracketed paste is not a guarantee.
- Our output is *longer and multi-line by design* (rewrite + appended snippet), exactly the shape that triggers all of the above.
- A prompt that arrives collapsed may be treated differently by the agent (a third-party report says pasted-only instructions were treated as untrusted for outward actions [R: 19, U]). Whether Swarm text inside a collapsed paste is honoured is **untested**. Related open Claude Code reports claim the model reads the start of a long paste and acts on that part [V: #114589 exists and is open; weak evidence, one model].

**Why it happens:**
Dictation apps were designed for chat boxes and documents, not for a TUI with its own paste semantics.

**How to avoid:**
- Output contract: no leading/trailing whitespace, **no trailing newline**, single paragraph by default, at most one blank-line-separated block when a snippet is appended; aim for < ~700 chars so it stays inline [R: 19].
- Put mode intent **early** as well (written into the first sentence by the rewrite) and A/B whether prepending vs appending the fallback snippet changes agent behaviour (S6).
- Chunked paste (<= 700 chars, 150 ms apart) is a v2 option; it costs several undo steps [R: 19].
- Run the manual test matrix in Section 8 each release (1-line, 3-line, 1000-char, trailing-newline inputs across iTerm2, Terminal.app, Ghostty, Warp, VS Code/Cursor terminal, Windows Terminal, Git Bash/mintty, WSL, Codex CLI, Slack, ChatGPT web, claude.ai).
- Toast text states what was pasted, so a collapsed paste is not a mystery.

**Warning signs:**
Prompt submits itself; the user sees `[Pasted text #1 +4 lines]` after every Swarm; the agent ignores the appended mode text.

**Phase to address:** P0 (S6 measurement), P4 (output contract), P6 (matrix).

---

### Pitfall 11: Paste "succeeds" but the text is lost, or the clipboard restore destroys it

**What goes wrong:**
Documented upstream failures [R: 19]: #3034 (Warp/Wayland: paste "succeeds", prompt stays empty, then the restore wipes the transcript); #829 (Windows: pastes over ~200 chars logged as success but nothing arrives, suspected race); #2059 (elevated windows silently drop `SendInput` due to UIPI; no elevation detection in the helper); macOS Accessibility not granted or **reset after an update** (Pitfall 5) so `AXIsProcessTrusted()` fails; secure input / password fields; held modifiers (Right Option push-to-talk is still down at release, so Cmd+V becomes a different chord or types a symbol); IME composition. The push-to-talk design is the specific hazard: OpenWhispr holds paste if modifiers are held (`clipboard.js:1894`) and that guard must survive the strip.

**Why it happens:**
Clipboard + synthetic keystroke is inherently fire-and-forget; the code logs success without evidence.

**How to avoid:**
- Keep OpenWhispr's paste core: lazy transient pasteboard item, restore only after the target's read is observed. Add `AutoGeneratedType`; on Windows exclude from clipboard history (`ExcludeClipboardContentFromMonitorProcessing`, `CanIncludeInClipboardHistory=0`) [R: 19; Windows formats U].
- **Unconfirmed paste means no restore:** leave the text on the clipboard and show "Copied. Press Cmd/Ctrl+V" [R: 19].
- Detect elevated foreground windows on Windows (`OpenProcessToken`/`TokenElevation`); on mismatch fall back to clipboard + toast. Do not ship `uiAccess` [R: 18].
- Hold paste while modifiers are down; test release-order edge cases (release Right Option, then paste).
- Never use typed-unicode fallback for text containing `\n` (a typed Return submits) [R: 19].
- Keep the "Accessibility is optional" onboarding behaviour (clipboard-only) from OpenWhispr (#394 lesson) [R: 17].

**Warning signs:**
Paste succeeds in logs but target empty; clipboard contents differ from last transcript after a failed paste; long (>200 char) Windows pastes vanish; paste worked before an update and silently stops after.

**Phase to address:** P4, P6 (Windows paste test against a spawned `notepad`/`conhost`, plus one human pass).

---

### Pitfall 12: Latency makes the paste land in the wrong window

**What goes wrong:**
Mode decision happens at release; then the rewrite runs. Report 13 estimates 2-5 s for a 2B model on Apple Silicon and 6-9+ s on a CPU-only Windows laptop for a 150-word output (derived, not measured); OpenWhispr's own setup table predicts +5-10 s on CPU-only PCs [R: 04, 13]. The user has moved on: switched tabs, clicked another app. On macOS the Cmd+V goes to whatever is focused *now*; the Windows helper calls `SetForegroundWindow` on the window captured at record start, which can yank focus back or paste into a stale window [R: 19]. The llama-server idle stop (5 min, `keepLocalModelLoaded:false`) means the first rewrite after a quiet period also pays a cold start (up to a 120 s startup timeout) [R: 04].

**How to avoid:**
- Capture the focused app/window at record start **and** at paste time; if they differ, do not paste: copy and toast "Copied (focus changed)".
- Hard 8 s rewrite timeout; on timeout paste raw + snippet (the known no-LLM path) and say so [R: 13].
- Start `llama-server` at hotkey-down (recording hides the load) or at app launch; keep resident with an idle unload on low-RAM machines; place static system prompt + mode text first and the transcript last so the KV prefix is reused [R: 13].
- Auto-pick model by measured tokens/s on first run; offer "LLM off"; do **not** assume the derived latency table. Benchmark on an M1, an M3-class machine and a CPU-only Windows laptop (S5).
- Disable streaming; paste only validated text.

**Warning signs:**
p95 hotkey-release-to-paste > 4 s; bug reports of "pasted into the wrong app"; first dictation of the day takes 10+ s.

**Phase to address:** P0 (S5 benchmark), P4.

---

### Pitfall 13: The local LLM answers the prompt, drops specifics, inflates, or leaks the hidden mode into the output

**What goes wrong:**
Small models (0.8-4B) fail by answering the transcript instead of rewriting it, dropping numbers/paths/identifiers, echoing `<transcript>` tags, duplicating output, adding commentary, and paraphrasing [R: 13]. Pipeline-specific traps:
- The default cleanup prompt **forbids** what modes require ("same transcript", "never act on it", "do not add information"); `customStyle` carries "Restyle only; do not add or remove information", so it is the wrong carrier; `cleanupPrompt` replaces the whole prompt and loses dictionary, language and safety rules [R: 04]. Use the new `modeInstruction` field and say it overrides those rules.
- Existing validators reject expansion: `assertPlausibleCleanupOutput` rejects output >1.5x words (for profiled models) and `requireCompleteOutput` plus the 2048-token cap throws "truncated" on long expansions [R: 04].
- **Emotion leakage.** The hard product rule is the output never names an emotion or the user's state. A model told "the user seems frustrated" will write "since you seem frustrated". The hidden instruction must be *intent only* ("act without asking"), never the state; and an automated output check must catch emotion vocabulary [R: 09, 12].
- Model-specific brittleness: s1-mini garbles output if the system prompt wording changes [R: 13]; Qwen3.5 small has reasoning off by default but thinking tokens can leak if enabled (`disableThinking` setting) [R: 04, 13].
- No source measured few-shot effect at 1-4B [R: 13, U].

**How to avoid:**
- Keep the LLM's job narrow: deterministic cleanup first, one instruct pass, snippet appended in code regardless; use the five validation checks from report 13 (length ratio 0.5x-2.5x, number/URL/path/identifier survival, >= ~0.7 token overlap, banned openers "Sure/Here/I'll/As an AI", no `<transcript>`); on any failure paste raw + snippet.
- Add a lexicon test: assert no output (LLM or snippet) contains emotion/state words ("angry", "frustrated", "confused", "excited", "annoyed", "upset", "you seem", "I can tell" and so on) across the eval set. Fail CI on it.
- Build the **30-prompt eval set before choosing the default model** (questions to the AI, commands, numbers, paths, code identifiers), run on all target hardware, and re-run on model or prompt change (S5). Greedy decoding, temperature 0.
- Treat "rewrite improves the prompt" as unproven until a human blind-compares raw vs rewritten on real dictations; the deterministic snippet fallback may already capture most of the value.

**Warning signs:**
Output contains answers or "Sure"; file names changed; output 2x the length of input; toast says "rewrite" but text is just the raw text plus snippet; emotion words in History.

**Phase to address:** P2 (prompt layer with fake LLM), P4 (real model wiring), P7.

---

### Pitfall 14: Hotkey defaults collide, silently fail, or fight each other

**What goes wrong:**
- **One activation mode for the whole manager.** OpenWhispr's `activationMode` is global: with `push`, `Alt+Space` also becomes hold-to-talk; with `tap`, `RightAlt` toggles. "Toggle on Option+Space, hold on Right Option" needs per-slot mode (two slots) [R: 03]. Holding Right Option then tapping Space is physically `Alt+Space` and fires the toggle mid-hold.
- **Validator rejects the default.** `hotkeyValidator.ts:262` lists `Alt+Space` as reserved [R: 03].
- **Mac:** Superwhisper's default toggle is Option+Space [V per report 03], and Alfred/Raycast commonly use it [U]; `globalShortcut.register` returns `false` silently on conflict; Option+Space types a non-breaking space for people who use it [U]. Lone Right Option needs Input Monitoring/Accessibility (an extra TCC prompt, reset on update per Pitfall 5).
- **Windows:** Alt+Space is the system menu; `RegisterHotKey` should be able to claim it [U], but nobody confirmed Electron swallows it. A hook-only binding would not (every path in `windows-key-listener.c` ends in `CallNextHookEx`) [R: 03]. PowerToys Run / Flow Launcher conflict [U]. Right Alt is AltGr on AZERTY/QWERTZ/Spanish layouts (synthetic Ctrl+Alt); a lone Right Alt can trigger menu-bar focus on release [R: 18]. Some laptops have no right Alt.

**How to avoid:**
- Split into two slots (`dictationToggle` tap, `dictation` hold) per report 03 (~30-60 lines); remove `Alt+Space` from the reserved list; ignore the toggle while the hold key is down.
- Check the return value of `register()`; on failure show the conflict inline and offer `Ctrl+Option+Space` / `Ctrl+Alt+Space` as fallback. Consider **defaulting Windows to a non-Alt+Space combo** until S4 proves Alt+Space is swallowed and does not break the system menu [R: 18 suggests exactly this].
- Never swallow `RMENU` events; keep `IsAltGrCtrl` logic; provide Right-Ctrl / F-key alternatives; test with a German layout.
- First-run hotkey step must test both bindings live (as in the proposed onboarding) [R: 17].

**Warning signs:**
Hotkey "does nothing" on a user's machine with another launcher; Windows system menu pops up on toggle; push-to-talk starts a toggle session; AltGr typing triggers recording.

**Phase to address:** P0 (S4), P4.

---

### Pitfall 15: "We don't have a Windows machine" is a release blocker, not a footnote

**What goes wrong:**
Upstream has **zero automated Windows runtime tests** (tests job is ubuntu-only; no Playwright, no fake-device flags) [R: 18]. The Windows-specific failure list (UIPI, AltGr, IME, Windows Terminal multi-line warnings, `Chrome_WidgetWin_1` VS Code/Cursor not in the terminal list, camera held exclusively by Zoom/Teams, Intel iGPU, Defender flagging a `WH_KEYBOARD_LL` + `SendInput` helper) cannot be seen from a Mac. The helper download fallback points at upstream's releases (`windows-key-listener-v*`, `windows-fast-paste`) [R: 05, 18]. whisper.cpp binaries come from `OpenWhispr/whisper.cpp`, a third-party fork [R: 05]. Hosted runners have no camera/mic and the runner is an elevated admin (so UIPI is untested) [R: 18, U].

**How to avoid:**
- Windows PR job from day one: `ilammy/msvc-dev-cmd` + `cl` compile of helpers, native hotkey-parse test, unsigned `build:win`, and a Playwright `_electron.launch()` smoke with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-video-capture=<clip>` gated by `PE_TEST_FAKE_MEDIA=1` (flag behaviour in Electron 43 is `[U]`; S2) [R: 18, 20].
- Always compile helpers in our CI; delete all upstream-release download fallbacks; mirror or pin the whisper.cpp release to `ggml-org` with a checked SHA-256 [R: 05, 18].
- Camera error map: `NotAllowedError`, `NotReadableError`, `NotFoundError`, `OverconstrainedError`, no frame in 3 s each map to a toast and `ms-settings:privacy-webcam`; Zoom/Teams holding the camera is a **normal** case that falls back to voice-only [R: 10, 18].
- **Make "a human with a Windows machine runs the manual matrix once before the first public release" an explicit milestone gate.** Borrow a machine, or rent a Windows VM/cloud PC for the session (Hyper-V/Parallels cannot fully exercise real cameras; budget for a physical laptop test of camera, AltGr, Intel iGPU).
- Submit helper binaries to Microsoft's false-positive portal, publish SHA-256s, and build them in public CI for provenance [R: 18].

**Warning signs:**
Windows job has never run a packaged exe; "works on my Mac" is the only evidence for hotkey/paste; helper exe missing after install (AV quarantine); CI green but Windows users cannot record.

**Phase to address:** P1 (CI skeleton and helper builds), P6 (gate). Plan the Windows hardware access in P0.

---

### Pitfall 16: Unsigned release engineering: updater, release type, races, and first-run friction

**What goes wrong:**
- **Mac auto-update cannot work unsigned.** Squirrel.Mac needs a signed app; ad-hoc builds fail the update [V: Electron code-signing docs and multiple write-ups via search; electron-updater-specific docs not found]. A failing updater shows users error toasts.
- Gatekeeper since Sequoia: Control-click Open no longer overrides; users need System Settings > Privacy & Security > Open Anyway, available for ~1 hour after the attempt; quarantined arm64 builds can show "damaged" (see Pitfall 5) [R: 05]. Windows SmartScreen warns on every unsigned installer, and EV certs no longer give instant reputation [R: 18].
- `publish.releaseType` is `draft` upstream, so a tag push can produce a release nobody sees; three parallel jobs racing to create the same release; per-arch mac manifests (`latest-arm64-mac.yml` vs `latest-x64-mac.yml`) overwrite each other if not staged; `package.json` version must equal the tag [R: 05].
- Upstream workflow includes secrets-dependent steps (Azure signing, Apple notarize, 10 OAuth ids, model-registry pin); `afterSign` throws unless signatures verify; `forceCodeSigning:true` [R: 05].
- **Action pins:** report 05 doubted `checkout@v7`, `setup-node@v7`, `cache@v6`, `upload-artifact@v7`, `download-artifact@v8`. Verified this session: latest releases are v7.0.1, v7.2.0, v6.1.0, v7.0.2, v8.0.2, so they exist [V]. Pin by SHA anyway (upstream discipline) [R: 20].
- **Electron 43** is no longer the newest line (latest releases seen: 45.8.2, 44.13.3, 43.10.1) [V]. Security-patch support covers only the latest few majors; plan a bump before 43 drops out.

**How to avoid:**
- Ship v1 with the updater **disabled or reduced to "new version available, open Releases page"**; remove the `autoUpdater.setFeedURL` to upstream either way [R: 05].
- Use `electron-builder.unsigned-win.json` as the Windows base; set `releaseType: release`; stage per-arch artifacts then run a separate `publish` job (upstream `release.yml:666-701`); add the version-equals-tag check [R: 05].
- README with two install paths (Open Anyway / "More info > Run anyway"), the `xattr -dr com.apple.quarantine` path [U], published SHA-256s, and an honest "re-grant Accessibility after each update" note.
- Upgrade order when money allows: Apple Developer ID ($99/yr; also fixes TCC persistence and Mac auto-update), then Azure Artifact Signing (~$10/mo; eligibility for individuals should be re-checked [R: 05]).
- Make `test (ubuntu)`, `test (windows)`, `test (macos)` required checks before enabling auto-merge; with none required `gh pr merge --auto` merges immediately [R: 20]. A check may need to have run before it can be selected as required [U].

**Warning signs:**
Release exists only as draft; two mac manifests; users report "app is damaged"; update toast errors; auto-merge lands a red PR.

**Phase to address:** P1 (publish/updater repoint), P6.

---

### Pitfall 17: Emotion-recognition framing creates legal and trust exposure, and the dev recorder can break the "nothing stored" promise

**What goes wrong:**
- **Law.** EU AI Act Art. 5(1)(f) prohibits "the use of AI systems to infer emotions of a natural person in the areas of workplace and education institutions", except for medical or safety reasons; that sentence has **no biometric qualifier** (the biometric condition appears in point (g), and the Art. 3 definition of an emotion recognition system is a separate question that was not fetched) [V: article text read this session; scope of the definition U]. Our users prompt at work. Internal names like `frown`, `confused`, `pleased`, or marketing saying "reads your face" invite the reading that this is emotion recognition. Report 17 notes the science (Barrett et al. 2019) that facial configurations are not reliable emotion signals, which makes claims of emotion detection both legally risky and wrong.
- **Naming drift in the repo.** PROJECT.md bans emotion words in *output*; but code, evidence strings, logs, commit messages, README, and settings labels also shape the legal and trust story.
- **The dev recorder.** Report 20 proposes a dev flag that dumps `FrameFeatures[]` and raw landmarker JSON to disk so fixtures can be "recorded once, replayed forever". Blendshape/landmark streams are derived from a face. Committing them as fixtures, or leaving the recorder reachable in a release build, contradicts "no video or image is ever stored" in spirit and creates personal data in a public repo.
- **History as an inferred-state log.** Storing which mode fired plus evidence builds a per-user record of behaviour signals.

**How to avoid:**
- Neutral vocabulary everywhere (code, evidence keys, logs, UI, docs): "delivery signals", `brow_down`, `loudness_p90`, `pause_max`; never `angry/frustrated/confused/happy`. Add a lint/grep check in CI for the emotion lexicon over `src/promptengine/`, locales and docs.
- Use the report-17 copy: "notices how you're delivering a prompt (volume, movement, head tilt, pauses, hand signs) and adjusts the wording. It does not identify emotions." Camera is optional, off-by-default until the user opts in, and "voice only" is a first-class equal-weight choice.
- History stores text + mode only. Evidence goes to the in-memory debug panel, off by default.
- Dev recorder: compile-time dev-only, writes outside the repo, never auto-commit; fixtures committed to the repo must be **synthetic or from consenting team members, reviewed, and contain landmarks only**, no frames. The release build must not contain the recorder code path.
- Get counsel before any EU-facing launch; treat the Art. 3(39) definition and the Commission guidance as to-read items. Confidence in this section: MEDIUM.

**Warning signs:**
Grep for emotion words in `src/` returns hits; a fixture file in git contains 478-point landmark arrays from a named person; README says "emotion" or "mood".

**Phase to address:** P2 (naming and fixture policy), P5 (copy), P6 (release-build check).

---

## Moderate Pitfalls

### Pitfall 18: Contracts disagree before parallel work starts

**What goes wrong:**
The parallel-build design depends on small fixed interfaces (report 20), but the reports already diverge [R: 09 vs 20]:
- Mode identifiers: `keep_going` / `research` (09) vs `keepGoing` / `research` / `none` (20); PROJECT.md says "Research first", "Keep going".
- `ModeDecision.evidence`: structured objects with `signal/value/u/t` (09) vs `string[]` (20); `confidence` semantics differ.
- `FrameFeatures.loudness` "0..1 RMS, per-user-calibrated" (20) vs z-score against a persisted per-device median/MAD (09). Calibration state has no home in the contract.
- **Missing inputs.** Report 09 needs hand wrist velocity in face-widths per second, pause runs, filler counts, noise floor, and device id; the contract's `gesture:{name,score}` carries no landmarks, `speaking:boolean` carries no pause statistics, and there is no field for custom-gesture k-NN output vs built-in label. Circle/wave "swarm" motion detection (report 07) needs hand-point history.
- Sensitivity: continuous 0..1 (09) vs a 3-stop Calm/Balanced/Eager slider (15).
- Settings that cross the seam: gesture->snippet maps, enabled flags, per-mode snippets, `modeInstruction`, all need serialisable shape.

**How to avoid:**
- PR #0 `contracts.ts` must reconcile these before any lane starts: one enum with display labels kept separate (`swarm | research_first | keep_going | none` ids, UI strings elsewhere), structured evidence, a `HandFeatures {present, handedness, wristSpeed, label, score}` and `AudioFeatures {rmsDb, noiseFloorDb, silentRun}` sub-object, versioned (`schemaVersion`) because fixtures will be replayed for months.
- Add one end-to-end fixture that goes capture-output JSON -> `decideMode` -> `rewrite` -> `PromptResult` so contract drift fails a test.
- Stay with the single-facade rule: failure inside `promptengine.finish()` falls back to raw transcript; never blocks paste [R: 20].

**Warning signs:**
Two lanes both define `Mode`; a fixture regeneration needed after every PR; the engine reads a field the extractor never produced.

**Phase to address:** P2 (before any lane starts).

---

### Pitfall 19: Gesture work built on tooling that is dead, undefined, or over-fitted

**What goes wrong:**
- MediaPipe Model Maker is **deprecated** (maintainer, 2026-06-25), Python 3.10 only, last PyPI release April 2024; `fingerpose` is unmaintained (last push 2023); `@tensorflow-models/knn-classifier` stale [R: 07].
- The built-in recognizer has 8 labels including `None`; there is no wave or "swarm". The swarm gesture is **undefined until the user supplies photos** [R: 07, PROJECT.md].
- Landmark k-NN from a **single photo** gives one template; with no negative class and an uncalibrated reject distance it will fire on random hands. Static-pose templates from photos are also sensitive to camera angle and hand scale.
- Custom-gesture UI in report 15 assumes Model Maker training; report 07 says that cannot ship in Electron. The "Teach a gesture" flow must be k-NN on normalised landmarks.
- Handedness flips on mirrored input [R: 07].

**How to avoid:**
- v1: built-ins (`Thumb_Up` -> Keep going) + a ~100-line landmark k-NN layer (kinivi normalisation: subtract wrist, divide by max abs; cosine distance; reject threshold; hold-time gate 300-500 ms; majority vote over 8-16 frames) + wave/circle rules over wrist/tip history, only if the swarm gesture turns out to be motion [R: 07].
- Capture 20-30 jittered frames per gesture plus a mandatory "other hand poses" negative set (resting hand, typing hand, fist, open palm) used for the reject class.
- Block the roadmap's swarm-gesture task on getting the photos; do not invent the gesture.
- Keep the stored artefact to numbers (landmark vectors), never frames, and say so in the capture modal.

**Warning signs:**
Gesture fires with the hand resting on the keyboard; added gesture breaks existing ones (cross-confusion); accuracy collapses when the user changes seat or distance.

**Phase to address:** P2 (k-NN, negatives), P5 (teach flow). Swarm gesture definition = external dependency.

---

### Pitfall 20: Hesitation and "long pause" signals built on transcript fillers that the STT removes

**What goes wrong:**
Whisper tends to drop fillers; Parakeet behaviour unknown [R: 09]. A "research first" rule that counts "um/uh" from the transcript will rarely fire. Pause detection from VAD needs a speech/silence decision that also handles keyboard clatter and background talk. `Hesitation` is the main non-face input for Research first, so if it fails the mode depends on a head tilt that glasses/angles degrade.

**How to avoid:**
- Pause from the audio worklet (silent run >= ~1.2 s *inside* the utterance); fillers only as a bonus. Use an AudioWorklet, not `AnalyserNode` + rAF (throttled when hidden) [R: 09].
- Reuse the single mic stream OpenWhispr already opens (`audioManager.js:1072`) rather than opening a second `getUserMedia` for loudness. Opening a second capture is a source of device-switch and AirPods profile problems [U]; check existing constraints before editing and measure the effect of `autoGainControl:false` on STT accuracy across 2-3 mics (S10) [R: 09].

**Phase to address:** P3, P7.

---

### Pitfall 21: Onboarding and permission UX dead-ends

**What goes wrong:**
OpenWhispr's flow is 10+ steps starting with auth [R: 17]. A camera prompt answered "Don't Allow" is never re-shown by macOS [R: 10]; permission changes may need an app restart; Accessibility and Input Monitoring both needed on macOS for paste and for the lone-modifier hotkey; a "System & App Protection Override" macOS setting was reported (#3884, single report [R: 19]).

**How to avoid:**
- Follow the report-17 order and wording: Microphone -> Paste (Accessibility, optional) -> Hotkey -> Camera (optional, last, "Voice only for now" equal weight) -> demo. Prime in our UI first; fire the OS dialog only after a click.
- Denied state is a calm inline row with deep link (`x-apple.systempreferences:com.apple.preference.security?Privacy_Camera`, `ms-settings:privacy-webcam`, both `[U]`; verify in S2) and a "Re-check" on window focus and a Relaunch button.
- State "no telemetry" in the UI only after the Pitfall 1 audit passes.
- Include a re-grant check after update (Pitfall 5).
- English-only v1: prompts and snippets live in locales; a non-English dictation would get an English snippet appended. Say so rather than half-supporting it.

**Phase to address:** P5.

---

### Pitfall 22: Idle resource footprint reproduces the competitors' top complaint

**What goes wrong:**
Wispr Flow users complain about ~800 MB RAM and idle CPU; Electron + MediaPipe + llama.cpp + Whisper can exceed that [R: 14]. Keeping `llama-server` and models loaded, an always-on-top transparent window, or any camera pre-warm adds up. Windows transparent always-on-top windows add GPU cost [U].

**How to avoid:**
- Camera closed except during recording (`track.stop()`, not `enabled=false`) [R: 10]; MediaPipe tasks created at record start or lazily and `close()`d on idle; llama-server idle unload (default 5 min; consider 10 on 8 GB machines).
- Track idle RSS and CPU in a CI-adjacent manual benchmark; set a budget (for example idle < 300 MB with models unloaded) and fail review if exceeded [target U].
- Pre-warm only cheap things (wasm compile, `.task` buffer read); accept 300-800 ms of missing video signal at the start of a recording [R: 10].

**Phase to address:** P3, P7.

---

### Pitfall 23: Design assumptions copied from references that do not apply to desktop overlays

**What goes wrong:**
Mobbin has no native desktop dictation overlays; report 15 and 16's pill specifics are conventions, not observed [R: 15, 16]. The report-15 "Undo" on the toast depends on restoring a clipboard and sending the target's undo, which conflicts with Pitfall 11 ("never restore unconfirmed") and is not required by PROJECT.md. Accessibility details: old `text-tertiary` fails AA (3.05:1); colour-blind safety of the three mode colours was **not simulated** [R: 16]. Overlay windows: `focusable:false`, `alwaysOnTop:'screen-saver'`, `setIgnoreMouseEvents` behave differently on macOS full-screen spaces and Windows [U].

**How to avoid:**
- Screenshot Wispr Flow and Superwhisper pills before pixel specs [R: 15].
- Drop Undo from v1; the toast says which mode fired and that is enough.
- Run Coblis/Stark on the mode colours; replace tertiary text token; honour `prefers-reduced-motion`.
- Test the overlay over a full-screen app on both OSes; confirm the pill never takes focus (it would break paste).

**Phase to address:** P5.

---

### Pitfall 24: Test infrastructure traps in the inherited repo

**What goes wrong:**
`npm test` globs only `*.test.js` (TS modules must be tested from `.test.js` or the glob widened) [R: 20]; `src/tsconfig.json` is `strict:false`; Playwright's Electron support is experimental; "fake camera" flags in Electron 43 are unverified, and macOS CI runners have no TCC camera permission [R: 20]. Trunk-based continuous merging to `main` with weak checks ships regressions into the hotkey/paste path.

**How to avoid:**
- First PR widens the test glob and adds the `src/promptengine/` folder; our new code is strict TS even if upstream is not.
- Unit-test pure cores on fixtures (mode engine table tests incl. monotonic-in-sensitivity property, prompt snapshots with fake LLM, extractor tests from recorded landmarker JSON, hotkey reducer). Do not make the camera smoke a merge gate in v1 [R: 20].
- Required checks on `main` before enabling auto-merge (Pitfall 16).

**Phase to address:** P1/P2.

---

## Minor Pitfalls

### Pitfall 25: Smaller traps worth a line each

- **`AutoGeneratedType`/`ConcealedType`:** Maccy honours Transient but Raycast handling is untested; test clipboard-history pollution (Maccy, Raycast, Paste, Win+V) [R: 19].
- **Pasting into Chromium targets:** OpenWhispr *types* unicode instead of pasting there; it refuses text with newlines or >2000 chars [R: 19]. Check that this path does not change behaviour for our multi-line outputs.
- **`NSAccessibilityUsageDescription` claims:** the onboarding line "it can't read your screen" is only honest if the helpers read nothing; verify before printing [R: 17].
- **IME composition** can swallow paste; low impact, defer [R: 18].
- **Sensitivity naming:** a continuous scalar vs a 3-stop slider; pick one before UI is built [R: 09, 15].
- **Camera device selection:** persist `deviceId` as `{ideal}` so a missing external camera falls back instead of throwing; labels are empty until permission is granted [R: 10].
- **Tongue/neutral blendshape index:** output has 53 entries (`_neutral` at index 0); `tongueOut` is always ~0 [R: 06].
- **Matrix.data layout and sign conventions** (column-major assumed; pitch/yaw signs) must be confirmed by logging once; the docs example and `.d.ts` disagree [R: 06].
- **Cursor/Windsurf prompting guidance** is unverified; test snippets on the user's actual Claude model (BP says behaviours differ by model) [R: 12].
- **Star counts / licences** in reports 08, 11 came from the API and may be off; recheck before quoting publicly [R: 08, 11].

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Flag cloud features off instead of deleting | No refactor risk | Dormant code still phones home, bloats CI (native helpers), keeps AGPL/registry references | Only for policy/auth/cloudApi as a **temporary stub** between PRs; delete afterwards |
| Edit `audioManager.js` / `ipcHandlers.js` freely for our features | Fast first demo | Giant-file merge pain, hidden coupling, impossible review | Never; keep new logic in `src/promptengine/` and limit upstream touches to 3 seams logged in `FORK-DIFFS.md` |
| Hardcode default thresholds from report 06/09 | Gets a demo working | Thresholds tuned to one face; invisible misfires | Only as defaults behind the sensitivity scalar, and only until the near-miss log exists |
| Skip contracts PR and "just call each other" | Starts coding today | Four lanes disagree on `Mode` and features (Pitfall 18) | Never |
| Ad-hoc sign with defaults | CI "just works" | Camera black frames or launch crash, TCC reset (Pitfall 5) | Never untested; choose by clean-Mac matrix |
| Ship v1 with the upstream updater and rely on "draft" releases | Looks professional | Updates point to upstream; failing Mac updates | Never |
| Append snippet at end without testing position | Matches PROJECT.md wording | May be ignored in collapsed pastes (S6) | Until S6 measures it |
| Use a cleanup fine-tune "because it's recommended" | Best cleanup quality | AGPL + ignores mode instructions | Never |
| Test only on one Mac | Fast | Windows regressions invisible; Intel Mac untested | Never past P1; Windows human pass is a release gate |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| MediaPipe tasks-vision | Default fileset (CDN), `file://` wasm, GPU delegate, `timestamp` not increasing | Local fileset + `modelAssetBuffer`, privileged protocol, CPU delegate, `performance.now()` per call, try/catch `close()` |
| Chromium `getUserMedia` (camera) | Trust `readyState:"live"`; retry loops; `track.enabled=false` | Frame watchdog; no retry during a hold; `track.stop()`; `{deviceId:{ideal}}` |
| Electron permissions | Allowing every `media` request | `setPermissionRequestHandler` scoped to our origin and `video/audio` only |
| electron-builder (mac) | `identity:null` assumed safe on arm64; entitlements only on main | Test matrix on clean Mac; entitlements on main **and** inherit plists |
| electron-updater | Left pointing at upstream | Disable or repoint; Mac needs Developer ID |
| llama.cpp `llama-server` | Streaming output pasted raw; 300 s HTTP timeout; cold start on first use | Validate then paste; 8 s product timeout; start at hotkey-down |
| `getCleanupSystemPrompt` | Using `customStyle`/`cleanupPrompt` to carry the mode | New `modeInstruction` appended after the prompt, overriding "same transcript"/"never act on it" |
| Claude Code TUI | Multi-line, trailing newline, >800 chars | One paragraph, no trailing newline, < ~700 chars, never Enter |
| macOS pasteboard | Restoring clipboard before the target read | Lazy provider + restore after read; no restore if unconfirmed |
| Windows `SendInput` | Assuming Ctrl+V works everywhere | Terminal class list + VS Code check; detect elevated target |
| GitHub Actions release | Parallel jobs creating the same release; draft type | Stage artifacts, one publish job, `releaseType: release` |
| HuggingFace model download | No checksum, no resume, no disclosure | SHA-256 pinned per model, resumable, and disclosed in onboarding as a network use |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| MediaPipe Face + Gesture both every frame | Fan spin, UI jank, <10 fps | Interleave (face ~10 Hz, hands ~15 Hz), <= 320x240 input, CPU delegate; measure ms/frame | Immediately on older Intel laptops |
| LLM rewrite on CPU-only Windows | 6-12 s release-to-paste | 0.8B/1.2B model, auto-pick by tokens/s, snippet-only mode, 8 s timeout | Any machine without a recent Apple Silicon or discrete GPU |
| llama-server cold start after idle | First prompt of the day is very slow | Start at hotkey-down; keep resident; prefix cache | Every >5 min idle (default) |
| Hidden-window throttling | Signal frame count collapses | Heartbeat + interval loop + non-hidden window | When app is occluded or backgrounded |
| Whole-frame motion differencing | Motion score noisy from exposure | Median-subtract, 64x48 gray, weight low | In any lit-by-window room |
| Large evidence/timeline buffers | Memory growth in hands-free sessions | Ring buffers; keep summary stats per window | Long hands-free sessions (minutes) |
| History search on large tables | Slow list | SQLite FTS5, virtualise past ~500 rows [R: 15] | > few thousand rows |
| Electron bundle with leftover natives | Large installer, slow CI | Trim `extraResources`; remove meeting/audio-tap/yt-dlp/qdrant downloads | At first CI run |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Webcam frames leaving the renderer (IPC of frames, debug dumps) | Core value broken, privacy incident | Only small numeric objects cross IPC; frames never serialised; dev recorder dev-build-only (Pitfall 17) |
| Registry/model URLs controlled by upstream (`raw.githubusercontent.com`, 15-minute poll) | Supply-chain: upstream changes what we download | Bundled registry mode, SHA-256 per model, our own pinned list |
| Unpinned `download:*` binaries (whisper.cpp fork, llama.cpp, sherpa-onnx) and unpinned actions | Compromised binary shipped to users | Pin tags **and** hashes, prefer `ggml-org` upstream, pin actions by SHA, copy upstream `lockfile-lint` discipline |
| Keyboard hook helper (`WH_KEYBOARD_LL`) and `SendInput` helper | AV false positives; real-looking keylogger | Build in public CI, publish hashes, observe-only (no swallow), Defender FP submission |
| Permissive media permission handler | Any loaded content could request camera | Scope `media` to our origin; `sandbox:true`, `contextIsolation:true` |
| Pasting into secure-input fields / password managers | Leaking prompts to wrong place or clipboard history | Detect `IsSecureEventInputEnabled` [U]; copy-only fallback; transient/concealed clipboard markers |
| Clipboard history capture of dictations | Prompts recorded by third-party managers | `Transient` + `AutoGenerated` markers; Windows history-exclusion formats |
| Telemetry/analytics left on | Contradicts the privacy promise | Audit `telemetryEnabled`, `AnalyticsService`, remove uploader; claim "no telemetry" only after capture proof |
| Emotion inferences stored per user | Sensitive profile | History = text + mode only; evidence in memory only |
| `.env` with OAuth secrets shipped in `extraResources` | Secrets in installer | Delete the step and the entry (Pitfall 1) |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Modes fire often with no explanation | Feels random; "buggy" (Superwhisper precedent) | Toast names the mode (never an emotion), live signal meters in settings, history shows which mode and via LLM/snippet/passthrough |
| Camera ask on first screen | Distrust; permanent deny | Ask last; equal-weight "Voice only"; benefit-led copy; own camera-on indicator beyond the OS dot [R: 17] |
| Camera busy on Windows (Zoom/Teams) | Silent loss of signals | One quiet toast "Camera busy, voice only"; never block paste |
| Right-hand holds Right Option while gesturing | One-handed gestures only; both-hand "swarm" impractical | Design gestures for the left hand or hands-free toggle sessions; test with real posture [U] |
| Right Option/Alt missing or AltGr | No push-to-talk | Provide alternate hold keys; clear conflict messages |
| Pill steals focus | Paste lands nowhere | `focusable:false`, non-activating; test with Notepad/Terminal |
| Prompt collapsed in the TUI | User cannot review | Keep short; toast states length; chunked paste later |
| Undo promise on toast | Wrong undo, data loss | Omit in v1 |
| 2-10 s silence after release | Users re-press and double-paste | Processing state in pill; cancel on Esc; debounce re-trigger |
| Sensitivity slider with no feedback | Cannot tune | Live meters with threshold ticks; consequence caption per stop [R: 15] |
| Model download in onboarding with no size/ETA | Abandon | Sizes up front, resume, "continue while downloading" |

## "Looks Done But Isn't" Checklist

- [ ] **Local-only claim:** packaged app runs a full dictation with all non-loopback traffic blocked; verified by capture, not by reading code.
- [ ] **Updater:** a packaged build never contacts upstream and never offers an upstream release.
- [ ] **Camera:** frames actually arrive (not just `readyState`) on a quarantined-download build on a clean Mac and on a clean Windows install.
- [ ] **TCC after update:** install build N, grant everything, install build N+1; record which grants survive; document it.
- [ ] **MediaPipe offline:** run with Wi-Fi off; no gstatic request.
- [ ] **Signal loop when occluded:** modes still fire with the app fully covered and with another app fullscreen.
- [ ] **Fallback path:** LLM off, no model, model error, timeout, and validation reject each paste raw + snippet and show the right toast.
- [ ] **No emotion words:** lexicon test passes over eval outputs, History, toasts, README.
- [ ] **Paste matrix** (Section 8) executed on both OSes, including trailing newline and >800 chars in Claude Code.
- [ ] **Hotkeys:** both bindings work together; conflicts surfaced; Alt+Space behaviour on a real Windows PC; AltGr layout checked.
- [ ] **Windows:** one full manual pass on a physical Windows machine before first release.
- [ ] **Release:** public (not draft) release with both mac arches, per-arch manifests, NSIS exe, SHA-256s, README install instructions.
- [ ] **Licences:** `THIRD_PARTY_NOTICES` lists every bundled/downloaded model and binary with its licence; no AGPL/GPL material.
- [ ] **Idle footprint:** idle RSS/CPU measured with camera and models unloaded.
- [ ] **Fixtures:** no frames, no personal landmark dumps in git.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Shipped build contacts upstream (1) | MEDIUM | Yank release, patch constants, add network-capture CI check, republish, note in release notes |
| Strip broke a core path (2) | MEDIUM-HIGH | `git bisect` against the smoke test; revert the offending strip PR; redo as stub-then-delete |
| Camera black frames in release (5) | MEDIUM | Switch signing config per the matrix (entitlements on both plists / `hardenedRuntime:false`); rebuild; tell users to reinstall and re-grant |
| MediaPipe fails when packaged (6) | MEDIUM | Switch to `modelAssetBuffer` + privileged protocol; fall back to audio-only until fixed |
| Signal loop stalls hidden (7) | MEDIUM | Make window non-hidden, interval loop, power-save blocker; worst case Worker + OffscreenCanvas |
| Modes feel random (8) | LOW-MEDIUM | Lower default sensitivity, enable hysteresis/cooldown, persist baseline; re-tune from near-miss log |
| Autonomous misfire (9) | LOW | Update default snippets with carve-outs; ship as patch; no data migration |
| Paste submits/collapses (10) | LOW | Normalise output (no trailing newline, shorter); add terminal-specific handling |
| Wrong-window paste (12) | LOW | Enforce focus-compare, copy-only on mismatch |
| AGPL model referenced (4) | MEDIUM | Remove registry entries, document, replace default; legal review if distributed |
| Windows regression found by users (15) | HIGH | Hotfix; get Windows hardware; add the missing CI test; consider pulling the Windows installer until verified |
| Emotion-framing complaint (17) | MEDIUM | Rename, copy edit, add lexicon CI check; counsel review |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Phones home / upstream updater | P1 (first PRs); re-check P6 | Packaged app, network blocked, dictation still works; grep clean |
| 2 Big-bang strip | P1 | Smoke test green after each strip PR |
| 3 Cloud default / no model | P1, P4, P5 | First-run on a fresh profile with and without internet; four fallback tests |
| 4 AGPL / instruction-deaf models | P1, P4 | Registry grep; `THIRD_PARTY_NOTICES`; mode test on default model |
| 5 Camera + signing + TCC | P0, P3, P6 | Clean-Mac quarantined-download test; update-over-update test |
| 6 MediaPipe packaging | P0, P3 | Offline packaged run; no gstatic request |
| 7 Hidden-window throttling | P0, P3 | Heartbeat metric under occlusion matrix |
| 8 Noisy liberal detection | P2, P3, P7 | Fixture tables; fraction-with-mode metric in dogfood; near-miss log |
| 9 Autonomous misfire | P2, P4, P7 | Snippet lint (carve-out present); no auto-Enter test |
| 10 Terminal paste semantics | P0 (S6), P4, P6 | Paste matrix; trailing-newline test |
| 11 Lost paste / bad restore | P4, P6 | Failed-paste test leaves clipboard intact; elevation test |
| 12 Latency / focus drift | P0 (S5), P4 | p95 release-to-paste; focus-change test |
| 13 LLM failure modes + emotion leakage | P2, P4, P7 | 30-prompt eval; validators; lexicon CI test |
| 14 Hotkey collisions | P0 (S4), P4 | Two-slot behaviour test; conflict message; real Windows check |
| 15 No Windows machine | P1 (CI), P6 (gate) | Windows job green; manual pass on hardware |
| 16 Unsigned release engineering | P1, P6 | Public release with both arches; required checks on `main` |
| 17 Emotion framing / dev recorder | P2, P5, P6 | Lexicon grep; release build has no recorder; counsel note for EU |
| 18 Contract drift | P2 (PR #0) | One e2e fixture across lanes |
| 19 Gesture tooling / over-fit | P2, P5 | Negative-class false-positive rate; hold-gate |
| 20 Hesitation signal | P3, P7 | Pause detection test on recorded audio |
| 21 Onboarding dead-ends | P5 | Deny-then-recover walkthrough on both OSes |
| 22 Idle footprint | P3, P7 | Idle RSS/CPU budget check |
| 23 Design assumptions | P5 | Pill screenshots vs real apps; CVD simulation |
| 24 Test infra traps | P1/P2 | `npm test` runs TS tests; required checks set |

## 11. Open questions needing a hands-on spike before planning can be trusted (P0)

No report could verify these without running code. Order is by roadmap impact.

| # | Spike | Why it blocks planning | Done when |
|---|-------|------------------------|-----------|
| S1 | **MediaPipe in a packaged Electron 43**, macOS arm64 + x64 and Windows: load Face Landmarker + Gesture Recognizer via local wasm (privileged protocol vs `modelAssetBuffer`); needs SharedArrayBuffer/COOP-COEP? Time `detectForVideo`/`recognizeForVideo` together, CPU vs GPU, at 10-15 fps; log `Matrix.data` order and pitch/yaw signs | Whole signal layer, CPU budget, whether to split windows | A table of ms/frame per OS/arch, packaged-app screenshot with network blocked |
| S2 | **Camera + signing matrix**: `identity:null`, ad-hoc `hardenedRuntime:false`, ad-hoc + entitlements, on a clean Mac using a quarantined CI download; frames arrive? prompt shown? "damaged"? TCC grants after update; Windows `getUserMedia` error names for off/busy/absent; camera deep-link strings; Electron 43 fake-device flags on Windows | Release strategy, camera UX, CI test design | One chosen signing config with evidence; error-name map |
| S3 | **Where the signal loop lives and whether it survives hiding**: dictation-panel renderer vs separate 1x1 window; occlusion, App Nap, fullscreen other app, Windows battery saver; does the panel window hide when idle? | Architecture of P3 and IPC surface | Frame heartbeat >= target across the matrix |
| S4 | **Hotkeys on real machines**: Windows `globalShortcut("Alt+Space")` swallows the system menu? Option+Space NBSP loss; Right Option held then Space; AltGr layout; Right Option Input Monitoring prompt; conflicts with Superwhisper/Raycast/Alfred/PowerToys | Default bindings in PROJECT.md | Defaults confirmed or changed |
| S5 | **Local LLM reality**: 30-prompt eval (questions to the AI, numbers, paths, code identifiers) with Qwen3.5-0.8B/2B and LFM2.5-1.2B; measured tokens/s and release-to-paste on M1, an M3-class Mac and CPU-only Windows; does `modeInstruction` appended to the default prompt actually write intent without naming state; cold-start time; do validators reject legit expansions | Model default, latency promise, whether LLM is worth shipping in v1 vs snippet-only | Eval table; chosen default and fallback model; documented p95 |
| S6 | **Paste into real targets with a real mode snippet**: Claude Code on iTerm2/Terminal/Ghostty/Warp/VS Code/Windows Terminal/mintty/WSL; collapse threshold (is 800 real? 2 line breaks?); trailing newline; does the agent honour Swarm text inside a collapsed paste; prepend vs append snippet; Codex CLI, Cursor, ChatGPT, Slack newline behaviour | Output format contract, snippet placement | Matrix with pass/fail and a decided output format |
| S7 | **Signal quality on real faces**: record 20+ sessions across 3-4 people (glasses, lighting) while *talking*; false-positive rate of smile/frown/brow during speech; effective threshold values; does a nod register at 10 fps; calibration warm-up vs real recording lengths | Mode engine defaults, whether Keep going via smile is viable | Off-line replay report; initial defaults tied to data |
| S8 | **Strip feasibility**: does the app boot with sign-in absent and `localOnly` forced from a constant; runtime network capture of a stock build; are `telemetryEnabled`/`AnalyticsService` truly inert; does the global activation-mode split need more than the ~60 lines estimated | Strip scope and order | Boot log + capture file + list of leaks |
| S9 | **Mic stream**: existing `getUserMedia` constraints in `audioManager`; effect of AGC/noise-suppression off on STT accuracy; can an AudioWorklet tap the same stream; Bluetooth device switching | Loudness signal validity | Decision on one shared stream |
| S10 | **Gesture**: obtain the swarm-gesture photos; k-NN from 1 photo vs 30 webcam frames, false-positive rate with hands resting on the keyboard; which built-in label maps to what; handedness under mirror | Swarm gesture design, "teach a gesture" UX | Measured FP/FN per approach |
| S11 | **Windows human pass**: Windows Terminal, VS Code terminal, Git Bash, WSL, elevated app, German layout, Intel iGPU, Defender/SmartScreen on a CI-built unsigned installer, helper exe survives AV | Whether Windows can ship in v1 | Checklist signed off on physical hardware |
| S12 | **Updater and release dry run**: tag a pre-release in the public repo, install both arches, confirm no upstream traffic, manifests don't collide, release is public | Release phase scope | A downloadable pre-release that installs on both OSes |

## Sources

- Topic reports 01-20 in `.planning/research/topics/` (OpenWhispr source read at commit `34ff0ff`, v1.12.7; nothing executed).
- Verified this session:
  - anthropics/claude-code issues #40909 and #47658 (both `closed`, `not_planned`) and #114589 (open): https://github.com/anthropics/claude-code/issues/40909 , https://github.com/anthropics/claude-code/issues/47658
  - OpenWhispr issue #3602 (open; 800-char and two-line-break claim): https://github.com/OpenWhispr/openwhispr/issues/3602
  - electron-builder #9529 (ad-hoc + hardened runtime camera/mic failure; root cause and fix in thread) https://github.com/electron-userland/electron-builder/issues/9529 ; #5850 (unsigned arm64 "damaged", ad-hoc crash, `disable-library-validation`) https://github.com/electron-userland/electron-builder/issues/5850
  - AGPL-3.0 weights and commercial-licence note: https://huggingface.co/OpenWhispr/openwhispr-text-edit-2b-GGUF
  - EU AI Act Art. 5(1)(f) text: https://artificialintelligenceact.eu/article/5/
  - Squirrel.Mac requires signing for auto-update: https://electronjs.org/docs/latest/tutorial/code-signing (via search summary; electron-updater docs on ad-hoc not found)
  - GitHub Actions latest tags (checkout v7.0.1, setup-node v7.2.0, cache v6.1.0, upload-artifact v7.0.2, download-artifact v8.0.2) and Electron release lines 45/44/43 via `gh api`.
- Secondary / unverified items are tagged [U] inline.
