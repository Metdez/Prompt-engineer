# 08 — Gesture / face / head prior art (webcam → computer actions)

Stats via `gh api` on 2026-12-20. "Code read" = I cloned the repo and read the source; others are stats only.

## Top 8 (by stars, plus the one direct Claude Code match)

| # | Repo | Stars | License | Stack | Last push | Code read |
|---|---|---|---|---|---|---|
| 1 | [opentrack/opentrack](https://github.com/opentrack/opentrack) | 5380 | none declared | C++ / Qt, head tracking for games | 2026-12-20 | no |
| 2 | [brownhci/WebGazer](https://github.com/brownhci/WebGazer) | 3938 | NOASSERTION (custom) | JS, webcam eye tracking, click-calibrated | 2026-02-24 | no |
| 3 | [Viral-Doshi/Gesture-Controlled-Virtual-Mouse](https://github.com/Viral-Doshi/Gesture-Controlled-Virtual-Mouse) | 887 | GPL-3.0 | Python, MediaPipe Hands, pyautogui | 2023-11-13 | yes |
| 4 | [kinivi/hand-gesture-recognition-mediapipe](https://github.com/kinivi/hand-gesture-recognition-mediapipe) (the repo named in Context.md) | 824 | Apache-2.0 | Python, MediaPipe, small Keras/TFLite classifiers | 2024-07-16 | yes |
| 5 | [google/project-gameface](https://github.com/google/project-gameface) | 633 | Apache-2.0 | Windows: Python + MediaPipe Face Landmarker blendshapes; Android: Java | 2024-08-30 | yes |
| 6 | [cmauri/eviacam](https://github.com/cmauri/eviacam) | 175 | GPL-3.0 | C++ / wx, head-tracking mouse + dwell click | 2023-02-22 | partly |
| 7 | [1j01/tracky-mouse](https://github.com/1j01/tracky-mouse) | 103 | MIT | JS / Electron, face mouse (dwell, wink, mouth) | 2026-11-16 | yes |
| 8 | [kylebrussell/IronCoder](https://github.com/kylebrussell/IronCoder) | 0 | MIT | Python MediaPipe + Tauri; hand gestures + Whisper → Claude Code | 2025-11-25 | yes |

Notes:
- The GitHub search API is coarse. I found no big "gesture + vibe coding" project. IronCoder is the only direct hit: it fires Claude Code slash commands from hand gestures. Others are tiny: [gesture_claude_code](https://github.com/RaviKiran752/gesture_claude_code) (1 star) and [SoundwaveSys/gesture-controller](https://github.com/SoundwaveSys/gesture-controller) (16 stars, clean code). [HyperVibe](https://github.com/machinarii/HyperVibe) (244 stars, MIT) does one-handed vibe coding with an Apple TV remote, not a webcam.
- Gameface is only 633 stars here and looks abandoned. A maintainer reply on issue #59 says "not abandoned but not active", and points to the AceCentre FaceCommander fork.
- Not read or verified: opentrack's filters and WebGazer's calibration. Treat as unverified.
- Windows Gameface and GPL repos (Viral-Doshi, eviacam) are for reading only. Don't copy code.

## What makes them work — concrete numbers from code

**IronCoder** (closest analogue to our project; `src/` read)
- Per-gesture stability: it keeps a `deque` of the last N frames and fires only if all N frames agree. N = 2 for open palm (push-to-talk, speed) and 3 for everything else (`hybrid_gesture_detector.py`).
- Cooldown: 500 ms global (`config.yaml: cooldown_ms: 500`). It also fires only when the gesture *differs from the last triggered one*, so a held pose fires once.
- Camera runs at 640×480, 20 fps. Landmark confidence is 0.7 for detection and 0.5 for tracking. Below 0.40 it returns nothing.
- Tiered confidence: ≥0.80 fires immediately, 0.60–0.80 goes to an optional Gemini check, <0.40 is dropped.
- **Clutch**: gestures count only while the left hand holds a closed fist for 5 consecutive frames (~250 ms at 20 fps). This is its answer to accidental gestures, and the README claims "zero accidental triggers". There's no data behind that claim. Cost: it needs two hands.
- Feedback: overlay window with clutch-engaged and clutch-disengaged colours, plus a hint list.

**SoundwaveSys/gesture-controller** (`gestures/stabilizer.py`)
- 6 frames must all agree, plus a 0.7 s cooldown. Swipes need ≥0.18 normalized travel within 0.6 s, with a 0.8 s cooldown. Lock-screen needs both fists held 1.5 s with a progress ring.

**kinivi** (the reference repo)
- Uses `deque(maxlen=16)` and `Counter.most_common()`, i.e. a majority vote over 16 frames. It's a demo, not an action system: nothing is debounced or rate-limited.

**Viral-Doshi**
- A gesture must be the same for **>4 consecutive frames** (5+) before it counts (`frame_count > 4`). It uses fixed ratios: pinch at distance <0.05, V-sign at ratio >1.7. There's no per-user calibration.
- Most issues are install errors ("No output", cv2/mediapipe import errors), not tuning.

**Project Gameface** (face blendshapes → mouse/keys)
- Each action maps a blendshape (e.g. mouthLeft, eyebrow raise) to a **per-user threshold** on a 0–1 slider, with a live score bar. That is the calibration.
- Cursor smoothing: Hamming-kernel average over `pointer_smooth` frames (default 6, profiles use 15). The Android version uses an EMA: `(s·prev + v)/(s+1)`.
- A "Smooth blendshapes" option: "reduces the chance of triggering by accident but you'll need to hold your face gesture a bit longer."
- `hold_trigger_ms: 500` turns a click into press-and-hold.
- A key fires on a rising edge (`val > thres`, state flag) and releases when the value falls below. **No cooldown and no hysteresis**, which is the root of the #1 complaint below.

**Tracky-mouse** (best-engineered gesture logic I found; `core/src/gestures.js`)
- Hysteresis on every analog trigger. Eye open: closes below 0.16, reopens above 0.20. Mouth: opens above 0.25, closes below 0.15.
- Wink fires only after the eye state has been stable for `blinkRejectDuration = 100 ms`, and only if the other eye is open. This rejects involuntary blinks.
- Sleep/pause gesture: eyes closed for 2000 ms. Progress is a continuous value that rises and falls with `deltaTime`.
- Dwell click: 500 ms hover, shrinking-circle overlay (50 px). After any click or cancel there's a 1000 ms lockout, and 1500 ms at startup.
- Pause key (F9) is the escape hatch. Its docs say you must keep moving or pause, or it clicks everything.

## Technique summary (numbers to start from)

| Technique | Typical value | Seen in |
|---|---|---|
| Consecutive-frame agreement | 2–3 frames at 20–30 fps for cheap actions; 5–6 for risky ones | IronCoder, Viral-Doshi, SoundwaveSys |
| Post-trigger cooldown | 500–800 ms | IronCoder, SoundwaveSys |
| Rising edge only (fire once per pose, re-arm on release or change) | always | IronCoder, Gameface |
| Hysteresis (separate on and off thresholds) | ~20–40% gap | Tracky-mouse |
| Hold time before action | 100 ms (blink reject) up to 500 ms (dwell, hold-click) up to 1.5–2 s (destructive) | Tracky-mouse, Gameface, SoundwaveSys |
| Per-user threshold | slider per blendshape with live bar | Gameface |
| Smoothing | Hamming/EMA, 6–15 frames, user-tunable | Gameface |
| Clutch / arming gesture | 5-frame fist | IronCoder |
| Pause toggle | global hotkey | Tracky-mouse |

## What users complain about (issues)

- **Gesture conflated with movement.** Gameface #8: mouth-left or eyebrow raises also move the cursor, and sensitivity only "partially" fixes it. Not an issue for us, since we don't move a cursor.
- **Double fire / "Geiger counter".** Gameface #39: with a sensitive threshold the signal flickers around it and sends repeated key presses. The maintainer agreed to add a cooldown. This is the strongest argument for hysteresis plus cooldown.
- **Involuntary-motion false positives.** Tracky-mouse #123: eyes read as closed when looking down. #107: blink rejection breaks drags. Eye blink detection fails when the head is rotated.
- **No feedback on how close you were.** Tracky-mouse #124 asks for progress feedback on the sleep gesture.
- **Setup and platform friction.** No Mac/Linux build, camera permission on macOS, install failures (Viral-Doshi). Gameface #3 and similar asks "does this support Mac?".
- **Abandonment.** Gameface issues show an inactive maintainer.

## Accidents while talking (our hard case)

None of the repos handles speech. Face-driven tools such as Gameface and Tracky-mouse react to mouth shape, so talking would trigger mouth gestures. Tracky-mouse's open-mouth click would fire constantly while speaking. The only mitigations they have are an arming clutch (IronCoder) and a pause hotkey. This is an unsolved gap, so we have to design for it ourselves.

## Checklist to copy: fire liberally, not randomly

1. **Rising-edge only.** Fire once per pose, re-arm only after it drops out (IronCoder, Gameface).
2. **Hysteresis on every analog signal.** Use separate enter and exit thresholds (Tracky-mouse 0.20/0.16, 0.25/0.15). This fixes the Geiger-counter bug before it exists.
3. **N-frame agreement, tiered by cost.** Start at 3 frames (~100 ms at 30 fps) for cheap modes (Swarm) and 6+ for anything expensive. Use majority vote (kinivi) when the classifier is flickery.
4. **Cooldown of 500–800 ms** per mode, plus one global cooldown.
5. **Count modes once per recording**, and fire at release. Our hold-to-talk window is already a natural gate. Take the strongest signal across the window, not the latest frame.
6. **Hold-time scaled to stakes.** Brow furrow / head tilt / smile: sustained ≥300–500 ms, as a rolling fraction of the window (e.g. ≥30% of frames) rather than a single peak. Gesture: ≥3 frames. Keep 1.5–2 s holds for anything destructive.
7. **Talking guard.** While audio is active, down-weight mouth-based blendshapes (jawOpen, mouthSmile*, mouthFunnel) or exclude them from smile detection. Use brows, head pose, and hands as primary signals while speaking. This one is our own design, not prior art.
8. **Per-user calibration.** Offer a 3-second neutral-face capture at first run. Store per-user baselines per blendshape, and set thresholds as baseline + k·σ. Copy Gameface's live score bar for the sensitivity slider.
9. **Head-pose gating.** Ignore blink and eye signals when looking down or when head roll/yaw is large (Tracky-mouse #123).
10. **Confidence floors.** Hand landmarks ≥0.7 detection / 0.5 tracking; drop gesture-classifier output below ~0.4–0.5.
11. **Show progress and near-misses.** A small ring or bar in the toast or preview while a signal is building (Tracky-mouse #124 asks for exactly this). Our post-paste toast should say which signal tipped it, without naming an emotion.
12. **Escape hatch.** A global pause/disable hotkey and a "sensitivity" slider that scales every threshold at once.
13. **Log near-misses locally** during development, so we can tune thresholds from real sessions.

## Not verified

opentrack and WebGazer code, eviacam's dwell timings, and any claim of "zero accidental triggers" (IronCoder's README only; no data). Star counts are from the GitHub API on 2026-12-20 and look low for some well-known projects. Re-check before quoting them.
