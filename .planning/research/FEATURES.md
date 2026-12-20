# Feature Research

**Domain:** Local voice-dictation-for-AI-prompting desktop app (Electron fork of OpenWhispr) with a webcam/mic signal layer, three prompt modes, gesture-to-snippet mapping, and a local LLM rewrite step
**Researched:** 2026-12-20
**Confidence:** MEDIUM. The competitor landscape, the fork's code seams, the hotkey/paste/camera mechanics and the prompting-repo patterns were verified from code or fetched pages. Everything about how well the signal heuristics, the local LLM and some Windows/terminal paste behaviours work in practice is unverified (flagged `[U]` inline). Nothing has run inside Electron 43 yet.

Synthesised from the 20 topic reports in `.planning/research/topics/`. No new web lookups were needed. The contradictions between reports were resolved by reading the reports against each other (see "Resolved contradictions").

## Headline findings

1. **No direct competitor found** for dictation plus camera/gesture/loudness signals shaping the prompt (topic 14). The nearest products are voice-only prompt modes (OpenLess, SpeakoFlow, Superwhisper "Modes") and Stream's Vision Agents (a conversational agent, not dictation into any field). Absence in search is not proof. Re-check GitHub before launch.
2. **The table stakes are the Wispr Flow muscle memory**: hold-to-talk plus tap-to-toggle, filler cleanup, dictionary, history with re-copy, visible recording indicator, rebindable hotkeys, reliable paste into terminals. Missing any of these makes switching feel like a downgrade, and our novelty does not pay for it.
3. **Trust is the second product.** Wispr's biggest complaint is cloud audio and window screenshots. A webcam raises the bar. Camera only while recording, our own camera-live indicator, a one-click kill switch, and "never names an emotion" are features, not copy.
4. **Keep going has no audio signal.** In the fusion design (topic 09) it fires only from smile, nod or thumbs-up, all camera-only. A voice-only user can reach Swarm and Research but never Keep going. The onboarding demo and the camera-optional path need a "Force mode" control to teach all three. This is a real product gap the roadmap must decide on (see Open decisions).
5. **The paste can neutralise the product.** Claude Code collapses long pastes to `[Pasted text #N]` and (third-party report) treats pasted text as untrusted for outward actions. Our "Swarm: act without asking" text may be ignored when the whole prompt arrives as a collapsed paste `[U]`. This needs a real test in the first integration phase, and it is why output length and format are features.

---

## Feature Landscape

Complexity: LOW (about a day or less, localised), MEDIUM (a few days, touches several modules or needs real-hardware tuning), HIGH (a week or more, or a risky edit to a monolith). Every feature has an ID so requirements can cite it.

### Table Stakes (Users Expect These)

Users coming from Wispr Flow, Superwhisper, Handy or OpenWhispr assume these. Missing them = product feels incomplete or buggy.

#### Capture, hotkeys, speech-to-text

| ID | Feature | Why Expected | Complexity | Notes |
|----|---------|--------------|------------|-------|
| HK1 | Hands-free toggle: Option+Space (Mac) / Alt+Space (Windows) | Every competitor has tap-to-toggle. Superwhisper's default is also Option+Space, which proves the toggle-plus-hold pairing | MEDIUM | OpenWhispr has one activation mode for the whole hotkey manager (`hotkeyManager.js:626`), so a push key and a tap key cannot coexist today. Fix: two slots (`dictation` push, `dictationToggle` tap), about 30-60 lines (topic 03). Remove `Alt+Space` from the validator's reserved list (`hotkeyValidator.ts:262`) first or the UI rejects it |
| HK2 | Push-to-talk: hold Right Option / Right Alt | Wispr's core gesture is hold-to-talk | MEDIUM | Native key-up listeners already exist (macOS `flagsChanged`, Windows `WH_KEYBOARD_LL`). Lone modifier must be right-side. Edge: holding Right Option then touching Space is physically Option+Space, so ignore the toggle while the push key is down |
| HK3 | Rebindable hotkeys with conflict feedback | Superwhisper threads are full of shortcut-conflict pain | LOW-MEDIUM | `globalShortcut.register` returns false silently on conflict, so surface it. Known clashes: Superwhisper, Alfred, Raycast (Mac); PowerToys Run, Flow Launcher (Windows). Offer Control+Option+Space / Ctrl+Alt+Space as the fallback. Alt+Space on Windows should register via `RegisterHotKey` and suppress the system menu `[U: needs a 5-minute test on a real Windows box]` |
| HK4 | Esc cancels a recording | Wispr/Superwhisper table stake | LOW | Must discard audio and signals and never paste |
| HK5 | Alternate push key when no right Alt/Option exists, and AltGr safety | Some laptops lack a right Alt; AltGr layouts send Ctrl+Alt | LOW-MEDIUM | Keep the listener's `IsAltGrCtrl` logic. Never swallow RMENU. Test a German layout `[U]` |
| ST1 | Local speech-to-text with an existing engine (whisper.cpp / Parakeet via sherpa-onnx, already in the fork) | The product premise. Handy and OpenWhispr already do this | MEDIUM | Do not build STT. The work is stripping cloud routing out of `audioManager.js` (8.7k lines, highest-risk edit) and keeping local routing. English only in v1 (state it; Wispr advertises 100+ languages). Engines drop fillers by default, which matters for the hesitation signal (see SG6) |
| ST2 | Model downloader with progress, resume, disk-space check, failure/retry | No model ships in the installer; first run is useless without one | MEDIUM | The fork already has a required-model step and a background download tray. Show real sizes up front. Bundle the MediaPipe models (3.8 + 8.4 MB) in the installer so camera setup never waits on a network |
| ST3 | Mic picker | Wispr/Superwhisper table stake | LOW | Persist `deviceId`. Key the loudness baseline by device (AirPods switch) |

#### Rewrite and output

| ID | Feature | Why Expected | Complexity | Notes |
|----|---------|--------------|------------|-------|
| RW1 | Filler/self-correction cleanup, punctuation, de-ramble | This is the "Flow" feel and the first thing users judge | LOW | Already in OpenWhispr's cleanup prompt. Keep it, plus the deterministic cleanup layer as the no-LLM floor |
| RW2 | Custom dictionary | Coders need file and library names right | LOW | Already in the fork (dictionary suffix on the cleanup prompt). Keep it |
| RW3 | Fast, reliable paste into any focused field including terminals | Sub-second paste into terminals is a Wispr expectation; paste bugs are Superwhisper's #5 complaint | MEDIUM | Keep the fork's paste core (lazy transient pasteboard item, restore-after-read, modifier-held guard). Add: never restore the clipboard unless paste is confirmed (OpenWhispr #3034); elevated-window detection on Windows with "Copied, press Ctrl+V" fallback (#2059); no auto-Enter ever |
| RW4 | Output hygiene: single paragraph by default, no trailing newline, no leading/trailing whitespace, at most one blank-line block when a snippet is appended, aim under about 700 chars | Terminals submit on Enter and collapse pastes at roughly 800 chars or more than 2 line breaks `[U against Claude Code source]` | LOW | Strip trailing newlines (bracketed paste is not guaranteed; Claude Code issues #40909, #47658). Chunked paste is a v2 option |
| RW5 | Clipboard-manager hygiene: Transient plus AutoGenerated pasteboard markers (Mac), exclude-from-history formats (Windows) | Dictated prompts should not pollute Maccy, Paste or Win+V | LOW | Maccy ignores Transient already. Raycast and Windows formats `[U]`, test them |
| RW6 | Graceful failure: any rewrite error pastes the raw transcript (plus snippet), never blocks paste | A dictation tool that eats your words is dead | LOW | Single seam `promptengine.finish(rawTranscript)` wrapped in try/catch (topic 20) |

#### Feedback surfaces

| ID | Feature | Why Expected | Complexity | Notes |
|----|---------|--------------|------------|-------|
| UI1 | Floating recording pill: non-focus-stealing, always-on-top, waveform, timer, cancel | Wispr/Superwhisper/Aqua all have one. Focus stealing would break the paste target | MEDIUM | Electron window: transparent, frameless, `focusable:false`, bottom-center. States: listening, processing, done, error. `prefers-reduced-motion` honoured. Native-overlay specifics are `[U]` (Mobbin has no desktop dictation overlays; screenshot Wispr/Superwhisper before pixel specs) |
| UI2 | History with re-copy and search | Table stake; the fork already stores history in SQLite | LOW-MEDIUM | Rows: prompt, time, target app, mode chip. Copy, re-paste, delete, "Clear all", retention setting (`dataRetentionEnabled` exists). Search via SQLite FTS5 once past a few hundred rows |
| UI3 | Settings window with a hotkey recorder | Rebindable hotkeys need a recorder | MEDIUM | Keycap field, Esc cancels, Backspace clears, commit on key-up, amber inline conflict message |
| UI4 | Clear, calm error states | Permission and device failures are the most common support burden | LOW-MEDIUM | Mic blocked, accessibility missing, camera busy, model missing. Each with one line and a deep link |

#### Permissions, onboarding, distribution

| ID | Feature | Why Expected | Complexity | Notes |
|----|---------|--------------|------------|-------|
| ON1 | Permission flow: mic, then Accessibility (Mac), then camera last and optional | Trust ordering; one permission per screen; macOS never re-prompts after a deny | MEDIUM | Keep OpenWhispr's permission rows and "Accessibility is optional, falls back to clipboard-only" design. Add `NSCameraUsageDescription` and `com.apple.security.device.camera`. Deny state is never a dead end: calm row, deep link, re-check on window focus, Relaunch button. Camera deep-link strings `[U]` |
| ON2 | First-run "aha": a sandbox text box where the real hotkey produces a real result | OpenWhispr's demo step is its best onboarding asset | LOW (keep) / MEDIUM (three-take demo) | See differentiator DF8 for the three-modes version |
| RL1 | Downloadable installers for Mac (dmg, arm64 and x64) and Windows (NSIS exe) from CI to GitHub Releases | "Live" is defined this way in PROJECT.md | MEDIUM | Unsigned for v1: README documents macOS "Open Anyway" and Windows "More info, Run anyway", publishes SHA-256s. Accessibility/Mic/Camera grants reset on every unsigned Mac update, so onboarding needs a re-grant check. Updater: repoint to our repo or reduce to a "new version available" notice (Mac auto-update needs a signed app) |
| RL2 | Fork-strip to core | Cloud, billing, meetings, mobile are not needed and the default cleanup mode talks to `api.openwhispr.com` | HIGH | Zero outbound traffic except user-initiated model downloads and release checks. Order: delete leaves and mobile, fix outbound leaks (updater, model registry, default cleanup mode to local), then meetings/notes/agent, then local-only routing. Stub (do not delete first) policy, auth and cloudApi. See topic 02. Strip once, then stop merging upstream wholesale |

#### Privacy and trust (table stakes for a webcam app)

| ID | Feature | Why Expected | Complexity | Notes |
|----|---------|--------------|------------|-------|
| PV1 | Camera open only while recording; closed with `track.stop()` on release | Anything else is a trust failure and breaks the "camera only while recording" requirement | MEDIUM | Open on key-down, stop on key-up (the only option consistent with the camera LED). Pre-warm models, not the camera. First 300-800 ms of speech has no video signal; never block recording on the camera |
| PV2 | No video, image or frame ever stored or sent | Hard requirement. Renderer sends only small numeric signal objects over IPC, never frames | LOW (design rule) | Enforce by code review and a test that greps IPC payload types. Custom gestures store landmark vectors only, never photos or frames. The "no telemetry" claim is printed only after the fork's analytics defaults are checked (PROJECT.md says not yet checked) |
| PV3 | Our own camera-live indicator plus a one-click camera kill switch | OS green dot is not enough; Wispr's screenshot controversy shows how fast trust goes | LOW-MEDIUM | 8 px green dot in the pill; toggle in pill and tray; optional global shortcut. Camera off is a first-class mode, never nagged |
| PV4 | Honest description of what is sensed | Emotion inference is scientifically contested (Barrett et al. 2019) and is regulated in EU workplaces (AI Act Art. 5(1)(f), not read first-hand) | LOW | Copy rule: "volume, movement, head tilt, pauses, hand signs". Banned words: emotion, mood, frustration, sentiment, "reads your face". Do not claim accuracy |

### Differentiators (Competitive Advantage)

Where we compete. These align with the Core Value: "hold a key, talk (and gesture), release; a sharper prompt than the one you spoke lands in the focused field, with nothing leaving the machine."

#### Signal layer

| ID | Feature | Value Proposition | Complexity | Notes |
|----|---------|-------------------|------------|-------|
| SG1 | Face signals via MediaPipe Face Landmarker (52 blendshapes plus 4x4 head transform) | The camera half of "how you deliver the prompt" | HIGH | `@mediapipe/tasks-vision` 1.5.0, CPU delegate, one long-lived instance, about 10 fps, self-hosted wasm (never the CDN). Bundling under Electron 43 (custom protocol vs `modelAssetBuffer`) is the likeliest packaged-build failure `[U: nothing run in Electron 43]`. Matrix data order and pose sign conventions need a 30-second empirical check |
| SG2 | Gesture signal via MediaPipe Gesture Recognizer (7 built-in plus `None`) | Gestures become skills | MEDIUM | `numHands: 2`, handle the 8th label `None`, lower confidence thresholds for liberal detection. Share one `<video>` and one loop with the face task; GPU-vs-CPU and dual-task cost need a spike |
| SG3 | Whole-frame motion amount | Cheap "animated" signal that feeds Swarm | LOW | 64x48 grayscale frame difference at about 10 Hz, per-session noise floor, subtract median diff to reject auto-exposure flicker. Weight low; prefer wrist/head landmark velocity (scale-invariant) |
| SG4 | Microphone loudness | Loud voice drives Swarm | MEDIUM | AudioWorklet (not AnalyserNode, which stalls in a hidden window) with about 50 ms RMS. Relative z-score against a persisted per-device baseline, not absolute dB. Mic constraints: AGC off for the meter `[U: effect on STT quality unmeasured, test on 2-3 mics]` |
| SG5 | Head pose: nod and tilt | Keep going (nod) and Research first (tilt) cues | MEDIUM | Roll/pitch from the transformation matrix. Nod = 2 or more pitch reversals in 1.5 s with at least 8 degrees swing; tilt = roll beyond 12 degrees held 600 ms. All thresholds are our own heuristics `[U]` |
| SG6 | Hesitation: long pauses (VAD) and filler words | Research-first trigger that works with the camera off | MEDIUM | Pause runs of 1.2 s or more inside the utterance. Transcript fillers count only as a bonus because engines drop them |
| SG7 | Per-user baseline calibration | Raw blendshapes and loudness bias by face, glasses, light, mic gain | MEDIUM | Automatic rolling baseline in v1 (median/MAD for loudness, neutral baseline for face). Optional explicit 3-second neutral capture later (P2). Only count a face signal when landmarker confidence is 0.5 or more |
| SG8 | Liberal detection plus a sensitivity control | Required: modes should fire often, tunable by the user | MEDIUM | One knob scales every threshold (`k = 1.5 - s`). UI: snapped Calm / Balanced / Eager with a one-line consequence caption, plus live signal meters with threshold ticks while Settings is open (camera only then) |
| SG9 | Talking guard | Prior art ignores that users talk the whole time; mouth blendshapes fire constantly | MEDIUM | While speech is active, down-weight `jawOpen`, `mouthSmile*`, `mouthFunnel`; use brows, head pose and hands as primary. Our own design, not prior art `[U]` |
| SG10 | Gesture stability stack | The strongest prior-art lesson: double-fire and flicker are the top complaints | MEDIUM | Rising-edge only, hysteresis (enter/exit thresholds about 20-40% apart), 3-frame agreement for cheap modes, 500-800 ms cooldown, majority vote when flickery, hold time scaled to stakes. Mode is decided once per recording at release, taking the strongest signal across the window (not the last frame) |
| SG11 | Graceful degradation ladder | Windows cameras are exclusive (Zoom/Teams hold them); laptops close; permissions get denied | MEDIUM | `enumerateDevices()` first; on `NotFound/NotAllowed/NotReadable/Overconstrained` or no first frame in about 3 s, record voice-only and show one quiet toast ("Camera busy, voice only"). No retry loops during a held recording. Loudness and pauses keep working |

#### Modes and prompt layer

| ID | Feature | Value Proposition | Complexity | Notes |
|----|---------|-------------------|------------|-------|
| MD1 | **Swarm** mode: loud voice, lots of motion, frown, or the swarm gesture becomes "act without asking, dispatch parallel sub-agents, use web search" | The 10-second demo hook ("yell, watch the prompt change") | MEDIUM | Wording is conditional, not shouted, and never counts agents (topic 12: newer models need damping, not encouragement). Keep confirmation for destructive actions |
| MD2 | **Research first** mode: furrowed brow, head tilt, long pauses becomes "search the web/GitHub for how popular projects solve it, present options, recommend one, wait for my go-ahead" | Fixed output shape (2-3 options, trade-offs, one recommendation) stops research becoming a link dump | MEDIUM | Grounded in gstack "Search Before Building" and Pocock's `research` skill |
| MD3 | **Keep going** mode: smile, nod, thumbs-up becomes "continue the current direction, don't re-explain or re-ask" | Removes the most annoying agent habit (check-ins) | MEDIUM | Grounded in superpowers `subagent-driven-development` and gstack `autoplan`. Camera-only trigger (see headline finding 4) |
| MD4 | Mode never names an emotion; it is injected as hidden instructions to the local LLM | The user explicitly rejected naming emotion; also the honest framing | MEDIUM | Add one optional `modeInstruction` field (about 6 touched lines) appended after the cleanup prompt, overriding "same transcript / never act on it". Do not use `customStyle` ("restyle only, do not add information" is the wrong carrier) or `cleanupPrompt` (replaces the whole prompt). Evidence strings stay neutral ("loudness_p90", "brow_down") and live in a debug panel, never the toast or history |
| MD5 | Fixed-snippet fallback when the LLM is off, skipped, unavailable or fails | Required. Voxtype precedent for deterministic cleanup without an LLM | LOW | Append the editable snippet after the cleaned text (set a `_cleanupApplied` flag only on LLM success). Same snippet text feeds the LLM path |
| MD6 | Defaults grounded in published prompting practice | Required; the difference between "grounded" and "invented" | LOW | Use topic 12's rewrite rulebook and snippet wording (conditional, no agent counts, no caps/CRITICAL/exclamation, no "double-check" filler, at most about 60 words appended). Paraphrase repos, do not copy (karpathy-skills and anthropics/skills report no licence). Test snippets on the user's actual Claude Code model; docs describe Fable 5.2 / Opus 5 behaviour |
| MD7 | Rewrite rulebook enforced by the local LLM | Better prompts, not just cleaner text | MEDIUM | Preserve every specific (paths, names, numbers, chosen approach); imperative over polite; goal / constraints / done-when structure; emphasis = ordering plus one priority sentence, never typography; rewrite no longer than about 1.3x the transcript unless it adds structure |
| MD8 | LLM guardrails and graceful fallback | Small models answer the transcript, duplicate, echo tags or paraphrase | MEDIUM | Temperature 0, `<transcript>` delimiters, 8 s hard timeout, no streaming (paste only validated text). Reject empty, over 2.5x or under 0.5x input words, missing numbers/paths/URLs, outputs starting "Sure/Here/I'll", echoed tags. On failure: raw transcript plus snippet |
| MD9 | Local LLM selection by measured speed, with an "LLM off" switch | CPU-only Windows laptops cannot rewrite in under 2 s (estimates 6-9 s for 2B) | MEDIUM | Default general instruct model Qwen3.5-2B Q4_K_M (about 1.3 GB). Do not use OpenWhispr's `text-edit` / `cleanup` fine-tunes for the intent pass (they cannot follow other instructions, and the text-edit weights are AGPL-3.0). Weak-machine fallback 0.8B or LFM2.5-1.2B with the snippet always appended in code. Latency table is derived, not measured `[U]`; write a 30-prompt eval set and run on M1, M3 and a CPU-only Windows laptop |
| MD10 | Mode priority and tie-breaking | Several signals fire at once | LOW | A gesture beats everything. Otherwise higher score wins when the gap exceeds 0.15; else priority. Priority order is an open decision (below) |

#### Gestures

| ID | Feature | Value Proposition | Complexity | Notes |
|----|---------|-------------------|------------|-------|
| GS1 | Gesture-to-snippet mapping, first gesture "swarm" | Gestures become skills: the "gestures to skills" idea from the origin brainstorm | MEDIUM | Gesture name maps to a mode or a snippet id (`EngineConfig.gestureMap`). Built-in `Thumb_Up` maps to Keep going. The "swarm" shape is undefined until the user supplies photos; if it is a static pose, GS2 covers it; if it is circular motion, GS4 covers it |
| GS2 | Trainable custom gestures in-app, no Python | Required ("trainable and loadable"); beats Model Maker, which is deprecated (June 2026), Python 3.10 only and needs about 100 images per class | MEDIUM | Landmark k-NN: kinivi normalisation (subtract wrist, flatten, divide by max abs), cosine distance, reject threshold, hold-time gate of 300-500 ms, plus a "none" reject. About 100 lines, no new dependency. Capture 20-30 frames over 1.5 s with jitter. Stores landmark vectors only. Upgrade to a tiny tfjs MLP only if accuracy disappoints with many gestures |
| GS3 | Create a gesture from supplied photos | The user will supply photos of gestures | LOW-MEDIUM | Run the recognizer in IMAGE mode on each photo and save the landmarks as a template. Discard the photo. One photo gives one template, so accuracy may be weaker than 20-30 webcam samples `[U]` |
| GS4 | Dynamic gestures: wave and circle | Covers "swarm" if it is a motion | LOW-MEDIUM | About 30 lines each over a 16-30 frame wrist or index-tip history. Wave = 3 or more x-velocity sign changes over a minimum amplitude. Circle = cumulative angle over about 270 degrees. Not via the Gesture Recognizer |
| GS5 | Load a custom `.task` bundle | "Loadable" in the requirement | LOW | MediaPipe loads a custom `.task` through the same `modelAssetPath`. Offer as an advanced import; do not build or ship a training toolchain |
| GS6 | Gesture library UI and "Teach a gesture" flow | Makes GS2-GS3 usable | MEDIUM | Cards (photo or icon, name, mapped snippet, enable toggle), dashed "+ Teach a gesture", capture modal with mirrored preview and hand-landmark overlay, hold-steady ring that fills over 1.5 s, test step that lights green on recognition. Caption: "Frames are used on this device and discarded; only the gesture is kept" |

#### Feedback, history, settings, onboarding

| ID | Feature | Value Proposition | Complexity | Notes |
|----|---------|-------------------|------------|-------|
| DF1 | Post-paste toast naming the mode that fired; no confirmation step | Required. Liberal triggers will misfire; the toast is the safety net, and Superwhisper's "Super mode unreliable" shows silent misfires read as bugs | MEDIUM | Shown in the same bottom-center slot as the pill (no layout jump). Mode icon plus "Swarm added" plus a way to see what changed. About 3.5-5 s, hover pauses, Esc dismisses, a new toast replaces the old. Names the mode, never an emotion. `aria-live="polite"`. Show whether the LLM or the snippet path ran |
| DF2 | Mode chip and "building" progress in the pill | Tracky-mouse issue #124 asks for near-miss feedback; also teaches the product | LOW-MEDIUM | Chip appears when a mode arms, cross-fades when it changes. Colour-blind-safe mode colours with distinct icons (amber-orange zap, sky search, rose chevrons) so colour is never the only cue |
| DF3 | History entries tagged with the mode that fired | Required. Lets users audit liberal detection and tune it | LOW-MEDIUM | Additive `mode` column via the same try/catch `ALTER TABLE` pattern as the fork's existing migrations. Chips filter: All / Swarm / Research / Keep going / No mode. Expand a row to see Spoken versus Sent (the fork already stores `raw_text`) |
| DF4 | Per-mode editable snippets in settings | Required. Defaults written for Claude Code, user can retarget them to other tools | LOW-MEDIUM | Master/detail: list on the left (3 modes plus gestures), monospace textarea, enable switch, char counter, "Edited" badge, Reset to default, autosave on blur, "Preview" runs a sample sentence. Copy: "hidden instructions for the local model; if the model is off, appended as-is" |
| DF5 | Live signal meters beside the sensitivity slider | Makes liberal detection understandable; copies Project Gameface's live score bar | MEDIUM | Three 6 px meters (loudness, motion, face) with threshold ticks. Camera only while Settings is open. Native-desktop references are `[U]` |
| DF6 | Three-take onboarding demo: "same words, different prompt" | Our aha. The success event is the toast naming the mode | MEDIUM | Sentence: "Add a rate limiter to the login endpoint." Take 1 calm plus thumbs-up (Keep going), take 2 slow plus tilt plus pause (Research first), take 3 loud or swarm sign (Swarm). Results side by side. Camera-off path: calm, pause, loud, plus "Force mode" buttons so the demo still teaches all three |
| DF7 | Camera-optional onboarding with equal-weight choices | Voice-only must not feel like the lesser path | LOW | "Turn on camera" and "Voice only for now" equal weight; skip is one click, recorded, no nagging |
| DF8 | Designed to a senior-designer standard from research | Required; Mobbin MCP first | MEDIUM | Extend the fork's Tailwind v4 `@theme` tokens: keep its violet accent `#6c50e9`, add the three mode colours and a small type/space/motion scale, fix `text-tertiary` (3.05:1, fails AA), ship Inter Variable and system fonts, drop the licensed brand face. Run a colour-blind simulation before sign-off `[U: not simulated]`. Mobbin has no native-desktop dictation overlays, so screenshot Wispr/Superwhisper directly before final pixel specs |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Naming or displaying the user's emotion anywhere (toast, history, LLM prompt, onboarding copy) | Feels like the obvious payoff of face sensing | Explicitly rejected by the user. Science does not support inferring emotion from facial movement; EU AI Act restricts it at work; labels like "you're frustrated" are uncontestable and creepy | Name the mode (the thing the app did). Describe behaviour ("volume, movement, pauses") not feelings |
| Voice-emotion ML models | "Better than loudness" | 70-95 MB, unknown quality, adds a model and a trust problem | Loudness z-score plus pauses |
| Storing or uploading video, frames, screenshots or photos | Debugging, "improving detection", gesture galleries | Destroys the trust story; Wispr's window screenshots are its biggest trust hit | Numbers only cross IPC. Gestures store landmark vectors. Dev-only fixture dumps contain landmarks, never pixels, and are off in release builds |
| Screenshotting or reading the active window for context | Wispr/Aqua do it for tone | Same trust hit, plus the fork's cleanup route correctly receives text only | Send only app category if per-app tone is added later |
| Confirmation step before paste | Looks safer given liberal triggers | Slows the core loop; contradicts the requirement | Toast after paste plus history plus a way to copy the original |
| Auto-pressing Enter after paste | "Send it for me" (OpenWhispr #1174) | Terminals and REPLs run commands on Enter | Never. The prompt is the product; sending is the user's act |
| Synthesised "Undo" via the target app's undo keystroke | Netflix/Todoist-style toast Undo | Unreliable across targets, and in a terminal `Ctrl+Z` suspends the foreground process `[U: my inference, not tested]` | Toast action "Copy original" (the raw transcript to the clipboard) and re-paste from History. Revisit real Undo only after a paste-helper feasibility test |
| Custom speech-to-text | "Own the stack" | Open-source engines exist and are good | Reuse whisper.cpp / Parakeet from the fork |
| Cloud transcription, cloud LLMs, accounts, sync, billing, word caps, paywalled hands-free | Competitors monetise this way | Contradicts "nothing leaves the machine"; most complaints about Wispr are price and caps | Free, MIT, no caps, no accounts |
| Telemetry/analytics by default | Usage data | Trust and the "no telemetry" claim | None. Verify the fork's defaults before saying so; the fork's `AnalyticsService` uploads usage to its cloud when signed in |
| A standalone chat UI or voice agent | "Talk to Claude" | We write into other apps' focused fields; OpenWhispr's agent is also entangled with the dictation pill | Output goes to the focused field only |
| Plugging into Wispr Flow | Reach existing users | Closed; its API is only paid cloud transcription | Be a switch target with the same muscle memory |
| Linux | Upstream supports it | Large heuristic pile; doubles CI | Mac and Windows only |
| Silent misfires | Cheaper than building feedback | Reads as "buggy" (Superwhisper precedent) | Toast, mode chip, history tag, sensitivity slider, near-miss log in dev |
| Heavy idle RAM (Electron plus MediaPipe plus llama.cpp) | Pre-warm everything | Wispr users already complain about about 800 MB idle | Camera and landmarkers only while recording; llama-server unloads after idle (default 5 min in the fork) |
| Shouting emphasis in generated prompts (caps, "CRITICAL", "MUST", exclamation marks) | "Loud voice means loud prompt" | Current models over-trigger on aggressive wording (topic 12) | Emphasis = ordering plus one priority sentence plus a concrete success criterion |
| Verification filler ("double-check", "be thorough", "if in doubt use X") and agent counts ("use 10 agents") | Sounds diligent | Over-triggers on current models, inflates cost, `be thorough` is just ordinary text | Describe independence; conditional parallelism |
| Building on MediaPipe Model Maker or the `fingerpose` package | Standard routes to custom gestures | Model Maker is deprecated and Python-only; `fingerpose` is unmaintained since 2023 | Landmark k-NN in the renderer |
| Typing simulation as a paste fallback for multi-line text | Avoids the clipboard | A typed newline is Enter and submits | Paste only; typing is a last resort for single-line text and never for text with newlines |
| Wholesale tracking of upstream OpenWhispr | Free fixes | The strip creates a permanent diff that conflicts with everything | Hard fork with attribution; cherry-pick hotkey, paste and STT fixes only |
| Per-app profiles ("Power Mode"), Command Mode / edit-selection by voice, multilingual | Wispr/Superwhisper/VoiceInk have them | Each is a large separate product surface; modes are the differentiator | Deferred to v1.x (see below). State the gap in the README rather than half-building it |

---

## Feature Dependencies

```
Fork-strip (RL2) ──requires first──> everything that lands in the app
    (new code lives in src/promptengine/ with contracts.ts, so pure modules can start day 1)

contracts.ts (FrameFeatures, ModeDecision, EngineConfig, RewriteInput/Output, PromptResult, RecordingEvent)
    ├──> signal extractors (SG3, SG4, SG5, SG6)  [pure, fixture-tested]
    ├──> mode engine (SG8, SG10, MD10)           [pure, fixture-tested]
    ├──> prompt layer (MD4, MD5, MD7, MD8)       [pure, fake-LLM-tested]
    ├──> UI components (UI1, DF1, DF2, DF3...)   [props = PromptResult]
    └──> hotkey reducer (HK1, HK2)               [pure state machine]

Camera capture (PV1, SG1, SG2, SG11) ──requires──> Electron 43 spike (hidden window, wasm bundling, entitlement, signing)
Camera capture ──requires──> ON1 camera permission + NSCameraUsageDescription + entitlement
Mode engine ──requires──> signals (loudness, pauses at minimum; face/gesture optional)
Keep going mode ──requires──> camera signals (no audio trigger)
Sensitivity (SG8) ──requires──> mode engine thresholds expressed through one knob
Calibration (SG7) ──enhances──> SG4 loudness, SG1 face
Talking guard (SG9) ──requires──> VAD (SG6) and face signals (SG1)
Gesture-to-snippet (GS1) ──requires──> gesture signal (SG2) + stability stack (SG10)
Custom gestures (GS2, GS3, GS4) ──requires──> SG2 landmarks, GS6 UI to teach them
Swarm gesture ──requires──> user-supplied photos (blocker: shape undefined)
Mode injection (MD4) ──requires──> general instruct model (MD9), NOT the tuned cleanup fine-tunes
Mode injection ──requires──> RL2 default cleanup mode switched from cloud to local, plus a model downloaded on first run (ST2)
Snippet fallback (MD5) ──requires──> editable snippets (DF4) as the shared text source
Toast (DF1) ──requires──> PromptResult (mode, via) from the facade
History tag (DF3) ──requires──> additive `mode` column
Onboarding demo (DF6) ──requires──> toast, three modes, "Force mode", the paste sandbox (ON2)
Live meters (DF5) ──requires──> camera permission, SG1-SG4 running outside a recording

Per-hotkey activation mode (HK1+HK2) ──conflicts──> OpenWhispr's single global activation mode (must be refactored)
Alt+Space default (HK1) ──conflicts──> validator reserved list, Superwhisper/Alfred/Raycast/PowerToys defaults
Camera-live indicator (PV3) ──enhances──> PV1 trust
Recording pill (UI1) ──conflicts──> any focus-taking window (paste target must stay focused)
Auto-Enter ──conflicts──> terminal safety (anti-feature)
Collapsed-paste behaviour (RW4) ──may undermine──> MD1 Swarm text (needs a real Claude Code test)
```

### Dependency Notes

- **Only RL2 blocks landing code.** The pure parts (extractors, engine, prompt layer, UI props, hotkey reducer, CI skeleton) need only `contracts.ts`. After RL2, the hard sequence is camera capture (needs the Electron 43 spike), then integration, then end-to-end smoke.
- **The mode injection point is renderer code.** Cleanup prompts are built in the renderer (`getCleanupSystemPrompt`) and executed in main, so the signal layer needs no new IPC for modes (topic 01). Three small upstream seams carry everything: one `applyMode(...)` call in `prompts.ts`, start/stop in the recording handler, and one history column.
- **MD4 requires MD9's model choice.** OpenWhispr's recommended local cleanup models are tuned to ignore other instructions. Shipping them as the default silently turns every mode into the snippet fallback.
- **Cleanup config is built in at least 3 places in `audioManager.js`**; each needs the `modeInstruction` field or a shared helper (topic 04, not checked beyond grep).
- **Keep going is camera-only.** If the roadmap wants voice-only users to reach it, a spoken cue is the only audio route (not in the Active list, so it is an open decision, not a built feature).
- **GS1 is blocked on user input.** The swarm gesture's shape (static pose or motion) is unknown until the photos arrive. Plan GS2 and GS4 so either answer works.

---

## MVP Definition

Instruction from the user: every item in PROJECT.md's Active list stays in v1. "MVP" below is therefore a **build order within v1**, not a cut line. Nothing in Active is deferred.

### Launch With (v1) — all Active requirements, in build order

**Wave 0 (unblocks everything)**
- [ ] RL2 fork import, `src/promptengine/` plus `contracts.ts`, test-glob fix, then the strip in small PRs (outbound leaks first)
- [ ] RL1 CI skeleton (unsigned installers on tag)

**Wave 1 (a Wispr-grade dictation core, no camera)**
- [ ] HK1-HK5 hotkeys (two slots, rebinding, conflicts, Esc)
- [ ] ST1-ST3 local STT, model downloader, mic picker
- [ ] RW1-RW6 cleanup, dictionary, paste reliability, output hygiene, graceful failure
- [ ] UI1, UI2, UI3, UI4 pill, history, settings shell, error states
- [ ] ON1 permissions (mic, Accessibility), ON2 paste sandbox

**Wave 2 (the product)**
- [ ] SG4, SG6 loudness and pauses (voice-only signals), SG8 sensitivity, SG7 baseline, SG10 stability
- [ ] MD1-MD10 modes, hidden-instruction injection, snippet fallback, guardrails, model choice
- [ ] DF1 toast, DF2 chip, DF3 history tag, DF4 snippet editor
- [ ] PV1-PV4 camera lifecycle, no-storage guarantees, indicator and kill switch, honest copy

**Wave 3 (camera signals)**
- [ ] SG1-SG3, SG5, SG9, SG11 face, gesture, motion, head pose, talking guard, degradation ladder (after the Electron 43 spike)
- [ ] GS1-GS6 gesture mapping, trainable custom gestures, photo import, dynamic gestures, `.task` import, library UI

**Wave 4 (polish and ship)**
- [ ] DF5 live meters, DF6 three-take demo, DF7 camera-optional onboarding, DF8 design pass
- [ ] Real-hardware test matrix (paste targets, Windows terminals, AltGr layouts, Intel iGPU, camera-busy)

### Add After Validation (v1.x)

Not in Active; add on evidence of demand.

- [ ] Real toast Undo — only after a paste-helper feasibility test; until then "Copy original"
- [ ] Explicit 3-second neutral-face calibration step — if the rolling baseline misfires for new users
- [ ] Spoken mode cue ("keep going" in the transcript) so voice-only users can reach Keep going — if camera-off usage is high
- [ ] Per-app tone (at least terminal versus chat) — Wispr users expect it
- [ ] Extra modes from the repos survey: Grill me, Plan first, TDD, Review, Handoff/simplify, "challenge your answer" — if users ask, each is just a snippet plus a trigger
- [ ] Chunked paste for prompts that exceed the collapse threshold
- [ ] Per-app or per-target snippet sets (Codex, Cursor) beyond the Claude Code defaults
- [ ] Windows IME-composition guard
- [ ] Apple Developer ID (also fixes TCC grant persistence and Mac auto-update), then Azure Artifact Signing for Windows

### Future Consideration (v2+)

- [ ] Command Mode / edit-selection by voice — separate product surface
- [ ] Multilingual — English first
- [ ] Near-caret pill positioning
- [ ] A tfjs MLP gesture classifier, only if k-NN accuracy disappoints with many gestures
- [ ] Linux — doubles CI and heuristics
- [ ] Windows ARM64 — no helper binaries seen upstream

---

## Feature Prioritization Matrix

Priority within v1: P1 = on the critical path or a trust/legality requirement, P2 = required by Active but can trail, P3 = polish/optional extra. All P1 and P2 items are in v1.

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| RL2 Fork-strip to core | HIGH | HIGH | P1 |
| HK1/HK2 Toggle plus push-to-talk | HIGH | MEDIUM | P1 |
| ST1/ST2 Local STT plus model downloader | HIGH | MEDIUM | P1 |
| RW3/RW4/RW6 Paste reliability, output hygiene, safe failure | HIGH | MEDIUM | P1 |
| MD4/MD5 Hidden-instruction injection plus snippet fallback | HIGH | MEDIUM | P1 |
| MD1-MD3, MD10 Three modes and priority | HIGH | MEDIUM | P1 |
| MD6/MD7 Grounded defaults, rewrite rulebook | HIGH | LOW-MEDIUM | P1 |
| MD8/MD9 LLM guardrails, model choice, LLM off | HIGH | MEDIUM | P1 |
| SG4/SG6 Loudness and pauses | HIGH | MEDIUM | P1 |
| SG8 Sensitivity plus liberal detection | HIGH | MEDIUM | P1 |
| SG10 Stability stack | HIGH | MEDIUM | P1 |
| PV1-PV3 Camera lifecycle, no-storage, indicator and kill switch | HIGH | MEDIUM | P1 |
| DF1 Toast | HIGH | MEDIUM | P1 |
| DF3 History mode tag | MEDIUM | LOW-MEDIUM | P1 |
| DF4 Editable snippets | HIGH | LOW-MEDIUM | P1 |
| ON1 Permission flow incl. camera | HIGH | MEDIUM | P1 |
| RL1 Installers from CI | HIGH | MEDIUM | P1 |
| SG1/SG2 Face and gesture signals | HIGH | HIGH | P1 |
| GS1/GS2 Gesture-to-snippet, trainable custom gestures | HIGH | MEDIUM | P1 |
| SG11 Camera degradation ladder | HIGH | MEDIUM | P1 |
| HK3-HK5 Rebinding, conflicts, Esc, alternate push key | MEDIUM | LOW-MEDIUM | P1 |
| UI1/UI2/UI3/UI4 Pill, history, settings shell, error states | HIGH | MEDIUM | P1 |
| SG3 Motion | MEDIUM | LOW | P2 |
| SG5 Head pose (nod, tilt) | MEDIUM | MEDIUM | P2 |
| SG7 Baseline calibration | MEDIUM | MEDIUM | P2 |
| SG9 Talking guard | MEDIUM | MEDIUM | P2 |
| GS3 Gesture from photos | MEDIUM | LOW-MEDIUM | P2 |
| GS4 Dynamic gestures | MEDIUM | LOW-MEDIUM | P2 (P1 if swarm is a motion) |
| GS5 `.task` import | LOW | LOW | P2 |
| GS6 Gesture library and teach UI | HIGH | MEDIUM | P2 |
| DF2 Mode chip and progress | MEDIUM | LOW-MEDIUM | P2 |
| DF5 Live signal meters | MEDIUM | MEDIUM | P2 |
| DF6/DF7 Three-take demo, camera-optional onboarding | HIGH | MEDIUM | P2 |
| DF8 Design pass | MEDIUM | MEDIUM | P2 |
| RW5 Clipboard-manager hygiene | LOW | LOW | P2 |
| ST3 Mic picker | LOW | LOW | P3 |

---

## Competitor Feature Analysis

| Feature | Wispr Flow | Superwhisper | Handy / OpenWhispr / SpeakoFlow | Our Approach |
|---------|------------|--------------|----------------------------------|--------------|
| Hold plus toggle hotkeys | Fn / Fn+Space (Mac), Ctrl+Win / Caps Lock (Win) | Separate Toggle (Option+Space) and Push-to-Talk bindings | Configurable (Handy); OpenWhispr one global mode | Option/Alt+Space toggle plus Right Option/Alt hold, both rebindable |
| Local processing | Cloud only; sends active-window context | Local or cloud, BYO key | Local default (Handy, OpenWhispr, SpeakoFlow) | 100% local, MIT, no accounts |
| Prompt-aware rewrite | Per-app tone, Command Mode (paid) | Custom Modes with prompts and context | OpenLess "AI-prompt mode"; SpeakoFlow terminal-tuned cleanup | Three named modes injected as hidden instructions into the local rewrite, grounded in published prompting practice |
| Camera, gesture, loudness signals | None found | None found | None found | Core differentiator |
| Custom snippets / dictionary | Yes | Via modes | Dictionary, replacements | Editable per-mode and per-gesture snippets plus the fork's dictionary |
| History | Yes | Yes | Yes (Handy, OpenWhispr) | Local SQLite, tagged by mode, Spoken-versus-Sent view |
| Per-app awareness | Yes | Context | Partial | Deferred (v1.x) |
| Command / edit-selection | Yes (Pro) | Partial | SpeakoFlow "ask about selection" | Deferred (v2) |
| Pricing | Free 2,000 words/week; $15/mo or $144/yr | Free basic; $8.49/mo, $249.99 lifetime | Free | Free, no caps |
| Privacy complaints | Window screenshots, cloud audio | Fewer | Fewer | Camera only while recording, our own indicator, kill switch, nothing stored |
| Reliability complaints | Trustpilot 2.7/5 (competitor-authored source), freezes, about 800 MB idle | Shortcut conflicts, paste fails | Windows quality varies | Unload models when idle; Windows PR gate with a fake-camera smoke test |
| Claude Code integration | Terminal paste works; no mode text | None | SpeakoFlow tuned for terminals | Defaults written for Claude Code; works over SSH and API-key setups where Claude Code `/voice` does not (it needs a claude.ai login) |

Vendor and competitor-written comparison blogs (Voibe, LumeVoice, Infina, SpeakoFlow, Ottex) are biased; Reddit was only visible as search excerpts.

---

## Requirement Coverage (every PROJECT.md Active item)

| # | Active requirement | Covered by |
|---|--------------------|------------|
| A1 | Fork OpenWhispr and strip to core (dictation, local STT, local LLM rewrite, paste, history); remove cloud sync, billing, enterprise, meetings, mobile | RL2, ST1, RW1-RW6, UI2 |
| A2 | Hotkeys: Option/Alt+Space toggle, Right Option/Alt push-to-talk, both rebindable | HK1-HK5, UI3 |
| A3 | Local speech-to-text with an existing engine | ST1, ST2 |
| A4 | Webcam on only while recording; no video or image ever stored or uploaded | PV1, PV2, PV3, SG11 |
| A5 | Local signal detection in the renderer: Face Landmarker, Gesture Recognizer, whole-frame motion, mic loudness | SG1, SG2, SG3, SG4 (plus SG5, SG6 as derived signals) |
| A6 | Liberal detection with a sensitivity control | SG8, SG10, DF5 |
| A7 | Three modes: Swarm, Research first, Keep going | MD1, MD2, MD3, MD10 |
| A8 | Output never names an emotion; hidden instructions to the local LLM; fixed snippet appended if LLM off | MD4, MD5, MD8, PV4 |
| A9 | Mode content grounded in popular prompting/skills repos | MD6, MD7 |
| A10 | Hand gestures map to skills/snippets; first gesture "swarm"; custom gestures trainable and loadable | GS1-GS6 |
| A11 | Each mode and gesture maps to an editable snippet in settings | DF4, GS1 |
| A12 | Toast after paste showing which mode fired; no confirmation | DF1, DF2 |
| A13 | History of past prompts (text plus mode), local SQLite | UI2, DF3 |
| A14 | Works on macOS and Windows | HK1-HK5, RW3, SG11, RL1 (Windows specifics in topic 18) |
| A15 | UI designed from heavy research (Mobbin MCP first) | DF8, UI1, DF5, GS6 |
| A16 | Shipped: downloadable installers for Mac and Windows from CI | RL1 |

Also in scope from the orchestrating brief: onboarding with optional camera (ON1, ON2, DF6, DF7).

---

## Resolved contradictions between topic reports

| Question | Reports | Resolution |
|----------|---------|------------|
| How do users train custom gestures? | Topic 15 (UI) says Model Maker training or `.task` import; topic 07 says Model Maker is deprecated, Python 3.10 only, cannot ship in Electron | In-app landmark k-NN (GS2) is the training path; `.task` import (GS5) is the "loadable" path. Topic 15's capture flow is kept; only the back end changes |
| Toast contents and duration | Topic 15: 5 s, with Undo and a progress hairline. Topic 16: 2.5-3.5 s, no buttons. PROJECT.md: no confirmation step | About 3.5-5 s, hover pauses, no Undo in v1, a single "Copy original" action only if it fits. Undo deferred (see anti-features) |
| Toast host window | Topic 01: reuse the fork's unfocusable notification window. Topic 15: same overlay as the pill | Either works; decide in the UI phase. The requirement is a non-focus-stealing window in the pill's slot |
| Default sensitivity | Topic 09: 0.6. Topic 20: 0.7. Topic 15: "Eager" stop | Engine default between 0.6 and 0.7, settled by tuning on recorded clips; UI shows three snapped stops mapped onto it |
| Swarm snippet wording | Topic 11 draft (dispatch in one message, give each agent scope) vs topic 12 (conditional, no counts, newer-model damping) | Use topic 12's rulebook wording; keep topic 11's "scope, constraints, report-back" per agent idea |
| Windows default for the toggle | Topic 03: Alt+Space should register fine. Topic 18: default to something else | Keep Alt+Space (PROJECT.md decision); detect `register()` failure and offer Ctrl+Alt+Space. Real-Windows test is a gate |
| Mode identifier spelling | Topic 09 `keep_going`, topic 20 `keepGoing` | Use `contracts.ts` (`keepGoing`) as the single source of truth |

## Open decisions for the orchestrator / user

1. **Priority order when several modes fire.** Topic 09 proposes swarm > research > keep going (matching the brief's order) but notes frowns and loudness co-occur with confusion and that Research (stop and look) is the safer error than Swarm (act with less info). My recommendation: a gesture always wins; on a near-tie (score gap under 0.15) prefer Research over Swarm. Needs a user call.
2. **Voice-only users and Keep going.** Accept that Keep going needs the camera (and teach it via "Force mode" in the demo), or add a spoken cue in v1.x.
3. **What the swarm gesture is.** Static pose, or motion? Blocked on the user's photos.
4. **Does the tuned `openwhispr-cleanup` model have a role?** Licences unchecked (text-edit is AGPL-3.0). Recommendation: no, use a general instruct model; revisit only for a pure-cleanup first stage.
5. **"No telemetry" claim.** Do not publish until the fork's analytics defaults are checked.

## Unverified items carried forward

- Nothing has run inside Electron 43: MediaPipe wasm loading from a packaged build, hidden-window camera capture and throttling, dual-task (face plus gesture) frame cost, GPU versus CPU delegate, the camera entitlement on helpers.
- All signal thresholds (frown, confusion, nod, tilt, loudness cuts, hand velocity) are our heuristics, not published values; the only cited number is a smile threshold from one project (0.35 on, 0.20 off).
- The local LLM latency table is derived from a 7B benchmark, not measured; Windows CPU-only is the risk.
- Whether disabling AGC on the mic hurts STT.
- Whether the rewritten prompt survives Claude Code's collapsed-paste handling, and the 800-character constant itself.
- Alt+Space swallowing on Windows via `RegisterHotKey`; Right Alt on AltGr layouts; camera and mic deep-link strings (`Privacy_Camera`, `ms-settings:privacy-webcam`).
- Secure-input behaviour for synthesised paste; newline-on-paste behaviour in Codex CLI, Cursor, ChatGPT web, Slack; Raycast and Windows clipboard-exclusion formats.
- Native desktop dictation-overlay conventions (Mobbin has none); colour-blind separation of the mode palette.
- EU AI Act applicability (Art. 5(1)(f) not read first-hand; consult counsel before an EU launch).
- Competitor claims from rival-authored blogs; star counts and the "no direct competitor" finding (re-check before launch).
- IronCoder's "zero accidental triggers" claim has no data behind it.

## Sources

- Topic reports 01-20 in `.planning/research/topics/` (primary). Most relevant: 03 hotkeys, 04 rewrite pipeline, 07 gestures, 08 gesture prior art, 09 signals and fusion, 11 prompting repos, 12 agentic prompt wording, 13 local LLM, 14 competitors, 15 UI patterns, 17 onboarding and trust, 19 paste targets
- Wispr Flow shortcut docs (docs.wisprflow.ai); Superwhisper essential-settings docs (superwhisper.com); Handy and FluidVoice READMEs (verified in topic 03)
- Barrett et al. 2019, "Emotional Expressions Reconsidered" (PMC6640856), for the facial-movement-is-not-emotion claim
- Anthropic and OpenAI prompting guidance as read in topic 12 (Claude prompting best practices, Claude Code sub-agents and best practices, multi-agent research system, GPT-5 and Codex prompting guides)
- OpenWhispr issues #3602, #829, #1174, #3034, #2059 (paste behaviour) and Claude Code issues #40909, #47658 (as cited in topic 19)

---
*Feature research for: local voice and webcam prompting desktop app (Prompt Engine)*
*Researched: 2026-12-20*
