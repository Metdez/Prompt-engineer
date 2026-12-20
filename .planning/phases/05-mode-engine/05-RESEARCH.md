# Phase 5: Mode Engine - Research

**Researched:** 2026-12-20
**Domain:** Pure-TypeScript rule-based fusion of per-recording signal timelines into at most one mode (no ML, no I/O, no Electron)
**Confidence:** MEDIUM (algorithm design and its structural properties are verified by prototype runs this session; every numeric threshold is a starting point that Phase 10 tunes on real recordings)

<user_constraints>
## User Constraints (from CONTEXT.md)

No `05-CONTEXT.md` exists (`.planning/phases/05-mode-engine/` was empty when research started; `/gsd-discuss-phase` has not run). Nothing is copied from CONTEXT.md. The locked inputs for this phase come from REQUIREMENTS.md, ROADMAP.md and `CLAUDE.md`, treated as locked:

### Locked Decisions (verbatim from the sources above)
- ROADMAP Phase 5 goal: "From one recording's signal numbers, the engine picks at most one mode (or none) by the owner's rules, liberal but not random, reading the mode list as data."
- ROADMAP Path Ownership, row 5: "Mode engine | `src/promptengine/engine/**`, `test/promptengine/engine/**`". Row 10 gives "Engine default thresholds (taken over from Phase 5)" to Phase 10.
- ROADMAP Early spikes: "None. This is pure code on synthetic fixtures; tuning on real recordings happens in Phase 10."
- ROADMAP Coupling Rule 1: "`src/promptengine/contracts.ts` (K1-K6 plus the mode list) may only gain new optional fields or new data entries."
- ROADMAP Coupling Rule 4: "No live cross-phase wiring before Phase 9. Wave-2 phases test against contract fakes and JSON fixtures."
- ROADMAP Coupling Rule 7: "Numbers only. ... Pasted text, UI strings and stored history never name an emotion."
- CLAUDE.md product rules: "Never name an emotion or describe the user's state in pasted text", "Liberal detection. Modes should fire often; one sensitivity slider tunes it.", "A hand gesture always wins. On a near-tie, Research first beats Swarm. A gesture counts only when held steadily."
- CLAUDE.md: Ponytail on all code (smallest change that fully works); test runner stays `node:test` via `node --import tsx --test` (STACK: "Keep. Do not add vitest/jest."); pull requests only; never commit camera frames or photos.
- ROADMAP Phase 5 success criteria 1-5 (quoted in the Validation section).

### Claude's Discretion
Everything not locked above: signal definitions, scoring shape, weights, thresholds, trace format, fixture design, file layout inside `src/promptengine/engine/`.

### Deferred Ideas (OUT OF SCOPE)
- Real-recording tuning and the "well under 60%" fire-rate check (Phase 10, MODE-05).
- Turning modes on/off in settings, history, toast, pill (Phases 7 and 9). The engine only honours `EngineConfig.disabled`.
- Filler-word counting (needs the transcript, which K1 does not carry; STT drops fillers anyway per topic 09).
- Gesture recognition, hold timing inside the capture loop, k-NN (Phase 4). Landmark extraction, loudness baseline, VAD (Phase 3).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MODE-01 | Swarm fires on a loud voice, a lot of motion, a frown, or the two-fingers-up gesture | Signals `loudness_p90`, `loudness_burst`, `hand_speed`, `frame_motion`, `brow_down` + gesture map; weights in Scoring Design |
| MODE-02 | Research first fires on a furrowed brow, a head tilt, long pauses, or the "L" gesture | Signals `brow_inner_up`, `brow_asym`, `head_roll`, `pause_max` + gesture map; the brow ownership decision is in Open Question 1 |
| MODE-03 | Keep going fires on a smile, a nod, a thumbs-up, or the OK gesture | Signals `mouth_corner_up` (speech-discounted), `head_nod` (zigzag amplitude) + gesture map |
| MODE-04 | At most one mode per recording; a gesture always wins; near-tie Research first beats Swarm | Selection algorithm (gesture stage, contender margin, `priority` list); property tests P1, P5 |
| MODE-06 | Modes do not fire at random: a signal must persist, cannot re-fire immediately, ordinary talking movement is discounted | `sustainedPeak` aggregator (persistence), speech discount, per-recording single decision, live-leader hold helper, optional cross-recording cooldown (Open Question 3) |
| MODE-07 | Swarm and Research first still fire from voice signals when the camera is off | Audio-only signals (`loudness_p90`, `loudness_burst`, `pause_max`) work with `face`/`gesture` null; strong-signal OR rule; test P2 |
| MODE-09 | Plan first fires on an open palm held toward the camera; gesture only | Mode has no evidence rule, only a `gestureMap` entry; property test P6 |
| MODE-10 | Grill me fires on "call me"; gesture only | Same as MODE-09 |
| MODE-11 | Review it fires on thumbs-down; gesture only | Same as MODE-09 |
</phase_requirements>

## Summary

The engine is a pure function `decide(timeline, cfg) -> ModeDecision`, run once at key release (and, through a small helper, on the partial timeline every ~500 ms for the pill). It has three stages: (1) a **gesture stage** that returns immediately if a mapped, enabled gesture was held; (2) a **scoring stage** that turns the timeline into about twelve neutral-named signals, maps each to `u` in [0,1] with a clamp-linear function whose bounds scale with one number `k = 1.5 - sensitivity`, and sums weighted `u` per mode; (3) a **selection stage** (fire if score >= `0.45*k` or any signal is strong, then pick among contenders within 0.15 of the top using a `priority` list that puts `research` before `swarm`). Plan first, Grill me and Review it have no evidence rule at all, so they can only come from the gesture stage; that structure, not a special case, is what makes MODE-09/10/11 hold.

Two design decisions make the success criteria cheap to prove. First, **structure extraction never depends on sensitivity**: percentiles, "sustained peak" windows, the nod zigzag and the pause finder are computed once from the data; sensitivity only enters in the `u()` bounds (and in the gesture hold length). That makes "per-mode score and candidate set are monotone in sensitivity" true by construction, and I confirmed it with a 20,000-case randomised run. Second, **persistence is a measurement, not a state machine**: each continuous signal is aggregated as "the highest value held for at least H ms", so a transient cannot count and flicker around a threshold cannot double-fire. Hysteresis proper is only needed where there are events (nod half-swings, which use a fixed reversal gate) and in the live pill preview (a leader-hold helper).

One consequence the planner must write into the property test: "raising sensitivity never makes any mode less likely" can only be asserted on per-mode **scores and candidate eligibility**, not on the final winner. Raising sensitivity can make a higher-priority mode newly eligible and take the win from a lower one (about 10% of random pairs in my run). The non-`none` outcome is monotone; the identity of the winner is not.

**Primary recommendation:** Build `engine/` as five small pure files (`signals.ts`, `aggregate.ts`, `decide.ts`, `defaults.ts`, `live.ts`) driven by a data table `RULES` plus `SIGNALS`; thresholds live only in `defaults.ts`; `createDecide(rules)` is the data-driven entry point so a seventh mode is a table entry; return a full `DecisionTrace` from `explain()` and make `decide()` a one-line wrapper over it.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Signal extraction (blendshapes, pose, VAD, loudness z) | Dictation-panel renderer, `signals/capture` (Phase 3) | none | Impure, owns camera and mic; engine only reads K1 numbers |
| Mode decision from timeline | Dictation-panel renderer, `engine/` pure module | none | Same renderer as capture and prompt layer, no IPC needed (ARCHITECTURE §1.1); pure so it runs under `node:test` with no Electron |
| Gesture hold gating (first line) | `signals/gestures` (Phase 4) | `engine/` (second, cheap guard) | Phase 4 owns recognition and hold; engine re-checks a minimal hold because fixtures and K1 gestures are per-frame |
| Sensitivity, per-mode disable, gesture to mode map | Settings (`PESettings`, Phase 1/7) | `engine/` consumes via `EngineConfig` | Engine never reads storage; facade snapshots settings into `EngineConfig` |
| Live "armed" mode for the pill | Facade `index.ts` (Phase 9) | `engine/live.ts` helper | Facade owns the timer; engine supplies the pure leader-hold rule |
| Mode to prompt text | Prompt layer (Phase 6) | none | Engine returns an id; it never knows snippet text |
| Decision trace for tuning | `engine/` (`explain`) | Phase 10 near-miss log | Trace is in-memory, never stored in history (PITFALLS: "History stores text + mode only") |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| (no new runtime dependency) | n/a | Whole engine is plain TypeScript | CLAUDE.md Ponytail rule and STACK.md: nothing new for the engine; MediaPipe stays in `signals/capture` only |
| `node:test` + `node:assert/strict` | Node built-in (local `node --version` = v22.23.4; STACK lists Node 24 via `.nvmrc`) | Test runner | Fork already runs ~1,500 files on it [CITED: .planning/research/STACK.md "Test runner" row] |
| `tsx` | 4.23.16 | Runs `.ts` tests through `node --import tsx --test` | [VERIFIED: npm registry, `npm view tsx version` = 4.23.16, run this session]; already a fork devDependency per STACK.md, not new |
| TypeScript | ^6.0.2 (keep) | Types for `contracts.ts` consumers | STACK.md: keep 6.x [CITED: .planning/research/STACK.md] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Hand-written seeded PRNG (`mulberry32`, 5 lines) | n/a | Property tests and synthetic fixtures | Always; deterministic seeds, print the seed on failure |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Hand-rolled `forAll` + `mulberry32` | `fast-check` 5.0.1 [VERIFIED: npm registry, `npm view fast-check version`, run this session] | Adds shrinking, but adds a dependency for about 15 lines of helper; CLAUDE.md Ponytail says no dependency for a few lines. Not recommended. Not run through the package-legitimacy gate because it is not recommended. |
| Weighted-sum scoring | Small decision tree / hand-coded `if` cascade | Easier to read at first, but a seventh mode then needs code edits, and monotone-in-sensitivity is hard to guarantee |
| Learned fusion (the papers in topic 09) | Trained classifier | No labelled data; owner wants explainable "which signal tipped it"; rejected in topic 09 |

**Installation:** none. `npm install` is not part of this phase.

**Version verification:** `npm view tsx version` returned `4.23.16` and `npm view fast-check version` returned `5.0.1` on 2026-12-20. No package is added by this phase.

## Package Legitimacy Audit

This phase installs no external packages, so the Package Legitimacy Gate was not run. `tsx` is an existing fork devDependency; `fast-check` is listed only as a rejected alternative.

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 SignalTimeline (K1)                       EngineConfig (K2)
 {camera, durationMs, frames[]}            {sensitivity, gestureMap, disabled, priority}
        |                                          |
        v                                          v
 +----------------------------------------------------------------------------+
 | sanitize: drop non-finite/non-increasing t, drop warmup frames, cap length |
 | camera != "live" => treat face/gesture/handVel as null on every frame      |
 +--------------------------------+-------------------------------------------+
                                  |
              +-------------------+----------------------+
              v                                          v
   STAGE 1 gesture                               STAGE 2 signals (SIGNALS table)
   for each distinct gesture id                  per signal: series -> aggregate -> raw
   present in cfg.gestureMap whose               (quantile | sustainedPeak | nod | pause)
   mode is enabled:                                       |
     held span >= max(150, 300*k) ms ?                    v
     (score >= 0.5, dropouts <= 250 ms)           u = clamp01((raw - lo') / (hi' - lo'))
              |                                   lo' = max(lo*k, floor), hi' = max(hi*k, lo'+eps)
   any held? --yes--> mode = mapped mode          speech discount applied to mouth series
              |        via "gesture", conf 1.0             |
              no                                          v
              |                              STAGE 3 per-mode score from RULES (enabled modes only)
              +----------------------------> score = min(1, sum(w * u));  strong = any(u >= 0.9)
                                             candidate = score >= 0.45*k  OR  strong
                                                      |
                                                      v
                                             contenders = candidates with score >= top - 0.15
                                             winner = first of cfg.priority in contenders
                                             none when no candidate
                                                      |
                                                      v
                              explain() -> DecisionTrace --> decide() -> ModeDecision (K2)
                              (per-mode scores, per-signal raw/u/contribution, tie-break, near-misses)
```

### Recommended Project Structure

```
src/promptengine/engine/          # Phase 5 owns this folder only
├── decide.ts      # createDecide(rules), explain(), decide = createDecide(DEFAULT_RULES).decide
├── signals.ts     # SIGNALS table: id -> { needs, series(frame), agg, lo, hi, floor, speechDiscount }
├── aggregate.ts   # quantile, sustainedPeak, nodAmplitude, longestPause, heldMs (all pure, time-based)
├── defaults.ts    # DEFAULT_RULES, DEFAULT_PRIORITY, kOf(), every numeric threshold. Phase 10 edits here only.
├── live.ts        # holdLeader(prev, next, switchMargin): 10-line pure rule for the pill's armed mode
└── index.ts       # re-exports; the facade (Phase 9) imports from here
test/promptengine/engine/
├── helpers/timeline.ts     # fixture builder + mulberry32 + forAll + freeze
├── fixtures/*.json         # K1 timelines, numbers only (generated once by gen-fixtures.ts, committed)
├── gen-fixtures.ts         # `node --import tsx test/promptengine/engine/gen-fixtures.ts` rewrites fixtures
├── modes.test.ts           # table tests per mode (fixture -> expected mode)
├── gesture.test.ts         # win, hold, disabled, unmapped, gesture-only modes
├── properties.test.ts      # P1..P10 below
├── aggregate.test.ts       # sustainedPeak, nod, pause, held unit tests
├── trace.test.ts           # trace shape, neutral-name lexicon
└── extend.test.ts          # seventh mode as data
```

Pure modules use **relative imports only** (no `@/` alias) so `tsx` runs them with zero config [CITED: .planning/research/ARCHITECTURE.md §4]. Nothing in `engine/` imports React, Electron, `window`, `Date`, or `Math.random`.

### Pattern 1: Sensitivity touches only the `u()` bounds

**What:** `k = 1.5 - s` (s clamped to [0,1], so k in [0.5, 1.5]; default s = 0.6 gives k = 0.9). Every numeric table value is stated at k = 1. For each signal, `lo' = max(lo*k, floor)`, `hi' = max(hi*k, lo'+eps)`, `u = clamp01((raw - lo')/(hi' - lo'))`. Fire threshold is `0.45*k`. Aggregators never see `k`.

**When to use:** every continuous signal. **Why:** `u` is non-increasing in `lo'` and in `hi'`, and both are non-decreasing in `k`, so `u` is non-increasing in `k` (non-decreasing in sensitivity). The optional `floor` keeps the top of the slider from firing on ordinary talking (see Pitfall 2). [VERIFIED: prototype `proto-engine.mjs` check 1, 20,000 random cases including the floor; run this session]

```ts
// Source: prototype run this session (scratchpad, not project code); shape is the proposal
export const kOf = (s: number) => 1.5 - Math.min(1, Math.max(0, s));
export function uMap(x: number, lo: number, hi: number, k: number, floor = -Infinity): number {
  const l = Math.max(lo * k, floor), h = Math.max(hi * k, l + 1e-6);
  return Math.min(1, Math.max(0, (x - l) / (h - l)));
}
```

### Pattern 2: "Sustained peak" aggregator replaces hysteresis state machines

**What:** `sustainedPeak(ts, xs, holdMs, q)` returns the largest value `v` such that, in some window of `holdMs`, at least `1-q` of the frames were `>= v` (the rolling `q`-quantile, maximised over time), plus the window's `tStart/tEnd` for the trace. With `holdMs = 400, q = 0.25` a one-frame spike cannot count, one dropped frame does not break a real plateau, and 0.7/0.1 flicker scores only 0.1. Time-based (ms), so 10 Hz and 15 Hz timelines give the same answer. [VERIFIED: `primitives.mjs` self-checks, run this session]

**When to use:** brow, mouth, roll, hand speed, loudness burst. Use plain `quantile(p90)` for loudness (sustained fraction of speech) and `frame_motion`.

### Pattern 3: Nod = amplitude of 3 consecutive half-swings, fixed reversal gate

**What:** detrend pitch with a centred ~1.1 s moving average (offline, zero lag; replaces the EMA in topic 06 because we have the whole timeline); run a zigzag extractor with a **fixed** 3 deg reversal gate; a half-swing is a pair of consecutive extrema 150-600 ms apart; the nod's raw value is the largest `A` such that 3 consecutive qualifying half-swings, spanning <= 1.5 s, all have amplitude >= `A`. Then `u = uMap(A, 5, 10, k, floor 3.5)`. Because the gate is fixed and sensitivity only enters through `uMap`, the whole signal is monotone in sensitivity; scaling the gate with `k` is **not** monotone (a lower gate splits one 300 ms swing into sub-150 ms pieces that no longer qualify). Prototype results at 10 Hz, 200 trials: +/-6 deg nod gives raw 11.7 (p10 11.2, p90 12.4); +/-4 deg nod gives 7.8; talking bob of +/-1.5 deg gives 0.0; still plus noise gives 0.0. [VERIFIED on synthetic data only: `proto3.mjs`, `primitives.mjs`, run this session] Real heads have not been tested.

### Pattern 4: Pauses from `speaking` only

`pause_max` = longest silent run strictly between the first and last `speaking` frame, with speech blips shorter than 150 ms bridged into the silence, so leading and trailing silence never counts and VAD flicker does not split a pause. `u = uMap(pause_s, 1.2, 3.0, k, floor 1.0)` (R09 numbers). Works with the camera off (MODE-07). [VERIFIED: self-check returns 2100 ms for a 1.4 s + 1-frame blip + 0.6 s gap; 0 for all-silent and for edge-only silence]

### Pattern 5: Gesture stage first, by data

For every distinct `frame.gesture.id` that is an own key of `cfg.gestureMap` (use `Object.hasOwn`, never `map[id]`), with an enabled, non-`"none"` target mode: `held = longest span with score >= 0.5`, dropouts up to 250 ms bridged (a single missed frame at 10 Hz is a 200 ms gap; a 150 ms bridge failed my own test). It counts if `held >= max(150, 300*k)` ms (default k 0.9 gives 270 ms). Winner = longest held span, then latest end, then id order, so the result is deterministic. Unmapped labels (`None`, `Closed_Fist`, `Pointing_Up`, `ILoveYou`) are ignored. Returns `{mode, confidence: 1, evidence:[{signal:"gesture:<id>", value: heldMs, u: 1, ...}]}`. Raising sensitivity only shortens the hold, so it is monotone.

### Pattern 6: Data-driven mode table

```ts
// Proposal. SignalId strings are neutral names; ModeId comes from Phase 1's contracts.ts (see Open Question 4).
export interface SignalDef {
  needs: "audio" | "face" | "hand" | "motion";          // which input must exist, else u = 0 and trace says "skipped"
  agg: { kind: "quantile"; p: number }
     | { kind: "sustainedPeak"; holdMs: number; q: number }
     | { kind: "nod" } | { kind: "pause" };
  lo: number; hi: number; floor?: number;                // values at k = 1
  speechDiscount?: number;                               // multiply series by this on frames where speaking is true
}
export interface ModeRule {
  evidence: { signal: string; weight: number }[];       // empty or absent = gesture-only mode
  fireAt?: number;                                       // default 0.45 (times k)
  strongAt?: number;                                     // default 0.9
}
export interface Rules {
  signals: Record<string, SignalDef>;
  modes: Record<string /* ModeId */, ModeRule>;
  margin: number;                                        // near-tie window, default 0.15
}
export const createDecide = (rules: Rules): { decide: DecideMode; explain: (tl, cfg) => DecisionTrace } => { /* ... */ };
export const { decide, explain } = createDecide(DEFAULT_RULES);
```

A seventh **gesture** mode needs zero engine edits: a `gestureMap` entry plus (in Phase 1's data list) the mode entry; `ModeRule` can be absent. A seventh **multi-signal** mode is one `modes` entry that references existing `signals` (data only). A brand-new *signal* is the only thing that needs code, and the success criterion does not ask for that. `decide(tl, cfg)` must stay assignable to K2's `DecideMode`; extra parameters would only be optional.

### Pattern 7: Live leader hold (for the pill, UI-03)

The facade runs `decide` on the timeline-so-far every ~500 ms. Without a hold, the armed chip flickers whenever two scores cross. Provide `holdLeader(prev, next, switchMargin = 0.2)`: keep `prev` unless `next` is a gesture result, or `next.confidence >= prev.confidence + switchMargin`, or `prev` fell to none and `next` is a candidate (R09: "only switches if another beats it by 0.2"). Ten lines, pure, tested; Phase 9 calls it. The final decision at release does **not** use it.

### Anti-Patterns to Avoid
- **Scaling the structure by sensitivity** (zigzag gate, window lengths, bridge lengths): breaks monotonicity. Scale only `uMap` bounds, the fire threshold and the gesture hold.
- **Non-monotone `u`** (a "bump" that rewards a mid-range value): any `u` that decreases as the raw value rises breaks the sensitivity property. Keep every signal non-decreasing in its raw value.
- **Sharing one signal between two modes' ranges** (for example `brow_down` in both Swarm and Research): a hard frown then scores both, the near-tie rule hands it to Research, and "frown -> Swarm" never fires. Give each signal one owner (Open Question 1).
- **Frame-count durations**: capture rate varies (10 Hz face, 15 Hz hand, jitter). Use `t` in ms everywhere.
- **Absolute loudness thresholds**: use `loudnessZ` only (K1 already normalises per user and device).
- **Emotion-flavoured names anywhere** (signal ids, trace keys, test names, fixture file names): use `brow_down`, `loudness_p90`, `pause_max`, `mouth_corner_up`.

## Scoring Design (starting numbers)

All values at k = 1. Default sensitivity 0.6 gives k = 0.9. Every number is `[ASSUMED]` unless a source is given; Phase 10 owns re-tuning.

| Signal id | Series (per frame) | Aggregate | lo | hi | floor | Owner mode, weight | Source / status |
|---|---|---|---|---|---|---|---|
| `loudness_p90` | `loudnessZ` where `speaking` | quantile p90, needs >= 6 speaking frames | 1.5 | 3.5 | 1.6 | swarm 0.40 | R09 numbers [CITED: topic 09 §1, §4]; floor is new (Pitfall 2) |
| `loudness_burst` | `loudnessZ` where `speaking` | sustainedPeak(300 ms, q 0) | 2.5 | 4.5 | 2.2 | swarm 0.25 | R09 "run of z > 2.5 for >= 300 ms" [CITED: topic 09 §1]; mapping `[ASSUMED]` |
| `hand_speed` | `handVel` (non-null) | sustainedPeak(300 ms, q 0.25) | 1.0 | 2.5 | 0.9 | swarm 0.20 | R09 table; default cut 1.5 for 300 ms [CITED: topic 09 §2, §4] |
| `frame_motion` | `motion` (camera live) | quantile p90 | 2 | 5 | 1.8 | swarm 0.15 | R09; low weight, fallback only [CITED: topic 09 §4] |
| `brow_down` | mean(`browDownLeft`,`browDownRight`) | sustainedPeak(400 ms, q 0.25) | 0.30 | 0.60 | 0.25 | swarm 0.35 | R09 [CITED: topic 09 §4]; R06 frown start `browDown>0.35` |
| `brow_inner_up` | `browInnerUp` | sustainedPeak(400 ms, q 0.25) | 0.30 | 0.60 | 0.25 | research 0.35 | R09/R06 [CITED: topic 09 §4, topic 06 §5] |
| `brow_asym` | abs(`browDownLeft` - `browDownRight`) | sustainedPeak(400 ms, q 0.25) | 0.10 | 0.30 | 0.08 | research 0.15 | R06 "asym>0.15" [CITED: topic 06 §5]; mapping `[ASSUMED]` |
| `head_roll` | abs(`roll` - baseline.roll), baseline default 0 | sustainedPeak(600 ms, q 0.25) | 10 | 22 | 8 | research 0.35 | R06: 12 deg for 600 ms; R09: 10 to 20 deg [CITED: topic 06 §7, topic 09 §4] |
| `pause_max` | `speaking` | longest internal silence (s) | 1.2 | 3.0 | 1.0 | research 0.40 | R09 [CITED: topic 09 §3] |
| `mouth_corner_up` | mean(`mouthSmileLeft`,`mouthSmileRight`) x discount | sustainedPeak(400 ms, q 0.25) | 0.30 | 0.60 | 0.25 | keep_going 0.40 | stack-chan 0.35 on / 0.20 off [CITED: topic 06 §5]; discount below |
| `head_nod` | `pitch` | nod amplitude (deg), 3 half-swings | 5 | 10 | 3.5 | keep_going 0.35 | R06: swing >= 8 deg, 150-600 ms, >= 2 reversals within 1.5 s [CITED: topic 06 §7]; mapping `[ASSUMED]` |

- **Speech discount** (talking guard, MODE-06): while `speaking` is true, multiply the series by `0.6` for `mouth_corner_up`. This is the only mouth signal in the default table (`mouthFrown*`, `jawOpen`, `noseSneer*` are left out on purpose; K1's `USED_BLENDSHAPES` still lists them for later). A raw 0.6 smile while talking counts as 0.36, a talking-only 0.1 to 0.3 counts as nothing. `[ASSUMED]`: 0.6 and the weights.
- **Face gating:** exclude a frame from face series when `abs(yaw) > 35` or `abs(pitch) > 25` (head turned or looking down; topic 08 §9). `[ASSUMED]` numbers. Not applied to `head_roll`/`head_nod` source angles other than the yaw gate.
- **Rules:** swarm = `loudness_p90 .40, loudness_burst .25, hand_speed .20, frame_motion .15, brow_down .35`; research = `brow_inner_up .35, brow_asym .15, head_roll .35, pause_max .40`; keep_going = `mouth_corner_up .40, head_nod .35`; plan_first, grill_me, review_it = no entry. Score = `min(1, sum(w * u))`.
- **Fire:** candidate if `score >= 0.45*k` **or** any contributing `u >= 0.9` ("strong", from R09). A single full-scale signal with weight 0.40 is below `0.45*k` at the default k (0.405), so a lone signal fires through the strong rule; combinations fire through the score. This is intended: the strong rule is the "liberal" path.
- **Selection:** `contenders = candidates with score >= top - 0.15`; winner = first id in `cfg.priority` among contenders; fallback priority `["research", "swarm", "keep_going"]` then id order. Rationale: Research (stop and look) is the safer error than Swarm (act without asking) [CITED: topic 09 "Why the order", ARCHITECTURE §8 row "R09: priority"].
- **Confidence** = winner's score (gesture = 1.0). **Evidence** = the winner's signals with contribution > 0, sorted by contribution then id.
- **Camera off / unavailable:** treat `face`, `gesture`, `handVel`, `motion` as null on every frame; their signals report `u = 0` with `skipped: "no_face" | "no_hand" | "no_camera"` in the trace. Voice-only max score for swarm is `0.40 + 0.25 = 0.65`, for research `0.40`; both fire through the strong rule (MODE-07).
- **Too little data:** fewer than 8 face frames, or fewer than 6 speaking frames, makes that family contribute 0. Empty or single-frame timelines return `none` without throwing.
- **Optional pose baseline:** the engine accepts an optional `cfg.baseline?: { roll?: number }` (additive field on `EngineConfig`). Default 0. Without it, a user whose camera is mounted 10 deg off level would trip `head_roll` permanently; Phase 3/9 can supply a per-user median.

### What "furrowed brow" and "frown" map to (Open Question 1)
R09 gave Swarm the **brow-down** blendshape and Research the **brow inner-up** blendshape. REQUIREMENTS uses "frown" for Swarm and "furrowed brow" for Research, which in plain English both mean lowered brows. The default table keeps the R09 split (one owner per signal) because the alternative breaks the near-tie rule (Anti-Patterns). Research also reads `brow_asym` (one brow lower, the puzzled look) to widen it. Because rules are data, Phase 10 can move `brow_down` to Research or split it into low and high bands without code changes.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Flicker and double-fire on analog signals | A per-signal state machine with enter/exit/cooldown timers | `sustainedPeak(hold, q)` aggregates plus one decision per recording | Threshold-free, monotone by construction, fewer states to test. Hysteresis is only needed in the live preview (`holdLeader`) and as the fixed nod reversal gate |
| Peak finding for nods | FFT, DTW, or an ML nod classifier | Zigzag extrema + half-swing duration + amplitude (about 25 lines) | 10 Hz data with 3 to 6 samples per half-swing; no model, deterministic, tested above |
| Per-user loudness scale | Absolute dBFS thresholds in the engine | `FrameFeatures.loudnessZ` from Phase 3 | Gain and distance move absolute scale by 20 to 30 dB [CITED: topic 09 §1] |
| Property-test framework | Adding `fast-check` | 15-line `forAll(n, seed, gen, prop)` over `mulberry32` | No dependency; failures print the seed |
| Gesture classification | Re-deriving gestures from landmarks | Read `frame.gesture.id` | Phase 4 owns it; engine treats ids as opaque keys |
| Emotion vocabulary guard | A separate lexicon file in `engine/` | A small test-local list, replaced by Phase 6's shared word-list when it exists | Phase 6 owns the output word-list test; engine only needs its own signal names clean |

**Key insight:** every "smart" mechanism here is a percentile or a max over a short window. Anything stateful across frames makes the property tests (determinism, monotone sensitivity, time-scale invariance) much harder to keep true.

## Common Pitfalls

### Pitfall 1: Proving the wrong monotonicity
**What goes wrong:** the property test asserts "if mode A wins at sensitivity s, A also wins at s2 > s". It fails about 10% of random pairs.
**Why it happens:** one decision per recording, so a newly eligible higher-priority mode takes the win. Measured: the final mode changed in 10.1% of 20,000 random signal sets while all per-mode scores and candidate sets stayed monotone. [VERIFIED: `proto-engine.mjs` check 5]
**How to avoid:** assert (a) each mode's score is non-decreasing, (b) the candidate set only grows, (c) "decision is not none" is preserved. Document in the test that "less likely" is defined on (a)-(c).
**Warning signs:** a property test that compares final modes across sensitivities.

### Pitfall 2: The top of the slider fires on ordinary talking
**What goes wrong:** with no floor, sensitivity 1.0 (k = 0.5) puts `loudness_p90`'s `lo` at 0.75, below the natural p90 of a unit-normal z (about 1.28), so normal speech alone fires Swarm.
**Why it happens:** p90 of speech-frame z-scores is positive by construction. Simulation of loud-only scoring on talking-only z with 40 speech frames: no floor fires on 33.9% of recordings at s = 1.0 (sd 1.0) and 76.9% (sd 1.3); with `floor = 1.6` it is 0.9% and 18.0%. At s <= 0.6 both are 0%. [VERIFIED: `proto2.mjs`, simulated data only, run this session]
**How to avoid:** a per-signal `floor` on the lower bound (in the table above). Add a regression test: synthetic talking-only corpus must produce a low fire rate at s = 0.6 and a bounded one at s = 1.0.
**Warning signs:** Swarm on a fixture with `loudnessZ ~ N(0,1)`.

### Pitfall 3: Reversal gate or window scaled with sensitivity
**What goes wrong:** the nod count drops as sensitivity rises in rare cases. **Why:** a lower gate splits one qualifying 300 ms swing into sub-150 ms pieces. **How to avoid:** fixed 3 deg gate, sensitivity only in `uMap`. **Warning signs:** a randomised monotone test failing on nod only.

### Pitfall 4: Head roll baseline
**What goes wrong:** a tilted camera or a seated lean reads as a permanent head tilt, so Research fires on every recording. **How to avoid:** floor 8 deg, optional `cfg.baseline.roll`, and a Phase 10 check on the owner's real roll distribution. **Warning signs:** `head_roll` raw value > 8 in the first second of every recording.

### Pitfall 5: Hand-resting and keyboard poses
**What goes wrong:** `Closed_Fist`/`Open_Palm` appear constantly while typing or holding the key [CITED: PITFALLS Pitfall 8]. **How to avoid:** the engine only acts on ids present in `gestureMap`; defaults must not map `Closed_Fist`. `Open_Palm` is mapped to Plan first, so Phase 4's palm-toward-camera and low-in-frame guards are what protect it. Engine adds the minimal hold and score floor. A fixture of a 200 ms `Open_Palm` must give none.

### Pitfall 6: Frame-rate and timestamp assumptions
**What goes wrong:** durations computed as `frames * 100 ms` misbehave at 15 Hz hand frames, dropped frames, or jitter. **How to avoid:** use `ts` only; sort-check `t` (drop non-increasing); a property test resamples the same signal at 10 and 15 Hz and requires the same decision.

### Pitfall 7: Prototype pollution through the gesture map
**What goes wrong:** `gestureMap["__proto__"]` or `"constructor"` returns a non-mode value. **How to avoid:** `Object.hasOwn(map, id)`, validate the target is a string and enabled, ignore `"none"`.

### Pitfall 8: Evidence strings leaking a state
**What goes wrong:** a convenience name such as `frustrated_brow` sneaks into a fixture or trace. **How to avoid:** a trace test that walks every string in `explain()` output and fails on an emotion lexicon (angry, annoyed, anxious, bored, confused, curious, excited, frustrated, happy, joy, mood, nervous, pleased, puzzled, sad, stressed, upset, emotion, feeling). "frown" and "smile" are facial actions named in the requirements and in MediaPipe blendshape names (`mouthSmileLeft`), so they are not in the lexicon; signal ids still use `brow_down` and `mouth_corner_up`.

## Code Examples

Verified by executing the JavaScript equivalents in the session scratchpad (`primitives.mjs` self-checks passed). The real files are TypeScript.

### Time-based sustained peak
```ts
// Source: prototype run this session (not project code)
export function sustainedPeak(ts: number[], xs: number[], holdMs: number, q: number) {
  let best: { raw: number; tStart: number; tEnd: number } | null = null;
  for (let i = 0; i < ts.length; i++) {
    const w: number[] = []; let j = i;
    while (j >= 0 && ts[i] - ts[j] < holdMs) { w.push(xs[j]); j--; }
    if (j < 0 && ts[i] - ts[0] < holdMs * 0.75) continue;          // window not filled yet
    const v = quantile(w, q)!;
    if (best === null || v > best.raw) best = { raw: v, tStart: ts[j + 1], tEnd: ts[i] };
  }
  return best ?? { raw: 0, tStart: 0, tEnd: 0 };
}
```

### Held gesture span (bridges up to 2 missed frames)
```ts
export function heldMs(ts: number[], ids: (string | null)[], scores: number[], id: string,
                       minScore = 0.5, bridgeMs = 250) {
  let best = 0, s: number | null = null, lastOk = 0;
  for (let i = 0; i < ts.length; i++) {
    if (ids[i] === id && scores[i] >= minScore) {
      if (s === null || ts[i] - lastOk > bridgeMs) s = ts[i];
      lastOk = ts[i]; best = Math.max(best, lastOk - s);
    }
  }
  return best;       // ms; compare with max(150, 300 * k)
}
```

### Selection
```ts
// candidates already filtered to enabled modes with (score >= fireAt*k || strong)
const top = Math.max(...cand.map(c => c.score));
const contenders = cand.filter(c => c.score >= top - rules.margin).map(c => c.mode);
const winner = priorityOrder(cfg.priority).find(m => contenders.includes(m)) ?? [...contenders].sort()[0];
```

### Seeded property helper and fixture builder (test side)
```ts
export const mulberry32 = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function forAll<T>(n: number, seed: number, gen: (r: () => number) => T, prop: (x: T) => void) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) { const x = gen(r); try { prop(x); } catch (e) { throw new Error(`seed=${seed} case=${i}: ${(e as Error).message}`); } }
}
// build({ camera, hz: 10, durationMs, segments: [{ from, to, set: { loudnessZ: 3.2, speaking: true, face: {...} } }], noise: seed })
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| R20 contract: `Mode` union with `keepGoing`, `evidence: string[]`, `loudness: 0..1` | K1/K2 in ARCHITECTURE §3.1: `keep_going`, structured `Evidence`, `loudnessZ`, `handVel`, `warmup`, `camera` | Reconciled in ARCHITECTURE §8 (2026-12-20) | Engine must use the reconciled shapes; Phase 1's `contracts.ts` is the final word |
| Frame-count debounce (3 to 6 frames) from prior art | Time-based sustained windows | This design | Works at 10 or 15 Hz |
| EMA baseline for nods (topic 06) | Centred moving-average detrend, offline | This design | No phase lag, because the whole timeline is available at release |

**Deprecated/outdated:** R20's `FrameFeatures` (`gesture.name`, `loudness 0..1`) and R09's mode id `"research"`-vs-`"keep"` spellings are superseded by `contracts.ts` once Phase 1 merges.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `contracts.ts` will match ARCHITECTURE §3.1 K1/K2 (field names `frames`, `loudnessZ`, `handVel`, `motion`, `speaking`, `headPose`, `gesture.id`, `gesture.score`, `EngineConfig.{sensitivity,gestureMap,disabled,priority}`). The file does not exist yet | Whole phase | Planner must re-check field names against the merged file; types are compile-checked so drift fails typecheck, not silently |
| A2 | Mode ids will be `swarm`, `research` (ARCHITECTURE) or `research_first` (the invocation prompt) plus `keep_going`, `plan_first`, `grill_me`, `review_it`; Phase 1 decides | Rules table, tests | Wrong id string = silent "unknown mode"; read ids from the contract, never hardcode outside `defaults.ts` |
| A3 | All numeric thresholds and weights in the Scoring Design table (except where a source is cited) | Scoring Design | Fires too often or too rarely; mitigated by Phase 10 tuning and the single-file `defaults.ts` |
| A4 | Normal speech has p90 of `loudnessZ` near 1.3 to 2 | Pitfall 2 | If real p90 is higher, `floor` must rise; if `loudnessZ` is not centred on speech frames, Swarm fires constantly |
| A5 | `loudnessZ` is computed over speech frames only, so non-speech frames carry 0 or noise | Signals | If Phase 3 emits z for silence too, `speaking` gating in the engine still protects it |
| A6 | `warmup` frames and `camera !== "live"` frames carry no usable face/gesture data | Sanitize | Phase 3 might emit stale face on `unavailable`; engine ignores it by design |
| A7 | Face gating at `abs(yaw) > 35` and `abs(pitch) > 25` | Scoring Design | Too strict drops real signals; too loose lets turned-head noise through |
| A8 | Phase 4 already gates gestures by hold time; the engine's extra `max(150, 300*k)` ms check is harmless | Pattern 5 | If Phase 4 emits only holds shorter than the engine's, gestures would never fire; confirm at Phase 9 wiring and keep the engine hold at or below Phase 4's shortest hold |
| A9 | `fast-check` is not wanted | Alternatives | Low |
| A10 | "Cannot re-fire immediately" in MODE-06 means within-recording dedupe and live-preview hold, not a cross-recording lockout | MODE-06 | If the owner meant a lockout between recordings, Open Question 3's optional hook must be implemented |

## Open Questions

1. **Does "furrowed brow" mean brow-down or brow inner-up?**
   - What we know: R09 gave Swarm `browDown`, Research `browInnerUp`; the owner's text says Swarm "frown", Research "furrowed brow".
   - What's unclear: whether a plain furrow (lowered brows) should go to Research.
   - Recommendation: ship the one-owner split in `defaults.ts`; ask the owner in Phase 10 with the near-miss log; it is a one-line data change.
2. **Landmarker confidence is not in K1.** Pitfalls say gate face signals at confidence >= 0.5 (R09/R08), but K1's `face` has only `blendshapes` and `headPose`.
   - Recommendation: add an optional `face.confidence?: number` through a contract PR (additive); engine uses it when present, ignores it otherwise.
3. **Cross-recording "cannot re-fire immediately".** Per-recording decision already prevents re-firing inside a recording; a lockout between recordings would suppress deliberate repeated gestures.
   - Recommendation: do not implement a lockout by default. Provide an optional `cfg.recent?: { mode; msAgo }` that suppresses only *inferred* (non-gesture) repeats within a short window, off when absent, and ask the owner before enabling. CLAUDE.md says nothing handed over is deferred without asking, so the planner should surface this as an owner decision rather than drop it.
4. **Mode id spelling and the mode-list shape.** Phase 1 has not run. Plan 05-01 must start by reading the merged `contracts.ts`; if it lands later than Phase 5's start, develop against the ARCHITECTURE draft and fix ids in one place (`defaults.ts`).
5. **Where gesture-hold ownership sits.** Phase 4 owns "the classify function the capture loop calls" and the 0.3 to 0.8 s holds; the engine adds a minimal hold. Confirm with Phase 4's contract that `FrameFeatures.gesture` is per-frame (not already latched) so the engine's check is meaningful.
6. **Owner decision still open from STATE.md:** Swarm staying on with the camera off. Default here is yes (MODE-07 "default, owner may change"); it is implemented as: voice-only swarm signals exist. Turning it off is `cfg.disabled` or a rule edit, no code.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | `node:test`, running TS via tsx | yes | v22.23.4 locally; `.nvmrc` 24 per STACK (the fork is not imported yet) | CI uses `.nvmrc`; code uses no Node-24-only API |
| `tsx` | Running `.ts` tests | not installed locally (repo has no `package.json` until Phase 1) | 4.23.16 on registry | Prototypes were run as plain `.mjs`; Phase 1 adds the dev dependency and the `test/**/*.test.ts` glob |
| npm registry access | Version checks | yes | n/a | n/a |
| Camera, MediaPipe, Electron | Not needed | n/a | n/a | Engine is pure; fixtures only |

**Missing dependencies with no fallback:** none for planning. Execution of Phase 5 tests requires Phase 1's test glob (`test/**/*.test.ts`) and `tsx`; until then, Plan 05-01 can run tests with `node --import tsx --test <explicit paths>` after a local `npm i -D tsx` on the branch, or wait for Phase 1.
**Missing dependencies with fallback:** `tsx` (see above).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` (built-in) + `node:assert/strict`, TS via `tsx` 4.23.16 |
| Config file | none; Phase 1 widens the glob to also match `test/**/*.test.ts` (ARCHITECTURE §4: two patterns, brace expansion unverified) |
| Quick run command | `node --import tsx --test "test/promptengine/engine/**/*.test.ts"` |
| Full suite command | `npm test` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MODE-01 | Loud voice, hand motion, brow-down, Victory gesture each give swarm; each alone at default sensitivity | table (fixtures) | `node --import tsx --test test/promptengine/engine/modes.test.ts` | Wave 0 |
| MODE-02 | Brow inner-up, roll tilt, long pause, "L" gesture each give research | table | same file | Wave 0 |
| MODE-03 | Smile (not speaking), nod, Thumb_Up, OK gesture each give keep_going | table | same file | Wave 0 |
| MODE-04 | One mode; gesture beats stronger evidence; near-tie gives research; clear swarm win stays swarm | table + property P1, P5 | `.../gesture.test.ts`, `.../properties.test.ts` | Wave 0 |
| MODE-06 | Persistence (1-frame spike, 200 ms gesture give none), flicker gives one decision, talking-only corpus gives none, live leader hold | table + property P7 + unit | `.../modes.test.ts`, `.../aggregate.test.ts` | Wave 0 |
| MODE-07 | Camera `off` and `unavailable`, null face/gesture: loud gives swarm, long pause gives research, no throw | table + property P2 | `.../modes.test.ts` | Wave 0 |
| MODE-09, 10, 11 | Open palm, call-me, thumbs-down fire plan_first, grill_me, review_it; strong face/voice/motion without gesture never yield them | table + property P6 | `.../gesture.test.ts` | Wave 0 |
| Criterion 5 | Sensitivity monotone (scores, candidate set, non-none); seventh mode as data | property P4 + `extend.test.ts` | `.../properties.test.ts`, `.../extend.test.ts` | Wave 0 |

Success-criteria quotes the tests must cover (ROADMAP Phase 5): "Plan first, Grill me and Review it fire only on open palm, "call me" and thumbs-down, and never from face, voice or motion." / "Every recording yields at most one mode, and a gesture always wins. On a near-tie, Research first beats Swarm. With the camera off, Swarm and Research first still fire from voice alone." / "A signal must persist to count, a mode cannot fire again immediately, and mouth movement while speaking is discounted, so talking-only fixtures yield no mode." / "Raising sensitivity never makes any mode less likely (property test). A mode added to the data list is decided on without engine code changes."

### Property tests (seeded, 200 cases each unless noted, `forAll(n, seed, gen, prop)`)
- **P1 gesture wins:** random timelines (any loudness, face, motion) plus a held mapped gesture on an enabled mode: `decision.mode === mapped mode` for every sensitivity in {0, 0.3, 0.6, 1}.
- **P2 null-safe:** random timelines with `face: null`, `gesture: null`, `handVel: null`, camera in {off, unavailable, live}: never throws; mode is in {swarm, research, none} when camera is off.
- **P3 deterministic and pure:** `decide` twice deep-equal; on a deep-frozen input (no mutation); on a JSON round-trip of the input; trace deep-equal.
- **P4 sensitivity:** for s1 < s2: every mode's score non-decreasing; candidate set at s1 subset of s2; `none` at s2 implies `none` at s1. Final winner deliberately not asserted (Pitfall 1).
- **P5 single result:** `mode` is exactly one id from the rules plus `none`; `confidence` in [0,1]; evidence non-empty iff mode is not `none`.
- **P6 gesture-only modes need a gesture:** timelines without any held mapped gesture never return a mode whose rule is absent.
- **P7 talking-only corpus:** 300 seeded talking-only timelines (z about N(0,1), neutral brows, small mouth values while speaking, pitch bob +/-2 deg, occasional 0.3 to 0.8 s pauses) give a fire rate of 5% or less at s = 0.6; rate non-decreasing in s.
- **P8 disabled:** a mode in `cfg.disabled` is never returned; its gesture falls through to scoring.
- **P9 time-scale:** the same underlying signal sampled at 10 Hz and 15 Hz, plus +/-10 ms timestamp jitter, gives the same mode.
- **P10 neutral names:** every string in `explain()` output matches no emotion-lexicon word.

### Fixture set (K1 JSON, numbers only; generated by `gen-fixtures.ts`)
`swarm-victory`, `swarm-loud-shout`, `swarm-hand-fast`, `swarm-brow-down`, `swarm-voice-only` (camera off), `research-L`, `research-brow-inner-up`, `research-roll-tilt`, `research-long-pause`, `research-voice-only`, `keep-thumb-up`, `keep-ok`, `keep-smile-silent`, `keep-nod`, `plan-open-palm`, `grill-call-me`, `review-thumb-down`, `gestureonly-loud-frown-no-gesture` (expects not plan/grill/review), `talking-neutral`, `talking-mouth-movement`, `keyboard-hand-fist`, `palm-200ms`, `flicker-around-threshold`, `near-tie-swarm-research` (expects research), `clear-swarm-over-research` (expects swarm), `gesture-beats-loud-frown`, `warmup-only`, `empty`, `single-frame`. A structural guard test parses every fixture against a hand-written `isTimeline` check so contract drift fails a test (PITFALLS Pitfall 18 recommendation). Fixtures hold no pixels and no photo-derived data.

### Sampling Rate
- **Per task commit:** the quick command for the touched file (under 5 s expected; engine is O(n) per signal on at most 1200 frames).
- **Per wave merge:** `node --import tsx --test "test/promptengine/engine/**/*.test.ts"` plus `npm run typecheck`.
- **Phase gate:** full `npm test` green and typecheck green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `test/promptengine/engine/helpers/timeline.ts` (builder, `mulberry32`, `forAll`, `deepFreeze`)
- [ ] `gen-fixtures.ts` and the fixture JSON listed above
- [ ] All `*.test.ts` files in the structure tree
- [ ] `test/**/*.test.ts` glob and `tsx` dev dependency: owned by Phase 1; if not merged, Plan 05-01 lists the explicit command above as the interim runner (do not edit `package.json` from this phase; it is a Phase 1/2 path)

## Security Domain

`security_enforcement` is enabled in `.planning/config.json` (`security_asvs_level: 1`).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | n/a (pure function) |
| V3 Session Management | no | n/a |
| V4 Access Control | no | n/a |
| V5 Input Validation | yes | `sanitize()` at the top of `decide`: drop frames with non-finite numbers or non-increasing `t`, clamp blendshapes to [0,1], cap to the last 2,400 frames, ignore unknown keys, validate `sensitivity` (clamp) and `gestureMap` targets, `Object.hasOwn` for map lookups |
| V6 Cryptography | no | n/a |
| V8 Data Protection (privacy) | yes (project rule) | Trace and evidence stay in memory; no frame, image or landmark array passes through the engine; names are neutral; history stores mode only |

### Known Threat Patterns for a pure TS scoring module

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Prototype pollution via `gestureMap` keys (`__proto__`, `constructor`) | Tampering | `Object.hasOwn`, `Map` for internal lookups, reject non-string targets |
| Oversized or NaN-laden timeline (bad fixture import, capture bug) causing slow or NaN results | Denial of service / Tampering | Frame cap, finite check, all loops O(n) or O(n*w) with small `w`; never recurse on input |
| Decision trace revealing inferred behaviour | Information disclosure | `explain()` is dev-only; not written to history, logs or IPC; names neutral (property P10) |
| Emotion naming in evidence leaking to the LLM instruction | Information disclosure (product rule) | The prompt layer reads `mode` only; engine evidence is never forwarded as text |
| Non-determinism (clock, RNG) making a decision unreproducible | Repudiation | No `Date`, no `Math.random` in `engine/` (an `eslint`-free grep test over `engine/**` enforces it) |

## Sources

### Primary (HIGH confidence)
- Local planning docs read in full this session: `.planning/ROADMAP.md` (Phase 5 section, Path Ownership, Coupling Rules), `.planning/REQUIREMENTS.md` (MODE-01..11), `.planning/STATE.md`, `CLAUDE.md` and `.claude/CLAUDE.md` (via the invocation), `.planning/research/ARCHITECTURE.md` (§3.1 K1-K6, §4, §8, §9), `.planning/research/topics/09-signals-and-fusion.md`, `06-mediapipe-face.md`, `08-gesture-prior-art.md`, `24-more-gestures.md`, `20-architecture-and-testing.md`, and `PITFALLS.md` (Pitfall 8 and related).
- Prototype executions in the session scratchpad: `proto-engine.mjs` (u monotonicity, hysteresis superset, nod, pause, scoring monotonicity), `proto2.mjs` (talking-only false-fire rates), `proto3.mjs` and `primitives.mjs` (nod amplitude, sustainedPeak, pauses, held gesture). Synthetic data only.
- npm registry queries: `tsx` 4.23.16, `fast-check` 5.0.1 (2026-12-20).

### Secondary (MEDIUM confidence)
- google/project-gameface, read through `gh api` this session: Windows `configs/default/cursor.json` has `"shape_smooth": 10` and `"hold_trigger_ms": 500`; `configs/default/mouse_bindings.json` and `keyboard_bindings.json` are `{}`; the Android app stores a per-user threshold per blendshape (`BlendshapeEventTriggerConfig`, "Range 0 - 1.0"). So Gameface ships **no** default blendshape thresholds; users set them with a live bar. [CITED: github.com/google/project-gameface]
- Web search for Gameface/MediaPipe blendshape thresholds and nod pitch amplitudes returned no published numbers (confirms topic 06 and 08: "almost none").
- Prior-art numbers (cooldown 500 to 800 ms, hysteresis 20 to 40% gap, smile 0.35 on / 0.20 off) as recorded in topic 06/08 and not re-fetched this session [CITED: topic 08, topic 06].

### Tertiary (LOW confidence)
- All weights, `lo`/`hi`/`floor` values not tied to a citation above, and the 0.6 speech discount are `[ASSUMED]` starting points.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, nothing new is added; test tooling is the fork's own.
- Architecture: HIGH for structure and the monotonicity argument (checked by randomised runs); MEDIUM for fit with the not-yet-written `contracts.ts`.
- Pitfalls: MEDIUM, from prior-art notes plus my simulation; real-face behaviour is untested.
- Numeric thresholds: LOW to MEDIUM, tuned in Phase 10.

**Research date:** 2026-12-20
**Valid until:** 30 days for the structure; thresholds are valid only until the first real recordings exist.
