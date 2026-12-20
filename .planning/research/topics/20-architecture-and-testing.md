# 20 — Architecture & test strategy for parallel builds

## Design rule
Every part talks to its neighbours through **plain JSON-serializable data**, never through Electron, DOM or MediaPipe types. Four contracts + one integration point. Parts B/C/D/E-UI/G can each be built and tested with no Electron and no camera.

## Facts from the OpenWhispr clone (read-only, `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src`)
- **Test runner = Node's built-in `node:test`**, `npm test` = `node --import tsx --test "test/**/*.test.js" "model-registry/test/*.test.cjs"` (`package.json` scripts, line ~`"test"`). No vitest/jest/playwright installed (grep of package.json empty). **Gotcha: the glob matches only `*.test.js`** — our TS modules are tested from `.test.js` files (tsx handles the `.ts` import) or we widen the glob to `*.test.{js,ts}` (one-line diff to `package.json`).
- Test tree mirrors src: `test/{helpers,config,services,hooks,…}`, JSON fixtures in `test/fixtures/` (e.g. `tunedCleanupPrompts.json`). Electron is stubbed by patching `Module._load` (`test/helpers/accountOwnershipDatabase.test.js:1-12`) — precedent for no-Electron tests.
- TS: `src/tsconfig.json` — `strict: false`, `allowJs`, `moduleResolution: bundler`, `isolatedModules`, `paths @/*`. `npm run typecheck` = `cd src && tsc --noEmit`. TypeScript ^6.0.2, Vite ^8, React 19, Electron ^43.8.3, Node >=24 (`.nvmrc`, engines).
- Lint/format: `eslint .` + `cd src && eslint .` + prettier; `npm run quality-check` = registry verify + `format:check` + `typecheck`. `npm run lint`, `i18n:check` exist.
- CI: ~20 workflows in `.github/workflows/` (`ci-changes.yml` path-scope detector, `model-registry.yml` on `pull_request`+`push main`, `release.yml` with `windows-latest` / `macos-latest` jobs, `build-and-notarize.yml`, `codeql.yml`, mobile, canaries). Most are upstream-specific → strip in part A; **keep `ci-changes.yml` pattern** (cheap Linux scope job).
- **Injection point already exists:** `getCleanupSystemPrompt` at `src/config/prompts.ts:25`, consumed by `src/services/BaseReasoningService.ts:73` and `src/hooks/useSettings.ts:295`.

## Directory layout (all new code under one folder)
```
src/promptengine/            # ours only — never edit upstream files except the 3 seams below
  contracts.ts               # the 4 interfaces below (single source of truth)
  signals/                   # B: capture + extractors
    extract.ts               #   pure: landmarks/pixels/audio-chunk -> FrameFeatures
    capture.ts               #   impure: getUserMedia, MediaPipe, rAF loop (renderer)
  modes/engine.ts            # C: pure decideMode()
  prompt/rewrite.ts          # D: pure buildRewriteInstruction() + snippet fallback
  prompt/snippets.default.json
  ui/                        # E: Pill, Toast, SettingsPanel, HistoryTag
  hotkeys/                   # F
  index.ts                   # the ONE integration facade
test/promptengine/**         # mirrors src; fixtures in test/promptengine/fixtures/*.json
```
Upstream seams (≈3 small diffs): (1) `prompts.ts` one call to `applyMode(...)`; (2) the recording start/stop handler calls `promptengine.start()/stop()`; (3) history row gets a `mode` column. Everything else is additive → merges stay trivial.

## The contracts (`src/promptengine/contracts.ts`)
```ts
// B -> C. One sample per processed frame (~10 Hz). All numbers normalized.
export interface FrameFeatures {
  t: number;                    // ms since recording start
  face: null | {
    blendshapes: Record<string, number>; // MediaPipe names, 0..1 (browDownLeft, mouthSmileLeft, ...)
    headPose: { yaw: number; pitch: number; roll: number }; // degrees
  };
  gesture: null | { name: string; score: number };  // "Thumb_Up","swarm",...
  motion: number;               // 0..1 whole-frame difference
  loudness: number;             // 0..1 RMS, per-user-calibrated
  speaking: boolean;            // VAD/threshold; lets C measure pauses
}

// C. Pure. Same input -> same output; no clock, no I/O.
export type Mode = "swarm" | "research" | "keepGoing" | "none";
export interface ModeDecision {
  mode: Mode;
  confidence: number;           // 0..1
  evidence: string[];           // internal only e.g. ["gesture:swarm@0.9","loud:p90"]; never shown as emotion
}
export interface EngineConfig {
  sensitivity: number;          // 0..1, liberal default 0.7
  gestureMap: Record<string, Mode | string>; // gesture name -> mode or snippet id
}
export type DecideMode = (timeline: FrameFeatures[], cfg: EngineConfig) => ModeDecision;

// D. Pure rewrite request; LLM call itself lives behind an injected function.
export interface RewriteInput { transcript: string; mode: Mode; snippets: Record<string, string>; llmEnabled: boolean }
export interface RewriteOutput { text: string; via: "llm" | "snippet" | "passthrough" }
export type Rewrite = (i: RewriteInput, llm?: (system: string, user: string) => Promise<string>) => Promise<RewriteOutput>;

// E/history. What the UI + SQLite receive after paste.
export interface PromptResult { text: string; decision: ModeDecision; via: RewriteOutput["via"]; at: number }

// F -> core. Hotkeys only emit these; they know nothing about modes.
export type RecordingEvent = { type: "start" | "stop"; source: "toggle" | "pushToTalk" };
```
**Integration facade (`index.ts`)**: `startSignals()` returns a handle; on stop, `finish(transcript): Promise<PromptResult>` = `decideMode(timeline) → rewrite(...)`. OpenWhispr calls only `promptengine.finish(rawTranscript)` between STT and paste, and `promptengine.start()` when recording begins. That is the single seam; if it throws, fall back to the raw transcript (never block paste).

## What is testable with no Electron / no camera
| Part | Test style | Needs |
|---|---|---|
| C mode engine | table tests over `FrameFeatures[]` JSON fixtures (e.g. `loud-frown.json`) + property tests (monotone in sensitivity) | nothing |
| D prompt layer | snapshot of built system prompt per mode; snippet fallback; fake `llm` function | nothing |
| B `extract.ts` | feed **recorded MediaPipe output** (landmarker result JSON: 52 blendshapes + 4×4 matrix) → features; synthetic `ImageData` pairs → motion; Float32 sine/silence → loudness | recorded JSON once |
| E UI | component render tests with props = `PromptResult` | jsdom or none; visual in dev |
| F hotkeys | state machine (toggle vs hold, debounce) as pure reducer | nothing |
| G CI | dry-run on a branch | runners |
Only `capture.ts` (getUserMedia + MediaPipe WASM in Electron 43) and the paste path need a real app. **Record once, replay forever:** a dev-only flag dumps `FrameFeatures[]` (and raw landmarker JSON) to a file; commit trimmed clips as fixtures. This is the standard approach — stub the detector, assert on features — but I found no authoritative MediaPipe-specific guide; treat as **our design, not a documented pattern**.

## Electron-level / camera smoke test (one job, optional, non-blocking)
- Playwright's Electron support is **experimental** (`electron.launch({ args: ['main.js'] })`) — [playwright.dev/docs/api/class-electron](https://playwright.dev/docs/api/class-electron) (verified); Electron's own guide lists Playwright ([electronjs.org/docs/latest/tutorial/automated-testing](https://electronjs.org/docs/latest/tutorial/automated-testing)).
- Fake camera: Chromium switches `--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream` (auto-accept permission prompt) and `--use-file-for-fake-video-capture=clip.y4m|.mjpeg` (listed in Chromium `media_switches.cc` per search excerpt; [webrtc/samples#914](https://github.com/webrtc/samples/issues/914); [playwright#27436](https://github.com/microsoft/playwright/issues/27436)). In Electron set via `app.commandLine.appendSwitch` before `ready`. **Unverified in Electron 43 on macOS/Windows** — a spike task, and macOS CI runners have no TCC camera permission, so the fake device path is the only option there.
- Don't make this a merge gate in v1: unit tests on fixtures give 90% of the safety.

## Keeping the fork mergeable
Standard practice (not individually sourced here — general git knowledge): add `upstream` remote; never reformat or move upstream files; keep our code in `src/promptengine/`; log every upstream-file touch in a `FORK-DIFFS.md` (3 seams above); merge (not rebase) upstream on a schedule into a dedicated branch. Where forks go wrong: mass-deleting upstream dirs (the **strip** in part A creates a huge permanent diff that conflicts with every upstream change in those files → strip once, then **stop merging upstream wholesale**; cherry-pick only security/STT fixes). Decision for owner: since strip removes most of 385k lines, treat this as a *hard fork with attribution*, not a tracking fork. Keep MIT `LICENSE` + notice.

## Trunk-based flow & CI cost (verified)
- Auto-merge: available on public repos on GitHub Free ([docs](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/automatically-merging-a-pull-request)); the repo setting "Allow auto-merge" must be on, and it only waits when **required status checks** exist in branch protection/ruleset on `main`. Flow: `gh pr merge --auto --squash --delete-branch` right after `gh pr create`. If no check is required the PR merges immediately — so mark `test (ubuntu)`, `test (windows)`, `test (macos)` required.
- Cost: **standard runners in public repos are free** and don't draw on the $12 quota ([GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). For reference private rates: Linux $0.006/min, Windows $0.010, macOS $0.062 — i.e. macOS ≈10× Linux, so only matters if repo ever goes private. Larger runners are billed even in public repos — avoid them.
- Pragmatic CI: PR gate = Linux job (lint, typecheck, `npm test`) + Windows job (tests only, native-path checks); macOS full build only on `main`/tags (release). Pure-TS tests are OS-independent, so macOS+Windows per PR adds little except for hotkey/paste helpers. Use path filter like upstream `ci-changes.yml`.
- Upstream CI uses third-party actions pinned by SHA (e.g. `actions/checkout@3d3c42e…`) — copy that discipline.

## Dependency graph
```
            contracts.ts  (PR #0, ~100 lines, merged first)
                 │
   ┌─────┬───────┼───────┬─────────┬────────┐
   B      C       D       E-UI      F        G(CI skeleton)
 signals engine  prompt  pill/toast hotkeys  release.yml
 (fixtures)(fixtures)(fake llm)(props)(reducer)(can start day 1; needs A only for final build config)
   └─────┴───────┴───────┴─────────┴────────┘
                         │
              A: fork + strip + rebrand   ← everything's *integration* waits here
                         │
                 I: wire seams (index.ts facade → prompts.ts, record handler, history column, settings screen)
```
- **Truly parallel from day 1 (zero dependencies except contracts.ts):** B-extractors, C, D, E-UI components, F reducer, G skeleton.
- **Single blocking item:** **A (fork+strip+rebrand)** — nothing can *land in the app* before the repo exists in stripped form and `src/promptengine/` has a home. Mitigation: A step 1 is a 20-minute "import fork + add empty `src/promptengine/` + `contracts.ts` + test glob fix" PR; the destructive strip follows without blocking others (new code lives in a folder the strip never touches).
- Hard sequence after A: `capture.ts` (needs real Electron 43 + camera spike) → integration I → e2e smoke.
- Settings UI (sensitivity, snippets, gestures) touches OpenWhispr's settings shell → must follow A's strip; keep its *form logic* in pure code to stay parallel.

## Not verified / skipped
No run of anything (read-only). MediaPipe-in-Electron-43 and fake-camera flags in Electron unverified. Branch-protection UI/ruleset specifics not scraped (general knowledge). Mac CI runner camera behavior unverified.
