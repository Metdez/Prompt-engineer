# Phase 4: Gestures - Research

**Researched:** 2026-12-20
**Domain:** Landmark-based hand-gesture recognition (MediaPipe Gesture Recognizer output + own pure-TS rules, k-NN and hold gate), numbers-only gesture library, dev recorder, fixture-driven tests
**Confidence:** MEDIUM. The MediaPipe API shape, the kinivi technique and the test tooling are verified. Every threshold is a starting value, because no per-gesture accuracy for MediaPipe's built-ins is published and no real recordings exist yet.

## User Constraints

No `04-CONTEXT.md` exists (`.planning/phases/04-gestures/` was empty), so no discuss-phase decisions apply. The constraints below are locked by `CLAUDE.md`, `ROADMAP.md` and `REQUIREMENTS.md` and carry the same authority.

### Locked (from ROADMAP / CLAUDE.md)
- Gesture to mode mapping: two fingers up = Swarm, "L" (thumb + index) = Research first, OK = Keep going, thumbs-up = Keep going, open palm = Plan first, "call me" (thumb + little finger) = Grill me, thumbs-down = Review it.
- A gesture counts only when held steadily (about 0.3-0.8 s depending on the gesture). Thumbs-down is told apart from thumbs-up by orientation. Open palm needs the palm toward the camera. Resting, low-in-frame, typing and talking hands fire nothing.
- Gestures are stored as hand-position numbers only. No photo or frame is ever stored or committed. The repo is public, and `Hand signles/` is git-ignored.
- Ownership: this phase edits only `src/promptengine/signals/gestures/**` (including the classify function the capture loop calls), `tools/gesture-recorder/**` (dev-only, never shipped), `test/promptengine/gestures/**` and `test/fixtures/gestures/**`.
- Contracts K1-K6 in `contracts.ts` are fixed after Phase 1 (additive optional fields only). No live cross-phase wiring before Phase 9. Wave-2 phases test against contract fakes and JSON fixtures.
- Apache/MIT code only. No GPL. Do not use Model Maker. Do not add a runtime dependency.

### Claude's Discretion
Everything else: file layout inside the owned folder, thresholds, rule design, k-NN details, recorder design, fixture schema.

### Deferred / out of scope
Dynamic gestures (wave, circle) are out. The owner's swarm gesture is the static two-fingers-up pose, so topic 07's motion detectors are not needed. GEST-04 (gesture-to-snippet UI) belongs to Phase 7.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| GEST-01 | Owner's three photographed gestures (two fingers up, "L", OK) recognised and mapped | Rule table (Pattern 2), owner-photo landmarks via the recorder IMAGE mode, per-gesture fixtures and confusion test |
| GEST-06 | Open palm, "call me", thumbs-down recognised and mapped | Same rule table. Open palm and thumbs-down are built-in labels plus guards. "Call me" is geometry only (no built-in label) |
| GEST-07 | Held steadily (0.3-0.8 s); resting or low-in-frame hand ignored | Time-based dwell tracker (Pattern 3) and global hand guards (Pattern 2). Negative sessions (rest, typing, talking) in the confusion test |
| GEST-02 | Teach a new gesture from webcam samples in-app, no external tooling | Landmark k-NN (Pattern 4) and the teach-quality gate (Pattern 5). Pure logic here, the camera glue is Phase 3's K6 teacher |
| GEST-03 | A gesture can be added from photos | Same `toVector` on IMAGE-mode landmarks (K6 `fromImage`). Single-sample handling (Pattern 4) |
| GEST-05 | Stored as hand-position numbers only | `GestureTemplate.vectors` (K5). Library parse/validate/serialise (Pattern 6). Fixture-schema and no-image-in-repo tests |
</phase_requirements>

## Summary

MediaPipe's Gesture Recognizer returns, per hand, 21 normalised image landmarks, 21 world landmarks (metres, origin at the hand's geometric centre), a Left/Right handedness category and the top canned gesture. It classifies landmark geometry only, never pixels. Its classifier takes the image landmarks, the world landmarks and the handedness as inputs. The result has parallel arrays indexed by hand. `gestures[i]` can be empty if a score threshold filters it, so reads must be defensive. No per-class accuracy or confusion data is published for the canned classifier (only aggregate fairness F1 of 93.9-95.5%), and I found no public issue reports on Thumb_Down, Open_Palm, Victory or Pointing_Up confusions. Every "known confusion" in this document is geometric inference, so Phase 4 must measure.

The recommended design has four small pure-TS layers, no new dependency. (1) A kinivi-style `toVector` (subtract wrist, flatten to 42, divide by max abs), with two fixes that kinivi does not need but we do: aspect-ratio correction and in-plane rotation normalisation. (2) A finger-state and hand-geometry feature step (curl ratios, thumb-index angle, tip gap, roll, hand-top height, speed). (3) A rule table: the four built-in labels (Victory, Thumb_Up, Open_Palm, Thumb_Down) plus geometry for L, OK and "call me", each with finger-signature guards and its own hold time. (4) A k-NN library matcher for taught gestures and photo gestures, with mirror-invariant matching, a reject distance, a ratio test, a mandatory negative class and a finger-signature compatibility check. A time-based dwell tracker with a grace window turns per-frame candidates into confirmed `{id, score}` for `FrameFeatures.gesture`.

A crude synthetic prototype run this session shows why the two fixes matter. With vectors normalised the kinivi way, a 10 degree in-plane rotation of the same "L" moves it 0.45 away in L2 (noise floor about 0.17), and 20 degrees moves it 0.89, which is as large as the distance between genuinely different gestures. Rotating each vector so that wrist-to-middle-knuckle points up brought that to 0.17-0.18 at every angle tested. Ignoring aspect ratio (4:3 webcam versus a 16:10 photo) adds 0.27 on its own. L versus Pointing_Up differ by only one finger (0.57), so a finger-signature guard is needed on top of the distance.

**Primary recommendation:** Build `signals/gestures/` as pure TS: `toVector` with aspect and rotation normalisation, finger-state rules for the six mode gestures plus thumbs-up (built-in labels corroborated by geometry), a dwell tracker with per-gesture hold times, and a k-NN library for taught and photo gestures. Record real landmark sessions with a dev-only local browser recorder, commit numbers only, and gate on a confusion-matrix report.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Camera frames to 21 hand landmarks | Browser/Client: dictation-panel renderer (Phase 3 `capture/`) | none | Only `capture/` may touch MediaPipe or media APIs (Coupling Rule 7, PRIV-03) |
| Landmarks to confirmed gesture id (features, rules, k-NN, hold gate) | Browser/Client: renderer, pure TS (this phase) | none | Pure functions, runs per hand tick in the panel renderer, no IPC |
| Gesture library storage and import/export | Browser/Client: localStorage `pe.gestures.v1` plus a file download/upload | none | K5. No backend or main-process involvement |
| Teach a gesture (live capture, quality check) | Browser/Client: Phase 3 `teacher.ts` calls our pure `toVector` and `validateSamples` | none | K6 split: capture is impure (Phase 3), judgement is pure (Phase 4). Wired in Phase 9 |
| Photo to template vector | Browser/Client: Phase 3 `fromImage` (IMAGE mode) calls our `toVector` | none | Same split |
| Dev recorder (photos and webcam to landmark JSON) | Dev-only static page on localhost, not in the app | none | `tools/` is never shipped. The recorder is the only place that ever sees a photo |
| Mapping gesture id to mode | Phase 1/5 `gestureMap` data | none | Not this phase. We only emit ids |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@mediapipe/tasks-vision` | 1.5.0 exact (already pinned by Phase 1) | Gesture Recognizer: landmarks, handedness, canned label | Apache-2.0, official. The recogniser already outputs hand landmarks, so no separate Hand Landmarker. Phase 4 imports **no runtime code** from it, only the recorder page uses it. Our pure code declares its own structural input type |
| TypeScript (fork pin 6.x), `node:test` + `tsx` | tsx 4.23.16 (npm registry today) | Tests on JSON fixtures | Fork's existing runner. Do not add vitest/jest |

### Supporting
None. No new package is needed. The k-NN, the rules, the dwell tracker and the library validator are all small plain TS (STACK.md already says "Own landmark k-NN classifier ... no dependency").

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Own rules and k-NN | `fingerpose` | Last push 2023-05-01, npm 0.1.0 from 2022. Copy the curl/direction idea only [CITED: .planning/research/topics/07-gestures.md] |
| Own k-NN | `@tensorflow-models/knn-classifier` | Stale (1.2.6, Oct 2023). The logic is about 15 lines [CITED: topic 07] |
| Own k-NN | tiny MLP in tfjs | Only if k-NN accuracy disappoints on real data (later). Extra dependency |
| Own k-NN | Model Maker custom `.task` | Deprecated, Python 3.10 only, cannot ship in Electron [CITED: topic 07, mediapipe issue #5214] |

**Installation:** none for Phase 4. The recorder reuses the Phase 1 pin. Run `npm ci` after Phase 1 merges.

**Version verification:** `npm view @mediapipe/tasks-vision version` returned `1.5.0`, `time.modified` 2026-12-20, license Apache-2.0, `dist-tags.latest` 1.5.0 [VERIFIED: npm registry]. `npm view tsx version` returned `4.23.16` [VERIFIED: npm registry].

## Package Legitimacy Audit

Phase 4 installs no package. The one package it touches is Phase 1's pin, audited here because the seam flagged it.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `@mediapipe/tasks-vision` | npm | created 2022-11-14 (4 yrs); 1.5.0 published 2026-12-18 | 9.45M/wk | none in `package.json`; `homepage` is mediapipe.dev; maintainers are `@google.com` addresses | SUS (`too-new`, `no-repository`) | Flagged. Both reasons are artifacts: the old package is official Google, only the 1.5.0 release is 2 days old, and no `postinstall` exists. Phase 1 owns the pin. Phase 4 plans add no install, so no extra checkpoint is needed here. If the owner wants caution, Phase 1 can add a `checkpoint:human-verify` on first install [VERIFIED: `gsd_run query package-legitimacy check`, `npm view`] |

**Packages removed due to SLOP verdict:** none.
**Packages flagged SUS:** `@mediapipe/tasks-vision` (see above).

## Architecture Patterns

### System Architecture Diagram

```
 Phase 3 capture loop (impure, ~15 Hz hands)                       Phase 4 (this phase, pure)
 ┌───────────────────────────────┐   HandObservation[] + aspect   ┌──────────────────────────────────────────────────────────┐
 │ <video> un-mirrored frame     │ ─────────────────────────────► │ createGestureRecognizer(library, config)                 │
 │ GestureRecognizer (VIDEO,     │   {landmarks[21], handedness,  │                                                          │
 │ CPU, numHands 2)              │    canned label+score}         │  per hand:                                               │
 └───────────────────────────────┘                                │   global guards ─► (hand too small / entirely low /      │
                                                                  │   fast) ─► drop                                          │
                                                                  │        │                                                 │
                                                                  │   fingers.ts: curl ratios, signature T I M R P,          │
                                                                  │   thumb-index angle, tip gap, roll, hand-top y, speed    │
                                                                  │        │                                                 │
                                                                  │   ┌────┴─────────────┐      ┌─────────────────────────┐  │
                                                                  │   │ rules.ts         │      │ knn.ts (library)        │  │
                                                                  │   │ built-in six +   │      │ toVector (aspect+rot    │  │
                                                                  │   │ thumbs-up        │      │ norm), min over mirror, │  │
                                                                  │   │ label + geometry │      │ reject tau, ratio test, │  │
                                                                  │   └────┬─────────────┘      │ negatives, signature    │  │
                                                                  │        └────────┬───────────┴─────────────────────────┘  │
                                                                  │          best candidate {id, score} or null              │
                                                                  │          (two different ids both pass: null)             │
                                                                  │                 ▼                                        │
                                                                  │   tracker.ts: dwell >= holdMs(id), grace 150 ms,         │
                                                                  │   exit 250 ms, confirmed {id, score} or null             │
                                                                  └──────────────┬───────────────────────────────────────────┘
                                                                                 │ FrameFeatures.gesture = confirmed
                                                                                 ▼
                                                              Phase 5 engine (gestureMap: id -> mode)

 Teach / photo flow (Phase 3 K6 teacher drives, Phase 4 judges):   landmarks ─► toVector ─► validateSamples ─► GestureTemplate ─► library.ts (K5, localStorage, import/export)
 Dev flow (never shipped):  tools/gesture-recorder page: webcam or photo ─► IMAGE/VIDEO recognise ─► numbers JSON ─► test/fixtures/gestures/ ─► eval report
```

### Recommended Project Structure
```
src/promptengine/signals/gestures/
├── types.ts        # HandObservation, GestureOutput (structural; no MediaPipe import)
├── normalize.ts    # toVector(lm, aspect) -> 42 numbers; mirrorVector
├── fingers.ts      # curl ratios, signature, thumb-index angle, tip gap, roll, hand top, hand scale
├── rules.ts        # BUILTIN table: id, signature, accepted canned labels, guards, holdMs, maxSpeed
├── knn.ts          # matchLibrary(vec, templates, opts)
├── tracker.ts      # time-based dwell gate (replaces the "dynamic.ts" name in ARCHITECTURE.md; no wave/circle needed)
├── library.ts      # parse/validate/serialise GestureLibraryFile, defaults, validateAdd (cross-confusion)
├── teach.ts        # validateSamples (quality gate) and buildTemplate
└── index.ts        # createGestureRecognizer(...): the function the capture loop calls
tools/gesture-recorder/        # dev-only: index.html, recorder.js, serve.mjs, eval.ts, README.md, local/ (gitignored)
test/fixtures/gestures/        # synth.ts (generator), owner-photos.json, sessions/*.json (numbers only), SCHEMA.md
test/promptengine/gestures/    # normalize, fingers, rules, knn, tracker, library, teach, confusion, privacy tests
```
Relative imports only inside the folder (no `@/` alias), per ARCHITECTURE.md §4.

### Pattern 1: Input shape and defensive read (MediaPipe 1.5.0)
**What:** Declare a minimal structural input type, and have the capture loop adapt the MediaPipe result into it. The result arrays are parallel, indexed by hand.
**Example:**
```typescript
// Source: @mediapipe/tasks-vision@1.5.0 vision.d.ts:1033-1057 (read this session)
//   export declare interface GestureRecognizerResult {
//       landmarks: NormalizedLandmark[][];  worldLandmarks: Landmark[][];
//       handedness: Category[][];           gestures: Category[][];   }
// NormalizedLandmark = { x, y, z, visibility, presence? }   Category = { score, index, categoryName, displayName }
export interface HandObservation {
  landmarks: { x: number; y: number; z: number }[];      // 21, un-mirrored frame, may lie outside 0..1
  handedness: "Left" | "Right"; handednessScore: number;
  canned: { label: string; score: number } | null;       // gestures[i]?.[0]  (inner array can be empty)
}
// adapter lives in Phase 3 capture/: canned = r.gestures[i]?.[0] ? {label: .categoryName, score: .score} : null
```
Handedness note from the same file: "Left and Right handedness correspond to the subject's hands, not the viewer. Passing a horizontally mirrored image will invert these outputs." Phase 3 feeds the un-mirrored frame, so the labels are right. Landmark order is the standard 21 (0 WRIST, 1-4 thumb CMC/MCP/IP/TIP, 5-8 index MCP/PIP/DIP/TIP, 9-12 middle, 13-16 ring, 17-20 pinky) [CITED: developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker].

### Pattern 2: Rule table, finger signature plus guards
**What:** One table drives all built-ins. Signature order is T I M R P, 1 = extended, 0 = curled, `-` = don't care. Curl ratio per finger is `|tip - wrist| / |mcp - wrist|` in aspect-corrected 2D. Starting thresholds are extended above 1.6, curled below 1.2, and the band between is "unknown" (matches neither, so the frame yields no candidate for rules that need that finger). All numbers are [ASSUMED] and come from a crude synthetic prototype, so tune them on owner samples in the first plan.

| Mode | Emitted id | Signature T I M R P | Label requirement | Extra guards | Hold |
|---|---|---|---|---|---|
| Swarm | `Victory` | - 1 1 0 0 | canned `Victory` (relax to signature-only if the owner's narrow V is labelled Pointing_Up or None more than ~20% of frames) | roll within +/-50 degrees of vertical | 400 ms |
| Research first | `gesture:l` | 1 1 0 0 0 | none (geometry) | angle(thumb dir, index dir) between 55 and 125 degrees. This is what separates L from Pointing_Up with the thumb beside it | 500 ms |
| Keep going | `gesture:ok` | - - 1 1 1 | none | tip gap `|t4 - t8| / handScale` below 0.3 (not a pinch because M, R, P must be extended) | 450 ms |
| Keep going | `Thumb_Up` | 1 0 0 0 0 | canned `Thumb_Up` | thumb vector within 40 degrees of up, tip above thumb MCP | 400 ms |
| Plan first | `Open_Palm` | 1 1 1 1 1 | canned `Open_Palm` | palm facing camera, roll within +/-30 degrees, speed below 0.5 hand-lengths/s, hand top above mid-frame | 800 ms |
| Grill me | `gesture:call_me` | 1 0 0 0 1 | none (geometry) | pinky ratio clearly above the extended threshold (margin), index curled. This separates it from ILoveYou (index out) and from a half-curled pinky on Thumb_Up | 700 ms |
| Review it | `Thumb_Down` | 1 0 0 0 0 | canned `Thumb_Down` | thumb tip below thumb MCP by at least half a thumb length and below the wrist, other fingers curled | 600 ms |

Hold times follow topic 24 (Thumb_Down 600, Open_Palm 800, Call-me 700) and the roadmap's 0.3-0.8 s range; the others are my starting values. [CITED: .planning/research/topics/24-more-gestures.md; the rest ASSUMED]

**Global guards for every gesture** (drop the hand before any rule runs):
- Hand scale (wrist to middle MCP, in frame-height units) at least about 0.08, to ignore far or background hands. [ASSUMED]
- **Hand-top height, not centroid.** Reject if the highest landmark is below about 0.6 of frame height (hand entirely in the lower part of the frame = resting or typing). A centroid or wrist test would reject the owner's own reference poses: in all three owner photos the hand is large (roughly 40-50% of frame height), held at face level with the wrist at or below the bottom edge, while the fingers sit mid-frame. Do not clamp landmarks to 0..1. [ASSUMED from viewing the three photos; confirm on the converted numbers]
- Hand speed (wrist centroid change per second, in hand-lengths) below about 1.0 for static poses, 0.5 for Open_Palm, measured over the hold window.
- Palm-facing sign (derived, [ASSUMED], confirm on fixtures): with un-mirrored image coordinates (y down), `cross = (index_mcp - wrist) x (pinky_mcp - wrist)`, z component. Right hand palm toward camera gives `cross > 0`; Left gives `cross < 0`. Palm facing = `(handedness === "Right") === (cross > 0)`. The recorder must print this sign for the three owner poses before it is trusted.

### Pattern 3: Time-based dwell tracker
**What:** The per-frame candidate (or null) goes in with a timestamp. State is `{id, since, lastSeen}`.
- Candidate id changes: restart `since` for the new id.
- Gaps shorter than a 150 ms grace window do not reset the dwell (landmark jitter and a dropped frame).
- Confirm when `now - since >= holdMs(id)`. While confirmed, keep emitting `{id, score}` (mean candidate score over the dwell).
- Release only after the id has been absent for 250 ms (exit hysteresis). Switching to a different id needs that id's own full hold, so passing through another pose never fires it.
- Use timestamps, never frame counts. Hands run at about 15 Hz in a loop that interleaves face and hand work, and the rate varies under CPU load.
- Cooldown and once-per-recording selection are the engine's job (Phase 5). The tracker only needs enter/exit hysteresis.
Prior art: IronCoder keeps a deque of N frames that must all agree (N = 2 open palm, 3 others) plus 500 ms cooldown; SoundwaveSys 6 frames plus 0.7 s cooldown; Viral-Doshi more than 4 consecutive frames; kinivi a majority vote over the last 16 predictions; Tracky-mouse hysteresis (0.20/0.16, 0.25/0.15) [CITED: .planning/research/topics/08-gesture-prior-art.md]. A dwell with grace is the time-domain equivalent and is simpler than a vote.

### Pattern 4: Landmark k-NN for taught and photo gestures
**What:** Normalise, then match against stored vectors.
```typescript
// Technique verified against kinivi/hand-gesture-recognition-mediapipe app.py:231-255 (Apache-2.0):
//   "Convert to relative coordinates" (subtract landmark 0), flatten to 1-D,
//   "Normalization": max_value = max(list(map(abs, temp_landmark_list))); n / max_value
// Our version adds the two things kinivi gets for free or never needs:
export function toVector(lm: {x:number;y:number}[], aspect: number): number[] {
  // 1. aspect: x * aspect so x and y share a unit (kinivi works in pixels, normalised 0..1 coords do not)
  // 2. subtract wrist (index 0)
  // 3. rotate so wrist -> middle MCP (index 9) points up (in-plane roll removed)
  // 4. flatten [x0,y0,x1,y1,...] (42 numbers; wrist is 0,0), divide by max abs
}
```
Matching rules:
- **Mirror-invariant:** distance = min(d(q, t), d(mirror(q), t)) where mirror negates every x. Verified in the prototype: mirrored L versus L = 2.28 raw, 0.00 after flipping x. Handedness is then unnecessary for k-NN (it is still needed for the Open_Palm palm-facing check). Reflection across a vertical plane keeps which side faces the camera, and the gesture set contains no pair that is only a mirror image of another.
- **Distance:** Euclidean on the max-abs vectors. Reject if nearest class distance d1 is at least tau. Ratio test: d1 must be below 0.8 x the nearest *other-class* distance d2. Both starting values are [ASSUMED]. Prototype numbers (crude synthetic hand, not real data): same-pose noise at 0.02 hand-lengths gives median 0.17 and p95 0.29; varying the three curled fingers raises p95 to 0.45; the nearest wrong pose was 0.57 (Pointing_Up versus L) and 0.77 (ILoveYou versus L). So tau about 0.45 and the signature check below are the starting design.
- **Finger-signature compatibility:** compute the five-finger signature from each stored vector at load time (vectors are rotation-normalised and aspect-corrected, so ratios are valid) and require the query's signature to agree on every finger where both are decisive. No contract change needed. This is the guard that stops one-finger confusions (L versus Pointing_Up, call-me versus ILoveYou) that distance alone cannot.
- **Negative class is mandatory.** Reserve ids `gesture:_none` (rest, typing, talking, fist, flat hand). If a negative template is nearest, the result is null. Phase 7 must hide ids starting with `gesture:_`. A single photo with no negatives "will fire on random hands" [CITED: .planning/research/PITFALLS.md Pitfall 19].
- **Few samples:** with fewer than 10 vectors for a gesture (the photo case) use tau x 1.25 and rely on the signature guard. [ASSUMED]
- **Override rule:** a library template whose id equals a built-in rule id (for example `gesture:l`) replaces that rule, so re-teaching "L" on the owner's own hand upgrades it. With no such template the built-in rule runs, so the app works before any sample is recorded.
- **Cost:** a cap of about 2000 vectors times 42 floats times 2 (mirror) per hand per tick is trivial at 15 Hz.

### Pattern 5: Teach-a-gesture quality gate (pure, `teach.ts`)
`validateSamples(vectors, rawFrames, library)` returns `{ok, problems[]}` for the K6 `captureSamples(n)` result. Capture 20-30 frames over 1-2 s (ARCHITECTURE K6, topic 07). Checks:
1. At least 20 usable frames, one hand throughout, same handedness label.
2. Fingertips and finger knuckles inside the frame (allow roughly -0.05 to 1.05). **Do not require the wrist inside the frame**, because the owner's reference poses have it below the bottom edge.
3. Hand scale above the global minimum, and hand not moving fast.
4. Spread check: the samples should not be all identical (prompt the user to tilt slightly) and not so spread that the median pairwise distance exceeds about 0.6.
5. Cross-confusion (`library.validateAdd`): nearest distance to every existing gesture and to every negative must stay above tau x 1.3 on at least 95% of new samples, otherwise report "looks like <label>". Also re-run the confusion fixtures with the new gesture added and require that no existing sample changes its result. This is success criterion 3 ("does not make any existing gesture misfire").
6. Photo path: one vector. Mark it as a few-sample template (tau x 1.25). Downscale photos to about the product's frame size before IMAGE-mode inference (see Pitfall 6).

### Pattern 6: Library file (K5) and import safety
`GestureTemplate` and `GestureLibraryFile` are fixed in ARCHITECTURE.md §3.1 (read this session):
```
export interface GestureTemplate { id: `gesture:${string}`; label: string; vectors: number[][]; snippetId?: string } // 42-d kinivi-normalised [R07]
export interface GestureLibraryFile { version: 1; templates: GestureTemplate[] }
```
`parseLibraryFile(text)` is the only entry point for untrusted JSON (the user's import): cap file size (about 1 MB), `version === 1`, at most 50 templates, at most 200 vectors per template, every vector exactly 42 finite numbers in [-1, 1], id matching `^gesture:[a-z0-9_-]{1,32}$`, label at most 40 characters, `snippetId` a bounded string, unknown keys dropped by copying known fields into a fresh object (no spread of parsed input), and a total vector cap. On any failure return an error and leave the stored library untouched. Export is `JSON.stringify` of validated data, vectors rounded to 4 decimals.

### Anti-Patterns to Avoid
- **Raw kinivi normalisation on 0..1 landmarks** (no aspect, no rotation). See Pitfalls 1 and 2.
- **Handedness as the mirror switch for k-NN.** Handedness is wrong sometimes. Use min over the mirror and keep handedness for the palm-facing check only.
- **Mapping Closed_Fist, Pointing_Up or ILoveYou.** They fire constantly from resting hands. Only emit ids in an allow-set derived from `gestureMap` keys; the owner's backups (ILoveYou, Pointing_Up) are enabled only by config [CITED: ROADMAP.md Early Spikes table].
- **Centroid/wrist "low in frame" test.** Rejects the owner's own poses.
- **Frame-count hold gates.** Frame rate is not constant.
- **Storing anything but numbers**, including `toDataURL`, `toBlob`, `MediaRecorder` or a canvas export anywhere under `tools/` or `src/promptengine/`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Finding the hand and its 21 landmarks | Own detector | MediaPipe Gesture Recognizer (Phase 3) | Hard CV, already bundled |
| The four built-in poses | Own classifier training | Canned labels corroborated by geometry | The canned classifier takes landmarks, world landmarks and handedness. Our guards fix its false positives |
| Custom gestures | Model Maker, MLP, `fingerpose`, tfjs knn package | About 100 lines of own k-NN | Deprecated, stale or an extra dependency |
| Photo to landmarks | Own image processing | `recognize()` in IMAGE mode, in the recorder and K6 `fromImage` | Same model as live |
| Property-based test framework | `fast-check` | Seeded PRNG (mulberry32, 6 lines) in `synth.ts` | One dependency saved, runs on `node:test` |
| Test runner | vitest/jest | `node:test` + tsx | Fork standard |

**Key insight:** the hard part is not the matcher, it is false fires from hands doing ordinary things. Budget the effort on the negative sessions and guards, not on a cleverer classifier.

## Common Pitfalls

### Pitfall 1: Aspect ratio mismatch
**What goes wrong:** the same L pose from a 4:3 webcam and a 16:10 photo differ by 0.27 in L2 after kinivi normalisation (prototype, [ASSUMED]), which is more than the same-pose noise (0.17).
**Why:** MediaPipe landmarks are normalised by image width and height separately; kinivi converts to pixels first (`calc_landmark_list` multiplies by image width and height, app.py:215-228).
**How to avoid:** `toVector(lm, aspect)` multiplies x by `videoWidth / videoHeight`. Every caller passes aspect. A test asserts the same synthetic hand at two aspects gives the same vector.
**Warning signs:** photo-derived templates match live frames poorly while webcam-taught ones work.

### Pitfall 2: In-plane rotation breaks k-NN
**What goes wrong:** 10 degrees of roll moves the vector 0.45, 20 degrees 0.89, 30 degrees 1.46, against inter-class distances of roughly 0.6-1.8 (prototype). Real users hold gestures tilted.
**How to avoid:** rotate so wrist to middle MCP points up inside `toVector`. After that, 10 to 45 degrees all measured 0.17-0.18 median. Orientation-only differences between taught gestures are lost by design, so thumbs-up versus thumbs-down stays on the built-in label path with its own orientation guard. [ASSUMED prototype; confirm on real samples]
**Warning signs:** hit rate drops when the user sits differently.

### Pitfall 3: One-finger neighbours
**What goes wrong:** L versus Pointing_Up (0.57), L versus ILoveYou (0.77), call-me versus ILoveYou (1.0). The canned classifier also has Pointing_Up/Victory style neighbours, though no public data confirms any confusion [CITED: topic 24, inference only].
**How to avoid:** finger-signature guard plus the L thumb-index angle. Put each neighbour pair (Pointing_Up, ILoveYou, Closed_Fist) in the negative fixtures and assert zero confirmations.

### Pitfall 4: Open_Palm and Closed_Fist fire constantly from resting and typing hands
**What goes wrong:** the key-holding hand and the typing hand sit in view [CITED: PITFALLS.md lines 196-207].
**How to avoid:** hand-top guard, palm-facing, upright, steady, 0.8 s hold, signature 11111. Record typing, resting and talking sessions in both lighting conditions, and require zero confirmations.

### Pitfall 5: Thumb_Up versus Thumb_Down
**How to avoid:** do not trust the label alone. Thumb direction relative to the thumb MCP and the wrist is the check (Pattern 2). A hand turning from up to down passes through unlabelled poses and the tracker requires a fresh hold for the new id.

### Pitfall 6: Recorder conditions differ from product conditions
**What goes wrong:** the product captures about 320x240 at 15 fps [CITED: STACK.md camera-capture row]. A recorder at 1080p, or a 3070x1930 photo, gives cleaner landmarks and hit rates that will not transfer. The owner's photos are about 3000 px wide.
**How to avoid:** the recorder requests `{width:{ideal:320}, height:{ideal:240}, frameRate:{ideal:15}}` and uses `delegate:"CPU"` and `numHands:2`, the same options as the product. Photos are downscaled to about 320 px wide (aspect preserved) on a canvas before IMAGE-mode recognition. The canvas is never exported.

### Pitfall 7: Off-frame landmarks and empty gesture arrays
**What goes wrong:** wrist or fingers outside 0..1 (the owner's poses), and `gestures[i]` empty when a score threshold filters the result, which throws on `[0]`.
**How to avoid:** never clamp; read `gestures[i]?.[0]`; the quality gate only requires fingertips and knuckles in frame. That landmarks can fall outside 0..1 is [ASSUMED]; the official page documents only 0..1 normalisation.

### Pitfall 8: Committing something identifying
**How to avoid:** fixtures are numeric arrays only (schema in the Validation section). A privacy test lists tracked files and fails on image/video extensions anywhere, on any fixture string value longer than 64 characters or matching base64/data-URI patterns, and on `toDataURL`, `toBlob`, `MediaRecorder` or `canvas.captureStream` anywhere under `src/promptengine/signals/gestures` or `tools/gesture-recorder`. `Hand signles/` stays in `.gitignore`. The converted owner numbers are low-resolution hand geometry; the roadmap explicitly allows committing them.

### Pitfall 9: Synthetic tests prove code paths, not thresholds
**What goes wrong:** thresholds tuned on the same synthetic generator that the tests use give a circular green result.
**How to avoid:** synthetic fixtures test logic and boundaries. Threshold acceptance comes only from the owner's recorded sessions. The eval report must state which fixture set each number came from.

### Pitfall 10: Handedness read from a mirrored feed
**How to avoid:** Phase 3 feeds un-mirrored frames. The recorder must also feed un-mirrored frames and mirror only the on-screen preview (`transform: scaleX(-1)` on the element, never on the pixels given to the model).

## Code Examples

### Dwell tracker core
```typescript
// Own design (Pattern 3). tNow in ms, from the capture loop's clock.
export function stepTracker(s: State, cand: {id:string;score:number}|null, tNow: number, hold: (id:string)=>number): {state: State; out: {id:string;score:number}|null} {
  if (cand && s.id === cand.id) { s = {...s, lastSeen: tNow, sum: s.sum + cand.score, n: s.n + 1}; }
  else if (cand && (!s.id || tNow - s.lastSeen > GRACE_MS)) { s = {id: cand.id, since: tNow, lastSeen: tNow, sum: cand.score, n: 1, confirmed: false}; }
  else if (!cand && s.id && tNow - s.lastSeen > EXIT_MS) { s = EMPTY; }
  if (s.id && !s.confirmed && tNow - s.since >= hold(s.id)) s = {...s, confirmed: true};
  return { state: s, out: s.confirmed ? { id: s.id!, score: s.sum / s.n } : null };
}
// shortcut: a different candidate arriving inside the grace window of the previous id is ignored until grace expires; upgrade if replay tests show a stuck id.
```

### Synthetic fixture generator (test support, sketch)
```typescript
// test/fixtures/gestures/synth.ts. Seeded, deterministic. Finger = 3 segments bent by curl (0..1) in the finger/camera-axis plane,
// orthographically projected (this reproduces the foreshortening that real curled fingers show). Verified approach in the scratchpad prototype this session.
export function makeHand(spec: {thumb:number; thumbAngle:number; index:number; middle:number; ring:number; pinky:number}, opt: {roll?:number; noise?:number; mirror?:boolean; seed:number}): {x:number;y:number;z:number}[]
// specs for: victory, L, ok, call_me, palm, thumb_up, thumb_down, fist, pointing_up, ilove_you, flat_rest
```

### Per-session fixture format (numbers only)
```json
{ "schema": 1, "kind": "gesture-session", "label": "ok", "light": "backlit", "aspect": 1.333, "hz": 15,
  "frames": [ { "t": 0, "hands": [ { "lm": [0.512, 0.903, -0.0, "...63 numbers..."], "h": "R", "hs": 0.97, "c": "None", "cs": 0.61 } ] } ] }
```
Image landmarks only (3 decimals), plus the recorded canned label and score so the replay needs no MediaPipe. World landmarks are not stored. Cap sessions at about 150 frames (about 115 KB). `label` is a gesture id or one of `rest`, `typing`, `talking`, `fist`, `pointing_up`, `ilove_you`, `none`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| MediaPipe Model Maker custom `.task` | In-app landmark k-NN | Model Maker declared deprecated by a maintainer 2026-06-25 (issue #5214) | No Python or TensorFlow in the app [CITED: topic 07] |
| `fingerpose` rules on TFJS Handpose | Own curl/angle rules on `tasks-vision` landmarks | fingerpose last push 2023 | Copy the idea, not the package |
| Gesture Recognizer returns single label | Result has `landmarks`, `worldLandmarks`, `handedness`, `gestures` in parallel arrays; `handednesses` is deprecated, use `handedness` | 1.5.0 d.ts | Read `handedness` [VERIFIED: vision.d.ts:1043-1050] |

**Deprecated/outdated:** `handednesses` field (use `handedness`); kinivi's Keras-trained MLP (we do not train).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Starting thresholds: curl extended above 1.6, curled below 1.2; L thumb-index angle 55-125 degrees; OK tip gap below 0.3; thumbs 40 degrees from vertical | Pattern 2 | Mis-tuned hit and false-fire rates. Mitigation: first plan tunes on owner samples |
| A2 | Hold times 400/500/450/400/800/700/600 ms (Swarm, L, OK, Thumb_Up, Open_Palm, call-me, Thumb_Down); grace 150 ms, exit 250 ms | Patterns 2, 3 | Gestures too slow or too trigger-happy. Owner confirms feel in the recorder live readout |
| A3 | k-NN tau 0.45, ratio 0.8, few-sample tau x 1.25, cross-confusion margin 1.3 | Pattern 4, 5 | From a crude synthetic hand, not real data. Re-derive on recorded sessions |
| A4 | Global guards: hand scale at least 0.08, hand top above 0.6 of frame, speed limits | Pattern 2 | Rejects real poses or admits resting hands |
| A5 | Palm-facing sign convention (`cross > 0` for Right hand palm to camera) | Pattern 2 | Open_Palm never or always fires. Verified only by fixtures |
| A6 | Landmarks (wrist, fingertips) can fall outside 0..1 for partly out-of-frame hands | Pitfall 7 | Quality gate too strict or too loose |
| A7 | Rotation normalisation by wrist to middle MCP is acceptable for L/OK/call-me and for taught gestures (orientation-only gestures lost) | Pitfall 2 | A user cannot teach "thumb sideways" versus "thumb up". Thumbs stay on built-ins |
| A8 | Owner's narrow "two fingers up" may be labelled Pointing_Up or None by the canned classifier | Pattern 2 | Swarm hit rate low until the label requirement is relaxed |
| A9 | Backlit footage lowers hand-detection and label quality, so `minHandDetectionConfidence` (default 0.5) may need lowering | Early spike | Unknown until recorded |
| A10 | Emitted ids: canned labels verbatim (`Victory`, `Thumb_Up`, `Open_Palm`, `Thumb_Down`), `gesture:l`, `gesture:ok`, `gesture:call_me`, user `gesture:<slug>`. Phase 1's default `gestureMap` must use the same ids | Open Question 1 | Engine never sees a gesture. Cheap to fix in Phase 1, expensive in Phase 9 |
| A11 | Proposed acceptance targets: hit rate at least 90% per gesture in normal light and at least 80% backlit; zero confirmations across all resting, typing and talking sessions. The roadmap only says "measured ... written down" | Validation | Owner may want different targets |

## Open Questions

1. **Confirmed or raw gesture in `FrameFeatures.gesture`; and the id vocabulary.**
   - What we know: K1 says `gesture: null | { id: string; score: number }` with ids like `"Thumb_Up"` and `"gesture:swarm"`. The roadmap gives Phase 4 the hold gate. Phase 5 separately says "a signal must persist to count".
   - Unclear: whether Phase 5 also applies its own persistence to a gesture that is already held.
   - Recommendation: Phase 4 emits only confirmed gestures (hold satisfied), carrying the score. Add the ids in A10 to Phase 1's `gestureMap` defaults, and have Phase 5 treat a non-null gesture as already persistent. The teacher's `recognized` field (K6) can carry the raw candidate for the live meter, which needs no contract change.
2. **Does the owner's narrow two-fingers-up pose get the Victory label?** Only recorded samples answer it. Plan the label-optional fallback now.
3. **Which gesture, if any, is unreliable backlit?** Roadmap fallback is the owner's choice of backup (ILoveYou or Pointing_Up), which needs its own guards. Not researched in depth.
4. **Who owns `THIRD_PARTY_NOTICES` credit for the kinivi technique?** We write our own code, so no notice is strictly required. Optional one-line seam PR to Phase 1's file.
5. **Where does the recorder get the `.task` model?** `scripts/download-mediapipe.js` is Phase 3's and may not exist yet. Fallback: the recorder README `curl`s the same Google-bucket URL that STACK.md lists (HTTP 200 per STACK.md) into the gitignored `tools/gesture-recorder/local/`.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | tests, recorder server | yes | 22.23.4 locally (project `.nvmrc` is 24) | none needed |
| Native TS in node | quick local test runs | yes | `process.features.typescript` is `strip`; `node --test "test/**/*.test.ts"` ran a TS test | tsx (fork standard, needed for extensionless imports) |
| tsx | tests | not yet (no `package.json` in this checkout; Phase 1 imports the fork) | 4.23.16 on npm | wait for Phase 1; pure files can be written now |
| `@mediapipe/tasks-vision` | recorder only | after Phase 1 | 1.5.0 | none |
| Google Chrome | recorder (camera and photo import on localhost) | yes | installed | Safari |
| Webcam on the owner's Mac | owner sample recording | owner action | none | none (owner step) |
| Python `mediapipe` | not needed | no | Python 3.9.6, no mediapipe | not used; the JS recorder uses the product's runtime |
| `gesture_recognizer.task` | recorder | download once | about 8.4 MB (STACK.md, not re-measured) | none |

**Missing dependencies with no fallback:** none for planning. Code can start against `contracts.ts` once merged.
**Missing with fallback:** tsx until Phase 1 lands.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` with tsx (fork standard; STACK.md says do not add vitest or jest) |
| Config file | none. Test glob comes from Phase 1 (`test/**/*.test.{js,ts}`, or two patterns if brace expansion fails) |
| Quick run command | `node --import tsx --test "test/promptengine/gestures/**/*.test.ts"` |
| Full suite command | `npm test` (Phase 1 glob) |
| Eval report | `node --import tsx tools/gesture-recorder/eval.ts` writes the per-gesture hit and false-fire table (rows = true class, columns = confirmed class or none) |

The quoted-glob form ran a TS test on Node 22.23.4 this session [VERIFIED: local run].

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| GEST-01 | Victory, L and OK each confirm on synthetic poses with roll up to 30 degrees, noise, either hand, both aspects; confirm on the three owner-photo vectors | unit | `... --test "test/promptengine/gestures/rules.test.ts"` | Wave 0 |
| GEST-01 | Owner sessions: per-gesture hit rate and false fires, normal and backlit | eval | `node --import tsx tools/gesture-recorder/eval.ts` | Wave 0, data from owner |
| GEST-06 | Open_Palm needs palm facing, upright, steady, not low; Thumb_Down not Thumb_Up by orientation; call-me versus ILoveYou and Thumb_Up with half-curled pinky | unit | `... rules.test.ts` | Wave 0 |
| GEST-07 | Dwell tracker: hold per gesture, grace window, exit hysteresis, switching needs a new hold, irregular frame rate | unit (timeline) | `... tracker.test.ts` | Wave 0 |
| GEST-07 | Resting, low-in-frame, typing, talking sessions confirm nothing | confusion | `... confusion.test.ts` | Wave 0 (synthetic), owner data later |
| GEST-02 | Taught gesture from 20-30 frames is recognised; quality gate rejects too few, cut-off, shaky, near-duplicate samples | unit | `... teach.test.ts knn.test.ts` | Wave 0 |
| GEST-02 | Adding a new gesture leaves every existing fixture result unchanged | property/confusion | `... library.test.ts` | Wave 0 |
| GEST-03 | Single-vector template (photo) matches jittered, rotated, mirrored versions and rejects negatives | unit | `... knn.test.ts` | Wave 0 |
| GEST-05 | `parseLibraryFile` rejects bad version, wrong vector length, NaN, out-of-range, oversize, bad ids, `__proto__` keys; export/import round-trip is lossless to 4 decimals | unit | `... library.test.ts` | Wave 0 |
| GEST-05 | Repo has no image/video files; fixtures are numeric-only; no frame-export APIs in owned folders | privacy | `... privacy.test.ts` | Wave 0 |
| (all) | `toVector`: wrist at 0,0, max abs 1, length 42, aspect-invariant, roll-invariant, mirror via x-flip | unit | `... normalize.test.ts` | Wave 0 |

Confusion test design: classes are the seven positives plus negatives (`rest`, `typing`, `talking`, `fist`, `pointing_up`, `ilove_you`, `none`). Each fixture is run through the full recogniser (guards, rules, k-NN, tracker) and scored as "confirmed id at any time in the session" for positives (hit) and "any confirmation" for negatives (false fire). Output the matrix and fail on any off-diagonal confirmation in the synthetic set. Synthetic sets use seeds, so failures reproduce.

### Sampling Rate
- **Per task commit:** the quick command (under 30 s, pure TS).
- **Per wave merge:** full suite plus the eval report on whatever owner sessions exist.
- **Phase gate:** full suite green, eval report written to `.planning/phases/04-gestures/` with per-gesture hit and false-fire rates (normal and backlit), before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `test/fixtures/gestures/synth.ts`: seeded generator and spec table (covers GEST-01/06/07/02/03)
- [ ] `test/fixtures/gestures/SCHEMA.md` and `owner-photos.json`: the three photo-derived landmark sets (numbers only; produced by the recorder from `Hand signles/`)
- [ ] `test/promptengine/gestures/*.test.ts` files listed above
- [ ] `tools/gesture-recorder/`: static page, `serve.mjs` (about 15 lines on `node:http`, serves `.wasm` as `application/wasm`), `eval.ts`
- [ ] `.gitignore` additions: `tools/gesture-recorder/local/` (model file, wasm copy)
- [ ] Owner action: record sessions for each of the six gestures plus thumbs-up, and resting, typing and talking hands, in normal and backlit light (roadmap's owner step)
- [ ] Framework install: none beyond Phase 1's tsx

## Security Domain

`security_enforcement` is enabled (absent means enabled) and `security_asvs_level` is 1 in `.planning/config.json`.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | no accounts |
| V3 Session Management | no | none |
| V4 Access Control | no | single local user |
| V5 Input Validation | yes | Strict schema validation of the imported library file (size, counts, vector length and range, id regex, copy known fields only). Labels render as text only (no `dangerouslySetInnerHTML` in Phase 7). Plain TS, no library |
| V6 Cryptography | no | none |
| V8 Data Protection | yes (privacy, not compliance) | Numbers-only storage; privacy test; no landmark logging at info level; recorder never exports pixels |
| V14 Configuration | yes | `tools/` excluded from the packaged app (Phase 2 owns `electron-builder*.json`; add a test or seam note that the `files` list does not include `tools/`); recorder server binds to 127.0.0.1 only |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Malicious or corrupt imported library file (oversize, NaN, `__proto__`, huge arrays) | Tampering / DoS | `parseLibraryFile` limits above; reject and keep the old library |
| Library with thousands of vectors slows every frame | DoS | Total vector cap (about 2000) |
| A photo or frame accidentally committed | Information disclosure | Privacy test, `.gitignore`, fixture schema allow-list, no export APIs |
| Recorder dev server reachable from the network | Information disclosure | Bind to 127.0.0.1, serve only `tools/gesture-recorder/` and `node_modules/@mediapipe/tasks-vision/wasm`, no directory listing, path-traversal check |
| A taught gesture too close to an existing one causes misfires | (reliability) | `validateAdd` margin check and warning |

## Sources

### Primary (HIGH confidence)
- `@mediapipe/tasks-vision@1.5.0` package contents (`npm pack`, `vision.d.ts` lines 898-1057 and `Category`, `NormalizedLandmark`, `Landmark`, `ClassifierOptions`): result shape, `createFromOptions`, `recognize` (IMAGE) and `recognizeForVideo` (VIDEO), options, handedness note.
- npm registry: `@mediapipe/tasks-vision` 1.5.0 (Apache-2.0, created 2022-11-14, Google maintainers); tsx 4.23.16.
- `gsd_run query package-legitimacy check`: SUS verdict (`too-new`, `no-repository`) for `@mediapipe/tasks-vision`.
- kinivi/hand-gesture-recognition-mediapipe `app.py` lines 215-255 (read raw this session), 824 stars, Apache-2.0, last push 2024-07-16 (GitHub API). Kazuhito00 original 780 stars, Apache-2.0, last push 2023-04-05.
- Local run: Node 22.23.4 `node --test` with a quoted glob on a TS file passes.
- Project files read this session: `ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, `ARCHITECTURE.md` (contracts K1-K6, seams, structure), `PITFALLS.md`, `STACK.md`, topics 07, 08, 24, `.planning/config.json`, `.gitignore`.

### Secondary (MEDIUM confidence)
- https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker: landmark index list; world landmarks "in real-world meters, with the origin at the hand's geometric center"; handedness semantics.
- https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer/web_js: `createFromOptions` example, `numHands` default 1, IMAGE versus VIDEO, timestamps, `gestures[0][0].categoryName`, "None" when nothing is recognised.
- https://huggingface.co/litert-community/MediaPipe-GestureRecognizer: classifier uses landmark geometry (image landmarks, handedness, world landmarks, 128-d embedding), 8 classes, only aggregate fairness F1 (93.9-95.5%), single-hand static gestures only, Apache-2.0.
- GitHub repository search (`gh api`), 2026-12-20: the only widely-starred landmark-classification repos are kinivi (824) and Kazuhito00 (780), both Apache-2.0; also `kinivi/tello-gesture-control` (345, Apache-2.0) and `RylanBot/awesome-hands-control` (353, MIT). Viral-Doshi (887) is GPL-3.0: read-only, not used. Neither kinivi repo reports accuracy figures or reject thresholds in its README.

### Tertiary (LOW confidence)
- Synthetic prototype in the session scratchpad (crude orthographic hand model): all distances, rotation sensitivity, aspect error and starting thresholds. Illustrative only; real data must replace them.
- Photo viewing of the three reference poses: hand scale, position and wrist off-frame observations. Not described further (the photos contain the owner's face).
- Palm-facing sign convention: derived by geometry, unverified.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. No new dependency, tools verified.
- Architecture: MEDIUM. Normalisation and k-NN technique verified; rule thresholds and the interface choices (Open Question 1) are mine.
- Pitfalls: MEDIUM. Aspect, rotation and off-frame effects are shown by reasoning plus a synthetic prototype; MediaPipe's own confusions are not published.

**Research date:** 2026-12-20
**Valid until:** 2027-01-19 (30 days). Re-check if `@mediapipe/tasks-vision` moves past 1.5.0 or Phase 1 changes K1/K5/K6.

## Project Constraints (from CLAUDE.md)

- Fully local. No cloud, accounts or telemetry. Camera only while recording. No image or video is ever stored or sent, only numbers.
- Never name an emotion anywhere (UI strings, signal names, logs). Gesture labels and ids here are neutral (`gesture:l`, `Victory`).
- Liberal detection: modes fire often, one sensitivity slider. Note that gesture hold gates are the exception the roadmap sets (a gesture counts only when held steadily); sensitivity must not shorten holds below the minimums in Pattern 2 without owner sign-off.
- Mac and Windows. No Linux.
- Ponytail on all code: smallest change that fully works, no new dependency, no speculative options.
- GSD workflow for edits; research before building; PR-only delivery; low coupling between phases.
- The folder name ends with a space: always quote paths. The GSD commit tool fails here, use plain `git`.
- Never commit `Hand signles/` or any camera frame. The repo is public.
- Do not use OpenWhispr's `openwhispr-text-edit-*` models (not relevant to this phase).
- No regulatory or compliance work (owner decision).
