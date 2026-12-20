# Requirements: Prompt Engine

**Defined:** 2026-12-20
**Core Value:** Hold a key, talk (and gesture), release — a sharper prompt than the one you spoke lands in the focused text field, with nothing leaving the machine.

Nothing from the owner's handed-over list is cut or deferred. Owner decisions still open are marked *(default, owner may change)*.

## v1 Requirements

### Fork and local-first (FORK)

- [ ] **FORK-01**: The app is built from the OpenWhispr codebase imported at a pinned commit, keeps its MIT attribution, and is rebranded as Prompt Engine (name, app id, icons).
- [ ] **FORK-02**: With default settings the app makes no network request to OpenWhispr servers or any cloud service (auth, cloud cleanup, model-registry poll, upstream updater, CDN), proven by a run with the network blocked.
- [ ] **FORK-03**: Cloud sync, accounts, billing, enterprise policy, meeting recording, notes/agent features and the mobile app are removed, and dictation still works end to end afterwards.
- [ ] **FORK-04**: Speech-to-text and prompt rewriting use local engines out of the box, with no account.
- [ ] **FORK-05**: OpenWhispr's AGPL-licensed tuned cleanup models are neither bundled nor offered.

### Dictation core (DICT)

- [ ] **DICT-01**: User can dictate and have speech transcribed locally by an existing open-source engine.
- [ ] **DICT-02**: User can download and choose a local speech-to-text model in the app, with its size shown before download.
- [ ] **DICT-03**: The finished prompt is pasted into the focused text field of any app, on macOS and on Windows, and the user's clipboard is restored afterwards.
- [ ] **DICT-04**: Pasted output is one paragraph with no trailing newline, and the app never presses Enter.
- [ ] **DICT-05**: If any later step fails (rewrite model, camera, mode engine), the raw transcript is still pasted.
- [ ] **DICT-06**: A recording pill appears while recording without taking focus from the target app, and Esc cancels the recording.
- [ ] **DICT-07**: User can choose which microphone is used.

### Hotkeys (HOTK)

- [ ] **HOTK-01**: Option+Space (macOS) / Alt+Space (Windows) toggles hands-free recording.
- [ ] **HOTK-02**: Holding Right Option (macOS) / Right Alt (Windows) records for as long as it is held (push-to-talk).
- [ ] **HOTK-03**: Both bindings are active at the same time.
- [ ] **HOTK-04**: User can rebind each hotkey, and when a binding cannot be registered the app says so and offers an alternative.

### Signals (SIG)

- [ ] **SIG-01**: While recording, the app measures voice loudness relative to the user's own baseline, and detects long pauses.
- [ ] **SIG-02**: While recording, the app reads facial movement (brow, mouth, smile) and head pose (nod, tilt) locally with MediaPipe Face Landmarker.
- [ ] **SIG-03**: While recording, the app recognises built-in hand gestures (including thumbs-up) locally with MediaPipe Gesture Recognizer.
- [ ] **SIG-04**: While recording, the app measures how much the user is moving (hand speed and whole-frame motion).
- [ ] **SIG-05**: When there is no camera, permission is denied, or another app holds the camera, recording still works from voice signals alone and the user is told once.
- [ ] **SIG-06**: The MediaPipe models and runtime ship inside the installer; nothing is fetched at run time.

### Modes (MODE)

- [ ] **MODE-01**: Swarm fires on a loud voice, a lot of motion, a frown, or the two-fingers-up hand gesture.
- [ ] **MODE-02**: Research first fires on a furrowed brow, a head tilt, long pauses, or the "L" hand gesture.
- [ ] **MODE-03**: Keep going fires on a smile, a nod, a thumbs-up, or the OK hand gesture.
- [ ] **MODE-04**: Each recording yields at most one mode; a hand gesture always wins, and on a near-tie Research first beats Swarm *(default, owner may change)*.
- [ ] **MODE-05**: Detection is liberal by default, and one sensitivity slider makes every mode fire more or less easily.
- [ ] **MODE-06**: Modes do not fire at random: a signal must persist, cannot re-fire immediately, and ordinary talking movement is discounted.
- [ ] **MODE-07**: Swarm and Research first still fire from voice signals when the camera is off *(default, owner may change)*.
- [ ] **MODE-08**: User can turn off any mode, or the whole mode system, and the app then behaves as plain dictation.
- [ ] **MODE-09**: Plan first fires on an open palm held toward the camera: the AI plans and waits for a go-ahead instead of writing code. Gesture only.
- [ ] **MODE-10**: Grill me fires on the "call me" gesture (thumb and little finger out): the AI questions the idea and its assumptions before doing anything. Gesture only.
- [ ] **MODE-11**: Review it fires on a thumbs-down: the AI lists bugs and risks, most serious first, and changes nothing yet. Gesture only.

### Prompt layer (PRMT)

- [ ] **PRMT-01**: When the local rewrite model is on, the detected mode is given to it as hidden instructions, so the rewritten prompt carries the mode's intent in the user's voice.
- [ ] **PRMT-02**: When the rewrite model is off, missing, failing or too slow, the mode's fixed snippet is appended to the transcript instead.
- [ ] **PRMT-03**: Pasted text never names an emotion or describes the user's state, enforced by an automated word-list test.
- [ ] **PRMT-04**: Each mode's default instruction is derived from published prompting practice (superpowers, mattpocock/skills, gstack, Anthropic's guidance), with the sources recorded.
- [ ] **PRMT-05**: A rewrite that answers the prompt instead of rewriting it, balloons in length, or drops numbers, names or file paths is rejected and the fallback is used.
- [ ] **PRMT-06**: User can download a general-purpose local rewrite model in the app (default and a smaller tier for weak machines), chosen by a measured evaluation.
- [ ] **PRMT-07**: User can edit each mode's instruction/snippet in settings and reset it to the default.
- [ ] **PRMT-08**: The app ships a library of further ready-made skill snippets drawn from the most-used public skills (Prove it, Test first, Simplify, Diagnose first, Careful), each of which the user can assign to a gesture.

### Gestures (GEST)

- [ ] **GEST-01**: The owner's three photographed gestures are recognised and mapped: two fingers up → Swarm, "L" shape (thumb and index out) → Research first, OK sign → Keep going.
- [ ] **GEST-06**: Three further gestures are recognised and mapped: open palm → Plan first, "call me" → Grill me, thumbs-down → Review it.
- [ ] **GEST-07**: A gesture counts only when held steadily for a short time (about 0.3–0.8 s depending on the gesture), and a resting or low-in-frame hand is ignored, so talking with your hands does not trigger modes.
- [ ] **GEST-02**: User can teach the app a new gesture from a few webcam samples, inside the app, with no external tooling.
- [ ] **GEST-03**: A gesture can also be added from photos.
- [ ] **GEST-04**: Each gesture maps to a mode or an editable text snippet.
- [ ] **GEST-05**: Gestures are stored as hand-position numbers only; no image is kept.

### Interface (UI)

- [ ] **UI-01**: After paste, a small toast names the mode that fired; there is no confirmation step before paste.
- [ ] **UI-02**: The toast offers "Copy original" to get the unmodified transcript.
- [ ] **UI-03**: The recording pill shows that the camera is live and which mode is currently leading.
- [ ] **UI-04**: Settings cover hotkeys, the sensitivity slider with live signal meters, per-mode snippets, the gesture library, models, and the camera switch.
- [ ] **UI-05**: First-run onboarding takes at most six steps: microphone, paste permission, model download, optional camera last, and a demo that shows one sentence becoming different prompts under different modes.
- [ ] **UI-06**: Colour palette, typography, spacing and motion come from documented design research (Mobbin first, plus the reference apps' own material), with light and dark themes, WCAG AA text contrast, and mode colours distinguishable by colour-blind users.

### Privacy (PRIV)

- [ ] **PRIV-01**: The camera is on only while recording and is released when recording ends.
- [ ] **PRIV-02**: No image or video is written to disk or sent anywhere; only numbers leave the capture code.
- [ ] **PRIV-03**: A single switch turns the camera off entirely, and every non-camera feature still works.

### History (HIST)

- [ ] **HIST-01**: Each prompt is saved locally with the mode that fired and how it was produced (rewrite, snippet, plain).
- [ ] **HIST-02**: User can browse, search and re-copy past prompts, each showing its mode tag.

### Release (REL)

- [ ] **REL-01**: Pushing a version tag makes CI build macOS (Apple Silicon and Intel) and Windows x64 installers and publish them on GitHub Releases.
- [ ] **REL-02**: Every change reaches `main` through a pull request whose checks (tests, plus a Windows build) pass.
- [ ] **REL-03**: The release page gives install steps for an unsigned app on both systems, and checksums.
- [ ] **REL-04**: The app tells the user when a newer version exists and opens the download page *(default, owner may change)*.
- [ ] **REL-05**: A build downloaded from the release page delivers camera frames, records, rewrites and pastes on a clean Mac.
- [ ] **REL-06**: The Windows installer is exercised end to end on a real Windows machine before the release is announced.

## v2 Requirements

### Later

- **V2-01**: Undo on the toast that reverts the paste in the target app.
- **V2-02**: A spoken cue so voice-only users can reach Keep going.
- **V2-03**: Further built-in modes beyond the six (for example Test first, Prove it) with their own default gestures.
- **V2-04**: Signed and notarised macOS builds (Apple Developer ID) with auto-update; signed Windows builds.
- **V2-05**: Per-app behaviour (different snippets per target app).
- **V2-06**: Motion-gesture classifier trained on recorded samples.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Custom speech-to-text engine | Open-source engines exist; owner said not to build one |
| Cloud transcription, cloud LLMs, accounts, sync, billing | Everything is local |
| Showing or pasting the user's emotion | Owner rejected it |
| Voice-emotion ML model | 70–95 MB, unknown quality; loudness is enough |
| Linux, Windows ARM64 | Mac and Windows x64 only for v1 |
| Standalone chat UI | Output goes to the focused field of other apps |
| Wispr Flow integration | Closed product; only a paid cloud API |
| Google Model Maker gesture training | Deprecated, Python-only; in-app sample matching replaces it |
| Regulatory/compliance work | Owner decision: local app, not in scope |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| FORK-01 | Phase 1 | Pending |
| FORK-02 | Phase 2 | Pending |
| FORK-03 | Phase 2 | Pending |
| FORK-04 | Phase 2 | Pending |
| FORK-05 | Phase 6 | Pending |
| DICT-01 | Phase 2 | Pending |
| DICT-02 | Phase 2 | Pending |
| DICT-03 | Phase 2 | Pending |
| DICT-04 | Phase 6 | Pending |
| DICT-05 | Phase 9 | Pending |
| DICT-06 | Phase 2 | Pending |
| DICT-07 | Phase 2 | Pending |
| HOTK-01 | Phase 8 | Pending |
| HOTK-02 | Phase 8 | Pending |
| HOTK-03 | Phase 8 | Pending |
| HOTK-04 | Phase 8 | Pending |
| SIG-01 | Phase 3 | Pending |
| SIG-02 | Phase 3 | Pending |
| SIG-03 | Phase 3 | Pending |
| SIG-04 | Phase 3 | Pending |
| SIG-05 | Phase 3 | Pending |
| SIG-06 | Phase 3 | Pending |
| MODE-01 | Phase 5 | Pending |
| MODE-02 | Phase 5 | Pending |
| MODE-03 | Phase 5 | Pending |
| MODE-04 | Phase 5 | Pending |
| MODE-05 | Phase 10 | Pending |
| MODE-06 | Phase 5 | Pending |
| MODE-07 | Phase 5 | Pending |
| MODE-08 | Phase 9 | Pending |
| MODE-09 | Phase 5 | Pending |
| MODE-10 | Phase 5 | Pending |
| MODE-11 | Phase 5 | Pending |
| PRMT-01 | Phase 9 | Pending |
| PRMT-02 | Phase 6 | Pending |
| PRMT-03 | Phase 6 | Pending |
| PRMT-04 | Phase 6 | Pending |
| PRMT-05 | Phase 6 | Pending |
| PRMT-06 | Phase 6 | Pending |
| PRMT-07 | Phase 7 | Pending |
| PRMT-08 | Phase 6 | Pending |
| GEST-01 | Phase 4 | Pending |
| GEST-06 | Phase 4 | Pending |
| GEST-07 | Phase 4 | Pending |
| GEST-02 | Phase 4 | Pending |
| GEST-03 | Phase 4 | Pending |
| GEST-04 | Phase 7 | Pending |
| GEST-05 | Phase 4 | Pending |
| UI-01 | Phase 9 | Pending |
| UI-02 | Phase 7 | Pending |
| UI-03 | Phase 7 | Pending |
| UI-04 | Phase 7 | Pending |
| UI-05 | Phase 7 | Pending |
| UI-06 | Phase 7 | Pending |
| PRIV-01 | Phase 3 | Pending |
| PRIV-02 | Phase 3 | Pending |
| PRIV-03 | Phase 3 | Pending |
| HIST-01 | Phase 9 | Pending |
| HIST-02 | Phase 9 | Pending |
| REL-01 | Phase 2 | Pending |
| REL-02 | Phase 1 | Pending |
| REL-03 | Phase 2 | Pending |
| REL-04 | Phase 2 | Pending |
| REL-05 | Phase 10 | Pending |
| REL-06 | Phase 10 | Pending |

**Coverage:**
- v1 requirements: 65 total
- Mapped to phases: 65
- Unmapped: 0

---
*Requirements defined: 2026-12-20*
*Last updated: 2026-12-20 after roadmap creation (traceability filled)*
