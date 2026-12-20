# Phase 1: Foundation - Research

**Researched:** 2026-12-20
**Domain:** Fork import and rebrand of an Electron app (OpenWhispr at 34ff0ff), typed contracts, stub seams, CI merge gate
**Confidence:** MEDIUM-HIGH (upstream facts read from source and run locally; CI on Linux/Windows and a packaged build were not run here)

Notation: "upstream@34ff0ff" means the read-only clone at `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src`. Nothing was installed or run inside it. Experiments ran in scratch copies. `[VERIFIED: path:lines]` means I opened the file and the quote beside it is verbatim.

## User Constraints (from CONTEXT.md)

No CONTEXT.md exists for Phase 1 (discuss-phase was not run). Constraints below come from CLAUDE.md, ROADMAP.md and the orchestrator brief and are treated as locked.

### Locked Decisions
- Fork of OpenWhispr (MIT, Electron), imported from pinned commit **34ff0ff**, MIT licence and copyright kept in a NOTICE.
- Fully local; camera only while recording; no frame ever stored or sent; never name an emotion; paste hygiene (one paragraph, no trailing newline, never Enter, raw transcript on any failure); Mac and Windows only; no compliance work.
- All new code in `src/promptengine/`, meeting the fork through `contracts.ts` (K1-K6) and seam edits S1-S11 stubbed to a no-op facade, so "Prompt Engine disabled == upstream".
- Mode list is data: `swarm`, `research_first`, `keep_going`, `plan_first`, `grill_me`, `review_it`; a seventh entry must need no code edits.
- Do not bump Electron, TypeScript, better-sqlite3 or llama.cpp during the strip. Keep `node:test`; no vitest/jest.
- Every change goes through a PR to `main`. Use plain `git` (the GSD commit tool fails on the trailing-space folder). `Hand signles/` stays git-ignored.
- Ponytail: smallest change that fully works.

### Claude's Discretion
Import mechanics, app id and protocol names, CI job layout, how seams are marked and tested, the shape of FORK-DIFFS.md.

### Deferred Ideas (OUT OF SCOPE)
Anything in Phase 2 (strip/delete of cloud, auth, sync, agent, meetings, notes), Phases 3-8 lanes, Phase 9 wiring, Phase 10 signing/release. Linux support. Developer ID signing. Compliance work.

## Project Constraints (from CLAUDE.md)

- Quote every path: the project folder ends with a space (`Prompt engineer `). [VERIFIED: CLAUDE.md "Gotchas"]
- Use plain `git`, not the GSD commit tool. [VERIFIED: CLAUDE.md "Gotchas"]
- Repo is public; never commit `Hand signles/` or any camera frame. [VERIFIED: CLAUDE.md "Gotchas"]
- Do not use OpenWhispr `openwhispr-text-edit-*` models (AGPL, ignore mode instructions). Fork must default to local. [VERIFIED: CLAUDE.md "Gotchas"]
- Work lands by PR to `main`; push often; low coupling between phases and plans; ponytail on all code; Mobbin before UI (not relevant to this phase beyond icon choice).
- "Nothing handed over is cut or deferred without asking the owner." Items I recommend deferring or excluding are therefore listed under Open Questions, not decided.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FORK-01 | Rebranded OpenWhispr fork imported from pinned commit with MIT licence and NOTICE; runs as Prompt Engine with own app id and icons; Prompt Engine disabled == upstream output; seam stubs called | Import strategy (archive copy), rebrand site list, seam verification S1-S11, contracts design, property test design, dev-run prerequisites |
| REL-02 | Nothing reaches `main` without passing JS+TS tests, typecheck and a Windows build; a deliberately broken PR is shown blocked | Test glob change, `ci.yml` design, branch-protection API call, blocked-PR demo procedure |
</phase_requirements>

## Summary

Upstream is a 4,988-file, 140 MB Electron repo; 80 MB of that is `openwhispr-mobile/`, which FORK-03 deletes anyway. The cheapest correct import is a plain-copy commit made from `git archive 34ff0ff`, excluding `openwhispr-mobile/`, `.github/` and the 311 KB upstream `CLAUDE.md` (relocated to `docs/upstream/`), plus a `NOTICE`, the pinned SHA in the commit message and `FORK-DIFFS.md`, and a fetch-only `upstream` remote for cherry-picks. Subtree and unrelated-history merges are rejected: they pull the mobile history for no benefit. There is no git tag at 34ff0ff; the version is 1.12.7.

The baseline is healthy in typecheck (clean, about 14 s), lint, format, i18n and registry checks. The full `npm test` in a scratch copy ran 20,136 tests with 76 failures, all environmental (native modules not built because of `--ignore-scripts`). A rebrand experiment showed about 16 deterministic new failures in about 10 test files, all hard-coded old-brand or old-app-id assertions; those must be updated in the same PR. Widening the test glob is a one-token change: `"test/**/*.test.js"` to `"test/**/*.test.{js,ts}"`; I ran it on Node 22 and 24 with tsx.

Three of the eleven seams in ARCHITECTURE.md are wrong against real code and one can be simplified: S1 must hook the recording-state edge detector, not start/stop functions (otherwise Esc-cancel and force-stop leave the camera on); S4 must hook `onTranscriptionComplete`, not `processTranscription` (the streaming and cloud paths bypass it); S9 needs no validator edit (Alt+Space is only reserved for Linux); S3 is simpler in `BaseReasoningService.getSystemPrompt`. The cleanup funnel spike passed: every local/BYOK dictation cleanup goes through `processWithReasoningModel`, and only three cloud-only IPC sites bypass it (removed in Phase 2).

**Primary recommendation:** Import by archive copy with exclusions, rebrand identifiers (not the `"openwhispr"` setting enum or `OPENWHISPR_*` env names) while fixing the 10 test files in the same PR, land `contracts.ts` + stubs + `FORK-DIFFS.md` + `ci.yml` with a single aggregate `Gate` check, then set branch protection via `gh api` after the first green CI run so the check name exists.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Contracts K1-K6, mode list, settings defaults | Shared pure TS (`src/promptengine/contracts.ts`) | - | Imported by renderer and tests; no Electron dependency |
| Facade stub (`begin/end/modeBlock/finalize`) | Renderer (dictation panel) | - | Dictation-panel renderer already owns recording, cleanup and paste (S1, S2, S4, S5) |
| Cleanup mode-block injection (S3) | Renderer (`ReasoningService` TS) | - | `BaseReasoningService.getSystemPrompt` is renderer-side |
| History `mode` column (S6) | Main process (SQLite) | Preload IPC | `database.js` owns schema; preload is pass-through |
| Camera/mic permission handlers (S7), entitlements/Info.plist (S8) | Main process + build config | - | `session` handlers and electron-builder config |
| Hotkey slot name (S9) | Main process | Renderer settings | Phase 8 owns the logic; Phase 1 reserves the name only |
| Settings UI mount (S10), preload bridge (S11) | Renderer | Preload | `App.jsx`, `ControlPanel.tsx`; `preload.js` |
| Rebrand strings and ids | Build config + main + installer | Locale JSON | `electron-builder.json`, `main.js`, `installer.nsh`, `secretCrypto.js` |
| CI gate | GitHub Actions + branch protection | - | Repo settings, not app code |

## Standard Stack

### Core (all inherited; nothing new except one dev pin)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Electron | ^43.8.3 (do not bump) | App shell | CLAUDE.md stack decision [VERIFIED: .claude/CLAUDE.md "Inherited from the fork"] |
| TypeScript | ^6.0.2 | `npm run typecheck` = `cd src && tsc --noEmit` | Clean baseline, about 14 s [VERIFIED: ran in scratch copy] |
| tsx | already a devDependency | Runs `.ts` tests via `node --import tsx --test` | Experiment: works on Node 22.23.4 and 24.24.0 [VERIFIED: scratchpad exp1 run] |
| node:test | built in | Test runner | Upstream has 1,504 `*.test.js` files on it |
| `@mediapipe/tasks-vision` | 1.5.0 exact | Pin only; used by Phase 3/4 | Owned by Phase 1 per ROADMAP; see legitimacy audit |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Archive-copy import | `git subtree add` / merge unrelated histories | Pulls the mobile history (about 52 MB pack) for nothing; FORK-03 deletes mobile anyway |
| `npm i -D @mediapipe/tasks-vision` | `npm i` as a dependency | `files` has `node_modules/**/*`, so a runtime dep adds 69 MB unpacked to the asar [VERIFIED: electron-builder.json `files`; npm view unpackedSize 69,106,155]; as a devDependency Vite bundles it and electron-builder skips it [ASSUMED: electron-builder excludes devDependencies by default] |
| Per-job required checks | One aggregate `Gate` job | Aggregator survives Phase 2 deleting upstream tests/jobs without re-editing branch protection |

**Installation (Phase 1 only):**
```bash
# run under Node 24 / npm 11 to avoid lockfile churn
npm install --save-exact -D @mediapipe/tasks-vision@1.5.0
```
**Version verification:** `npm view @mediapipe/tasks-vision` showed latest 1.5.0 published 2026-12-18T17:15:26Z, Apache-2.0, maintainers on google.com, no scripts or postinstall, integrity `sha512-xO/MMBsBGxJAdFMWOh4B95tPC4sP1p7qIYL3M3Is69r/h7/Vc0dfYAj4+MQRXQDG8TwwPzflgldiH/2FGrX6EQ==`. Prior stable 1.4.0 (2026-12-11). [VERIFIED: npm registry]

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `@mediapipe/tasks-vision` 1.5.0 | npm | version 2 days old (package older; 1.4.0 is 9 days old) | 9,454,297/wk | none listed in registry metadata (repoUrl null); upstream is google-ai-edge/mediapipe | SUS (reasons: too-new, no-repository) | Flagged: `@mediapipe/tasks-vision` [WARNING: flagged as suspicious — verify before using.] Planner must add `checkpoint:human-verify` before install |

The SUS reasons are version freshness and missing repository metadata, not name squatting: 9.4M weekly downloads, Google maintainers and Apache-2.0 point to the real package. The human check is: confirm the maintainer list and integrity above, and consider pinning 1.4.0 if the owner prefers a version older than a week. Note CLAUDE.md pins 1.5.0 exactly.

**Packages removed due to SLOP verdict:** none
**Packages flagged as suspicious [SUS]:** `@mediapipe/tasks-vision`
No other new npm packages in this phase (tsx, zustand already present). Existing risk worth flagging, not new: `ffmpeg-static@5.3.0` is GPL-3.0-or-later and downloads an ffmpeg binary at install, listed in `asarUnpack` [VERIFIED: package-lock/`npm view` in scratch copy]. See Open Questions Q1.

## Architecture Patterns

### System Architecture Diagram

```
Hold hotkey                                          (Phase 1 wires STUBS only)
    |
    v
useAudioRecording.js  onStateChange edge detector -- S1 --> host.begin()/end()   [idempotent, never throws]
    |  (record audio, STT)                                   (stub: no-op)
    v
audioManager.processWithReasoningModel -- S2 --> host.modeBlock()  (stub: null)
    |                                              |
    |   config.modeBlock?  --S3--> BaseReasoningService.getSystemPrompt appends block
    v                                              (null => byte-identical upstream prompt)
onTranscriptionComplete (result.text, result.rawText)
    |-- S4 --> host.finalize({rawTranscript, llmText}) -> {text, decision, via}
    |             stub returns text = llmText ?? rawTranscript (no trim)
    |-- S5 --> saveTranscription(.., {mode}) -- S6 --> SQLite `mode` col (NULL when none)
    v
safePaste(result.text)   (upstream paste core, unchanged)

Main process: S7 session permission handlers init stub | S8 plist/entitlements | S9 hotkey slot name
UI: S10 Settings mount | S11 preload bridge (one require line)
Tests: contracts.ts --> stub index.ts --> property test (disabled == upstream) --> CI Gate
```

### Recommended Project Structure
```
src/promptengine/
  contracts.ts          # K1-K6 types, MODES data, validateModes, defaultPESettings
  index.ts              # stub facade (K4) + createHost()
  settings/             # PESettings defaults (Phase 1), UI later (Phase 7)
  signals/ capture/ gestures/ engine/ prompt/ ui/ main/    # one typed stub per lane
test/promptengine/      # contract, seam-registry, ownership, privacy-guard, property tests
FORK-DIFFS.md  NOTICE  THIRD_PARTY_NOTICES.md  docs/upstream/  .github/workflows/ci.yml
```

### Pattern 1: Data-driven mode list
**What:** `MODES: readonly ModeDef[]` is the only place mode ids appear. Everything else (settings defaults, default `gestureMap`, stub `modeBlock`, validation) derives from it.
**Shape** (my design, reconciling ARCHITECTURE K1-K6 with sibling research): `ModeDef = { id: string; label: string; kind: "multi_signal" | "gesture_only"; gestures: string[]; priority: number }`. `ModeId = string` validated at runtime by `validateModes` (unique ids, non-empty, no `"none"`). Default gesture ids per Phase 4 research A10: canned labels `Victory`, `Thumb_Up`, `Open_Palm`, `Thumb_Down`; custom ids `gesture:l`, `gesture:ok`, `gesture:call_me`. Derived default `gestureMap`: Victory to swarm, gesture:l to research_first, gesture:ok and Thumb_Up to keep_going, Open_Palm to plan_first, gesture:call_me to grill_me, Thumb_Down to review_it. `EngineConfig.priority` makes research_first outrank swarm on a near-tie. Phase 5 Q2 needs optional `face.confidence?: number` in K1. [CITED: .planning/phases/04-gestures/04-RESEARCH.md A10; 05-mode-engine/05-RESEARCH.md Q2, Q4]
**Seventh-mode test:** build `[...MODES, fakeMode]` and assert `defaultPESettings`, derived `gestureMap`, `validateModes` and the stub `modeBlock` accept it with no edits; plus a source-scan test that no mode-id string literal appears in `src/promptengine/**` code outside the data file.

### Pattern 2: Seam marker registry
Each seam edit carries a `PE-SEAM:Sn` comment. A test greps the repo for markers and compares them with the seam table in `FORK-DIFFS.md` (both directions). This makes the "stub called at every seam" criterion checkable and lets Phase 2 deletions fail loudly if they remove a seam.

### Pattern 3: Stub facade contract
`begin/end` no-op and idempotent; `modeBlock()` returns `Promise<null>`; `finalize({rawTranscript, llmText})` returns `{text: llmText ?? rawTranscript, via: "passthrough", decision: {mode: "none"}}` with no trim; `lastResult()`; `subscribe()` returns a no-op unsubscribe. Never throws. Each lane folder gets one stub typed against contracts (`engine/index.ts` `decide: DecideMode` returning none; `prompt/index.ts` passthrough `PromptLayer`; `signals/capture` fake; `main/index.js` no-op `init`).

### Pattern 4: Property test parameterised by factory
`runPassthroughProperty(createHost)`: seeded random strings (empty, whitespace, newlines, unicode, long) must satisfy `finalize(...).text === (llmText ?? rawTranscript)`. Phase 9 re-runs it on the real facade with `enabled:false`. Add an S2 test through the existing `loadAudioManager` harness (`test/helpers/harness/audioManager.js`) asserting the config reaching `ReasoningService.processText` deep-equals upstream's when `modeBlock` is null. [CITED: upstream@34ff0ff test harness path]

### Anti-Patterns to Avoid
- **Hooking `performStartRecording`/`performStopRecording` for S1:** misses Esc-cancel, force-stop and streaming fallbacks, leaving the camera on (PRIV-01).
- **Hooking `processTranscription` for S4:** streaming (`_finalizeStreamingRecording`) and cloud paths do not pass through it.
- **Mass-renaming `openwhispr` identifiers:** the settings enum value, `OPENWHISPR_*` env names, `~/.cache/openwhispr`, `~/.openwhispr/cli-bridge.json` are internal and mostly deleted by Phase 2. Rename user-visible and OS-registered identifiers only.
- **Workflow-level `paths-ignore`:** a skipped required check blocks merges forever.

## Seam Verification (S1-S11 vs upstream@34ff0ff)

| Seam | Verdict | Real anchor |
|------|---------|-------------|
| S1 begin/end | **Correction** | `src/hooks/useAudioRecording.js` `onStateChange` (starts `:931`; `wasRecordingRef.current = isRecording` about `:981`). Edge-detect `isRecording && !wasRecordingRef.current` to `begin()`, and the reverse to `end()`. ARCHITECTURE's `performStartRecording :370` / `performStopRecording :616` miss cancel (`cancelRecording :1956`, `cancelStreamingRecording` calls `:541, :629, :1593`) and force-stop (`onDictationForceStopped :1896`). `begin()` must be idempotent (a fallback can report recording again). [VERIFIED: file read] |
| S2 modeBlock | Verified | `audioManager.js:3606` `processWithReasoningModel`; call sites `3903` (selection edit), `4079` (translation chain), `4091` (translate step, not cleanup), `4428` (batch cleanup), `4814` (cloud-STT cleanup), `8139` (streaming cleanup). Gate: `config.inferenceScope === "dictationCleanup"` and non-null `modeBlock`. `cleanupConfig` at about `audioManager.js:514-523` has `inferenceScope: /** @type {const} */ ("dictationCleanup")` [VERIFIED] |
| S3 prompt | **Simplified** | Append `config.modeBlock` in `BaseReasoningService.getSystemPrompt` (`src/services/BaseReasoningService.ts:72-82`), used by every provider via `config.systemPrompt \|\| ctx.getSystemPrompt(...)`. Add `modeBlock?: string \| null` to `ReasoningConfig` (about `:52`). In `local.ts` the tuned-profile bypass is `getCleanupPromptProfile(model, {...config, hasCustomCleanupPrompt: hasEffectiveCustomCleanupPrompt(...)})`: add `\|\| !!config.modeBlock`. `src/config/prompts.ts:25` `getCleanupSystemPrompt` has no config access, so do not edit it. `validateCleanup` (`ReasoningService.ts:639-643`) only rejects duplicated transcripts. |
| S4 finalize | **Correction** | `onTranscriptionComplete` at `useAudioRecording.js:1077`, where `result.text`/`result.rawText` exist for batch (`audioManager.js:2962`) and streaming (`:8394`). Precedent at `:1126-1135`: `let pasteExactly = false; if (!result.selectionEdit?.sessionId && !outlivedAccount) { const { snippets, uiLanguage } = getSettings(); ... result.text = await expandSnippetsWithRuntimeContext(...)`. Seam: `result.text = (await promptEngine.finalize({rawTranscript: result.rawText ?? result.text, llmText: result.text})).text`, skipped when `result.selectionEdit?.sessionId` or `result.assistantConversation`. There is no `_cleanupApplied` flag; Phase 9 should add `cleanupApplied` through `_takePendingResultExtras` (about `audioManager.js:3743`). [VERIFIED] |
| S5 mode in save | Verified | `saveTranscription` calls at `useAudioRecording.js:1104` and `:1246`; paste at `:1344` `safePaste(result.text, ...)`. |
| S6 history column | Verified | `database.js` additive ALTER try/catch pattern at `:1410-1430` (`route_kind` at `:1456`); `saveTranscription` `database.js:3093` with fixed INSERT column list (`:3121`); `preload.js:175-176` pass-through `saveTranscription: (text, rawText, options) => ipcRenderer.invoke("db-save-transcription", text, rawText, options)`; `ipcHandlers.js:3395`; `audioManager.saveTranscription` `:5848`. Store NULL (not "none"). Ten test files touch the `transcriptions` table. |
| S7 permission handlers | New addition | No `setPermissionRequestHandler`/`setPermissionCheckHandler` exists anywhere. Insert a no-op `require("./src/promptengine/main").init({session})` next to `main.js:1709` `applyOpenWhisprOriginHeader(session.defaultSession)`. |
| S8 plist/entitlements | Verified | Add `NSCameraUsageDescription` under `mac.extendInfo`, `com.apple.security.device.camera` in `resources/mac/entitlements.mac.plist` (currently has allow-unsigned-executable-memory, allow-jit, disable-library-validation, device.audio-input, personal-information.calendars; no camera), and `"src/promptengine/main/**/*"` in `files`. Wasm/model `extraResources` are Phase 3. |
| S9 hotkey | **Correction** | `hotkeyValidator.ts:262` `"Alt+Space"` is inside `LINUX_RESERVED_SHORTCUTS` (starts `:215`). `WINDOWS_RESERVED_SHORTCUTS` starts `:163`, `MAC_RESERVED_SHORTCUTS` `:112`; neither lists Alt+Space (only `Command+Alt+Space` at `:142`). No validator edit needed for Mac/Windows. `hotkeyManager.js` has a `this.slots` Map; global `activationMode` applies only to the dictation slot; about 30 `activationMode` branches across `hotkeyManager.js`, `windowManager.js`, `main.js`. |
| S10 settings mount | Verified | `src/App.jsx` is the only caller of `useAudioRecording` (`:10`, `:179`); `ControlPanel.tsx`, `onboarding/flow.ts` exist. Guest + local onboarding route (`OnboardingAuthPath = "account"\|"guest"`, `SETUP_ROUTES local: ["local-setup"]`) supports dictation without an account. |
| S11 preload bridge | Verified | `preload.js:1` `const { contextBridge, ipcRenderer, webUtils } = require("electron");` is the only require; `contextBridge.exposeInMainWorld("electronAPI", {` at `:69`. Dictation window is `sandbox:true`, `backgroundThrottling:false`, `focusable:false`, alwaysOnTop, `show:false` (`windowConfig.js:179-205`, title "Voice Recorder"). |

**Ownership hazard (S9):** ROADMAP puts "hotkey-slot settings/dispatch lines" in Phase 1, but Phase 8 owns the hotkey files and Phase 2 owns `main.js`/`windowManager.js`. Recommendation: Phase 1 lands only a reserved slot name and setting key and documents the anchors in FORK-DIFFS. See Q3.

**Cleanup-funnel spike (8a): PASS.** All dictation local/BYOK cleanup goes through `processWithReasoningModel`. Non-funnel `ReasoningService.processText` callers exist (`actionProcessingStore.ts`, `generateTitle.ts`, `ControlPanel.tsx:1031/1050/1167`, `PromptStudio.tsx:225/259/325`, `runTransform.ts:167`, `editSelectedText.ts:140`); none is dictation cleanup, and the S2 gate leaves them untouched. Three cloud-only `cloudReason` IPC sites bypass the funnel (`audioManager.js:4053`, `:4775`, `:8092`); Phase 2 removes them. The `process-local-reasoning` handler is at `ipcHandlers.js:8938`. [VERIFIED: file reads]

## Rebrand Sites

| File | Site | Action |
|------|------|--------|
| `main.js:59-63` | `development: "openwhispr-dev"`, `staging: "openwhispr-staging"`, `production: "openwhispr"`; `BASE_WINDOWS_APP_ID = "com.gizmolabs.openwhispr"` | Rename channel ids and app id [VERIFIED] |
| `main.js:102` | userData `` `OpenWhispr-${APP_CHANNEL}` `` | Rename |
| `main.js:146`, `:152-153`, `:291-292` | `setDesktopName("open-whispr.desktop")` (Linux, harmless), setAppUserModelId, `app.setName("OpenWhispr")` | Rename (setName, AUMID) |
| `main.js:1270` | dialog "Switch OpenWhispr account?" | Rename or leave for Phase 2 (account flows deleted) |
| `electron-builder.json` | `appId`, `productName`, `protocols` (name + schemes `["openwhispr"]`), `mac.identity "Gizmo Labs Inc. (T832773L2J)"` + `notarize:true`, `mac.extendInfo` (CFBundleIconName "openwhispr", mic/audio/accessibility/calendar strings), `win.azureSignOptions`, `forceCodeSigning:true`, `dmg.title`, `publish {owner:OpenWhispr, repo:openwhispr, releaseType:draft}`, `extraResources` incl. `.env` | Rename; set ad-hoc mac identity per CLAUDE.md stack; drop `CFBundleIconName` and the `Assets.car` extraResource |
| `electron-builder.unsigned-win.json` | extends base with `azureSignOptions:null`, `forceCodeSigning:false`, `windowsTrayIdentity:false` | Use as the Windows base for CI |
| `src/updater.js` | `setFeedURL({provider:"github", owner:"OpenWhispr", repo:"openwhispr", private:false})`; returns early when `NODE_ENV=development` | Repoint or disable (never poll upstream) |
| `src/helpers/autoStartPolicy.js:9` | second copy of `BASE_WINDOWS_APP_ID` | Rename with main.js |
| `resources/nsis/installer.nsh` | firewall rule name, `DeleteAutoStartEntry` ids; deletes `$PROFILE\.cache\openwhispr` | Rename; stop deleting the shared cache dir (could wipe a real OpenWhispr's models) |
| `cleanup.js:22,30` | `OpenWhispr-development` | Rename |
| `src/helpers/secretCrypto.js:7` | `const SERVICE = "OpenWhispr"`, ACCOUNT "secrets-master-key" via @napi-rs/keyring; line 165 deletes it on reset | **Rename**: shared-keychain hazard if both apps are installed |
| `package.json` | `name:"open-whispr"`, author `{name:"OpenWhispr Team", email: support@openwhispr.com}`; lockfile root `"name": "open-whispr"` at lines 2 and 8 | Rename package and lockfile together. **Do not reset `version`** (see pitfall 4) |
| `src/locales/*/translation.json` | 12 locales; 247 "OpenWhispr" occurrences in `en` alone | Replace `\bOpenWhispr\b` with "Prompt Engine". Experiment: `i18n:check` and 31 `test/locales` tests still pass |
| `index.html` | `<title>OpenWhispr</title>` (line 22) | Rename |
| `src/helpers/menuManager.js:119` | opens `https://github.com/OpenWhispr/openwhispr` | Point to our repo |
| Icons | `src/assets/{icon.icns, icon.ico (256 max), icon.png (256x256), iconTemplate@3x.png (48x48), logo.svg, openwhispr.icon/}`, `resources/mac/dmg-background*.png`; `tray.js` reads `iconTemplate@3x.png` on mac and `icon.ico` on win | Replace. `iconutil` builds `.icns` here; `sips` cannot write `.ico` (needs a small PNG-in-ICO writer or an online tool); ImageMagick and PIL are not installed |
| Linux-only hyphenated ids | `gnomeGlobalShortcutsPortal.js:11`, `linuxAutostart.js:11`, `linuxUrlSchemeHandler.js:8`, `scripts/complete-uninstall.sh`, `scripts/verify-linux-sqlite.js` | Out of v1 scope; leave, note in FORK-DIFFS |
| Hard-coded upstream URLs | 58 hits of `OpenWhispr/openwhispr`, `OpenWhispr/whisper.cpp`, `*.openwhispr.com` | Leak-list seed for Phase 2. Note `OpenWhispr/whisper.cpp` release 0.0.12 is the binary source we mirror later |

Suggested ids (owner to confirm, see Q2): app id `io.github.metdez.promptengine`, protocol `promptengine`. The app id must be frozen after first release because macOS TCC grants and the Windows AUMID key off it. [ASSUMED]

**Test fallout (measured):** replacing the brand, app id, protocol, userData, setName and productName in a scratch copy took the suite from 18,549 to 18,532 passing (76 to 93 failing): about 16 deterministic new failures in about 10 files, all hard-coded old-brand or old-app-id assertions: `test/components/localOffInstalledModels.test.js`, `meetingModelRecoveryDialog.test.js`, `test/helpers/autoStartPolicy.test.js`, `cleanupFailureToast.test.js`, `hotkeyActivationMode.test.js`, `hotkeyModeInfoIpc.test.js`, `hotkeyModifierOnlyNative.test.js`, `menuManager.test.js`, `useAudioRecordingInterruptedRecovery.test.js`, `test/services/githubTools.test.js`. Four files reference `com.gizmolabs.openwhispr` (`autoStart`, `autoStartPolicy`, `managedDevicePolicy`, `linuxUrlSchemeHandler`). The rebrand task must update these assertions, not weaken the tests. [VERIFIED: ran in scratch copy]

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| TS test running | A new runner/build step | `node --import tsx --test` with brace glob | Verified on Node 22 and 24 |
| Required-check gating | Per-job branch rules | One aggregate `Gate` job | Survives Phase 2 deletions |
| Upstream sync | Subtree/submodule machinery | Fetch-only `upstream` remote + `git cherry-pick` | Smallest thing that supports single fixes |
| Windows MSVC setup | Manual vcvars scripts | `ilammy/msvc-dev-cmd@v1` | Same as upstream's Windows job |
| Mac icon | Custom converter | `iconutil` from an iconset | Present on this Mac |
| Branch protection | Manual UI clicking only | `gh api -X PUT repos/Metdez/Prompt-engineer/branches/main/protection` | Reproducible and demonstrable |

**Key insight:** Phase 1 is plumbing. Every line that is not a stub, a rename, a contract or a gate belongs to a later phase.

## Runtime State Inventory

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | userData folder name is derived from the channel (`OpenWhispr-${APP_CHANNEL}` for non-production, `main.js:102`); dev folder `OpenWhispr-development` (`cleanup.js:22,30`); the Chromium profile lives inside userData. A new product name means a new empty folder. | Code edit only; **no data migration** (nothing of ours exists yet). Existing OpenWhispr installs on the owner's Mac are untouched because the ids differ |
| Live service config | GitHub repo `Metdez/Prompt-engineer` (public, owner is a User, admin confirmed, default branch main): **no branch protection and no rulesets yet** (GET returned 404 / `[]`); Actions enabled, allowed_actions all. No other external services hold the old name. | API call after first green CI (REL-02) |
| OS-registered state | macOS TCC grants key off the bundle id; login items; protocol handler `openwhispr://` vs `promptengine://`; Windows AUMID (`main.js:152-153`, `autoStartPolicy.js:9`); `installer.nsh` firewall rule name, autostart entries, and `$PROFILE\.cache\openwhispr` deletion | Code edit (ids, scheme, installer). On the owner's Mac, no re-registration needed for new ids; the new app will prompt for its own permissions |
| Secrets / env vars | Keychain `SERVICE = "OpenWhispr"` account `secrets-master-key` (`secretCrypto.js:7`, reset at `:165`): shared entry hazard with a real OpenWhispr install, so rename. `OPENWHISPR_*` env var names: keep (internal; Phase 2 removes cloud use). No CI secrets are needed in Phase 1 (create an empty `.env` in CI). | Code edit for the keychain service; none for env names |
| Build artifacts | `dist/`, `src/dist/`, `resources/bin/` (downloaded binaries), `package-lock.json` name (lines 2 and 8), electron-builder caches. Stale after rename. | Regenerate: `npm install` under Node 24 after the rename, clean `dist`; `resources/bin` binaries are brand-independent and can stay |

## Common Pitfalls

### Pitfall 1: Node version blocks install
**What goes wrong:** `.npmrc` has `engine-strict=true` and `.nvmrc` is 24; this Mac has Node v22.23.4 / npm 10.9.9, so `npm install` fails. **How to avoid:** install Node 24 (`brew install node@24` or fnm/nvm; brew is at `/opt/homebrew/bin`) and run `npm install` under Node 24/npm 11 (Node 24 shipping npm 11 is [ASSUMED]; upstream CLAUDE.md asks for it) to avoid lockfile churn. **Warning sign:** a lockfile diff of thousands of lines.

### Pitfall 2: Dev run is missing binaries
**What goes wrong:** `predev:main` runs compile:native, meeting-aec, sherpa-onnx, yt-dlp, qdrant, embedding-model, whisper-vad and brand-fonts, but NOT whisper-cpp or llama-server. **How to avoid:** run `npm run download:whisper-cpp` and `npm run download:llama-server` once. The Whisper model downloads in-app during local setup. `download-brand-fonts.js` tries `gh auth token` against a private OpenWhispr repo and skips gracefully. Lean trick: `npm_config_ignore_scripts=true npm run dev` skips the predev chain, after running `compile:globe` and `compile:fast-paste` first [ASSUMED: documented npm behaviour for explicit `npm run`; not run]. Install-time downloads: electron binary, ffmpeg-static (GitHub release), better-sqlite3 (prebuild-install or node-gyp), onnxruntime-node postinstall. This Mac is arm64 macOS 26.6 with Xcode CLT (swiftc 6.3.3, clang 21). Only 6 packages have install scripts (better-sqlite3, electron-winstaller, esbuild, ffmpeg-static, fsevents, onnxruntime-node). [VERIFIED: scratch copy]

### Pitfall 3: CI Windows build has hard requirements
`afterPack.js` hard-fails without `windows-key-listener.exe`, `windows-fast-paste.exe`, the llama MSVC runtime DLLs (from the whisper-cpp download) and a privatised Windows ONNX runtime (sherpa download); meeting-aec only warns, `verifyRegistryPinned` only warns unless publishing. A trimmed prebuild chain must keep compile:native (MSVC), whisper-cpp, llama-server and sherpa-onnx. **How to avoid:** start with the verbatim `build:win` prebuild chain and trim only if slow or flaky. [VERIFIED: afterPack.js read]

### Pitfall 4: Version and model catalogue
The bundled catalogue has 34 `minAppVersion` entries at or above 1.12.0 and `src/models/registrySelection.js:19-21` filters models by app version. Resetting `package.json` version to 1.0.0 hides those models. Do not reset it in Phase 1. A v1.0.0 release (Phase 10) needs Phase 6 to reset the catalogue `minAppVersion` values first. [VERIFIED: file read]

### Pitfall 5: Imported workflow-reading test
Only one test reads a workflow file: `test/helpers/windowsTextMonitorBuild.test.js:62` reads `.github/workflows/build-windows-text-monitor.yml`. Excluding `.github/` means that test must be removed or adjusted and logged in FORK-DIFFS. [VERIFIED: grep]

### Pitfall 6: `.gitignore` merge swallows our own files
Upstream `.gitignore` has `.claude/` (line 271) and `dist` (line 78). Our `.claude/CLAUDE.md` is already tracked so ignoring does not untrack it, but new files there would be silently ignored. Merge with ours, keeping `Hand signles/`, `.DS_Store`, `node_modules/`, and drop the `.claude/` line. Keep upstream `.gitattributes` (eol rules for `model-registry/**`, theme tokens and patches are needed for Windows checkouts).

### Pitfall 7: Ad-hoc signing and camera
Since electron-builder 26.0.13, ad-hoc signing activates hardened runtime; without camera and audio-input entitlements `getUserMedia` returns a live track with no frames. Add camera to the entitlements now (S8). [CITED: electron-userland/electron-builder#9529 per .claude/CLAUDE.md]

### Pitfall 8: Three-parallel-lane merge churn
Seven parallel lanes plus `strict:true` required-up-to-date would force constant rebases; merge queue is not available for user-owned repos. Use `strict:false`.

## Code Examples

### Test glob change (one token)
```jsonc
// package.json scripts.test, before:
"test": "node --import tsx --test \"test/**/*.test.js\" \"model-registry/test/*.test.cjs\""
// after:
"test": "node --import tsx --test \"test/**/*.test.{js,ts}\" \"model-registry/test/*.test.cjs\""
```
[VERIFIED: before-string read from package.json; after-glob ran in scratchpad exp1 on Node 22.23.4 and 24.24.0, including a `.js` test requiring a `.ts` module, `.ts` tests with enums and extensionless imports, and `NODE_OPTIONS=--test-shard=1/2`.] `npm run typecheck` (`cd src && tsc --noEmit`) picks up `src/promptengine/**` automatically; `test/` is outside the tsconfig, so TS tests are not typechecked (known limit; put pure logic under `src/promptengine/` and keep tests thin).

### S4 seam shape
```js
// PE-SEAM:S4
if (!result.selectionEdit?.sessionId && !result.assistantConversation) {
  result.text = (await promptEngine.finalize({
    rawTranscript: result.rawText ?? result.text,
    llmText: result.text,
  })).text;
}
```

### Edge-detector seam S1
```js
// PE-SEAM:S1  inside onStateChange, next to wasRecordingRef
if (isRecording && !wasRecordingRef.current) promptEngine.begin();
if (!isRecording && wasRecordingRef.current) promptEngine.end();
```

### Branch protection (run after the first green CI so `Gate` exists)
```bash
gh api -X PUT repos/Metdez/Prompt-engineer/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": { "strict": false, "checks": [ { "context": "Gate" } ] },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```
[CITED: docs.github.com REST "Update branch protection": required top-level keys `required_status_checks`, `enforce_admins`, `required_pull_request_reviews`, `restrictions`; `contexts` is deprecated in favour of `checks`; omit `app_id` to auto-select; `required_approving_review_count` 0-6; user/team restrictions are org-only.] A solo owner cannot self-approve, hence 0 required reviews. Optionally set Settings, Actions, "require approval for first-time contributors" because the repo is public.

### ci.yml skeleton (generic npm scripts only)
```yaml
name: CI
on: { pull_request: {}, push: { branches: [main] } }
jobs:
  test:        # ubuntu-latest, node from .nvmrc, `npm ci --ignore-scripts`, `npm run apply:patches`,
               # `npm rebuild better-sqlite3`, 4 shards via NODE_OPTIONS=--test-shard=N/4, `npm test`
  typecheck:   # `npm run typecheck`
  windows-build: # windows-latest, ilammy/msvc-dev-cmd@v1, SKIP_INSTALL_APP_DEPS=1 npm ci, install-app-deps,
               # empty .env, `npm run build:win -- --publish never --config electron-builder.unsigned-win.json`
  Gate:        # needs: [test, typecheck, windows-build]; if: always(); fails unless all three succeeded
```
Pin actions by SHA as upstream does: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`. Latest releases checked via `gh`: checkout v7.0.1, setup-node v7.2.0, cache v6.1.0, upload-artifact v7.0.2, ilammy/msvc-dev-cmd v1.13.0. [VERIFIED: gh api]. Upstream's Windows job also installs `@rollup/rollup-win32-x64-msvc lightningcss-win32-x64-msvc @tailwindcss/oxide-win32-x64-msvc --no-save` and caches `resources/bin`; copy that. Upstream's Linux test job uses `ELECTRON_OVERRIDE_DIST_PATH=/tmp` and `REQUIRE_DB_TESTS=1`. [VERIFIED: upstream `build-and-notarize.yml` read]. Optional non-required `quality-check` job (lint, format, i18n, registry).

### Demonstrating a blocked PR (success criterion 5)
1. Branch `ci-gate-demo` adding `test/promptengine/gate-demo.test.ts` containing `assert.fail("deliberate")`.
2. Open a PR; show `gh pr checks` red and `gh pr view --json mergeStateStatus` equal to `BLOCKED`.
3. Show `gh pr merge` refused, and `git push origin HEAD:main` rejected (admin enforcement on).
4. Close the PR unmerged; delete the branch. Also record the same demo for the Windows leg (e.g. a typecheck error is quicker than a Windows failure; the Windows build failing is covered because `Gate` needs it).

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Required check by job name list (`contexts`) | `checks[{context, app_id?}]` | `contexts` is deprecated [CITED: docs.github.com] |
| Subtree import | Plain copy + fetch-only remote | Smaller repo, easy cherry-pick |

**Deprecated/outdated:** ARCHITECTURE.md S1/S4/S9 anchors (see Seam Verification); the summary line in ARCHITECTURE that S9 edits `hotkeyValidator.ts:262` for Windows.

## Import Strategy and Attribution

- `git archive 34ff0ff... | tar -x` into the repo root, excluding: `openwhispr-mobile/` (about 80 MB, 1,347 files; FORK-03 deletes it), `.github/` (32 files, 20 workflows incl. `FUNDING.yml` with `buy_me_a_coffee: openwhispr`; replaced by our `ci.yml`), upstream `CLAUDE.md` (311 KB; relocate to `docs/upstream/CLAUDE.md`), upstream `README.md` (12.8 KB marketing; relocate to `docs/upstream/` and write a short own README), upstream `.gitignore` (merge). Verify with `diff -r` against a fresh archive extract.
- Keep upstream `LICENSE` (MIT, "Copyright (c) 2024 OpenWhispr Team") unchanged; optionally add our own copyright line beneath. `NOTICE` states: derived from OpenWhispr at commit 34ff0ff (v1.12.7), MIT, link. `THIRD_PARTY_NOTICES.md`: whisper.cpp MIT, llama.cpp MIT, sherpa-onnx Apache-2.0, MediaPipe Apache-2.0, kinivi technique credit (Apache-2.0, optional per Phase 4), **ffmpeg-static GPL-3.0-or-later** (see Q1), models fetched by the user. [VERIFIED for LICENSE text; licences of whisper.cpp/llama.cpp/sherpa-onnx per stack notes CITED: .claude/CLAUDE.md]
- Add a fetch-only remote: `git remote add upstream https://github.com/OpenWhispr/openwhispr.git && git remote set-url --push upstream DISABLED`.
- Import as its own commit and PR (huge diff, no logic) before the rebrand commit, so the rebrand diff is reviewable. 4,988 tracked files and 140 MB upstream; about 60 MB without mobile.

## FORK-DIFFS.md design

Three tables: (1) **Seams**: id, file, anchor (function, not line number), marker `PE-SEAM:Sn`, owning phase, stub behaviour. (2) **Strip freeze list**: every upstream path or directory scheduled for deletion/stubbing, with the owning phase (Phase 2 by default). (3) **Path ownership**: glob to one owning phase, most specific glob wins, taken from the ROADMAP ownership table. A resolver test asserts every `git ls-files` path resolves to exactly one owner and every seam marker in code matches a table row. Add a numbers-only guard test (no image/video extensions under `src/promptengine/**`, `test/promptengine/**`, `test/fixtures/gestures/**`) and `git check-ignore "Hand signles/Hand 1.png"` returns ignored. Phase 1 also records the deviations in this document (excluded `.github/`, relocated CLAUDE.md/README, removed workflow-reading test).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node 24 | `engine-strict`, `.nvmrc` | No (Node v22.23.4, npm 10.9.9) | - | `brew install node@24` or fnm/nvm; brew at `/opt/homebrew/bin`. The npm `node@24` package (v24.24.0) worked for experiments |
| Xcode CLT (swiftc, clang) | native helper compile on Mac | Yes | swiftc 6.3.3, clang 21 | - |
| Full Xcode `actool` | `Assets.car` via `compile-macos-icon.js` | No (CLT only) | - | Script skips gracefully; drop `CFBundleIconName`/`Assets.car` |
| `iconutil` / `sips` | `.icns` generation | Yes | - | `sips` cannot write `.ico`; small PNG-in-ICO script |
| gh CLI with admin on `Metdez/Prompt-engineer` | branch protection | Yes | - | - |
| Windows machine/CI runner | REL-02 Windows build | GitHub `windows-latest` (free for public repos) | - | Cannot be run locally |
| macOS arm64 | dev run | Yes (macOS 26.6) | - | - |

**Missing with no fallback:** none. **Not run here:** the app itself, a Windows build, CI on Linux/Windows, an electron-builder run, `npm install` of the MediaPipe pin, any network capture.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` via `node --import tsx --test` (tsx 4.x) |
| Config file | none; globs live in `package.json` `scripts.test` |
| Quick run command | `node --import tsx --test "test/promptengine/*.test.ts"` |
| Full suite command | `npm test` (20,136 tests, about 230 s locally, 4 shards in CI) |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| FORK-01 | Disabled facade output equals input for any string | property | `node --import tsx --test test/promptengine/passthrough.property.test.ts` | Wave 0 |
| FORK-01 | S2 config equals upstream's when modeBlock null | unit (harness) | `node --import tsx --test test/promptengine/seamS2.test.js` | Wave 0 |
| FORK-01 | Seven-entry mode list needs no code edit | unit | `node --import tsx --test test/promptengine/contracts.test.ts` | Wave 0 |
| FORK-01 | Seam markers match FORK-DIFFS table; every path has one owner | unit | `node --import tsx --test test/promptengine/forkDiffs.test.ts` | Wave 0 |
| FORK-01 | No image files under PE paths; `Hand signles/` ignored | unit | `node --import tsx --test test/promptengine/privacyGuard.test.ts` | Wave 0 |
| FORK-01 | Rebranded assertions (10 existing files) | existing | `npm test` | exists, must be edited |
| REL-02 | Failing test blocks merge; Windows build leg required | manual demo + CI | `gh pr checks`, `gh pr view --json mergeStateStatus` | demo branch |

### Sampling Rate
- **Per task commit:** quick run command plus `npm run typecheck`
- **Per wave merge:** `npm test`
- **Phase gate:** CI `Gate` green on the PR; first CI run establishes the real Linux baseline (local baseline 76 failures are environmental)

### Wave 0 Gaps
- [ ] `test/promptengine/*.test.ts` files above
- [ ] Widen test glob (the one-token change)
- [ ] Decide the Linux baseline: if CI shows pre-existing upstream failures, quarantine them in FORK-DIFFS rather than ignoring red

## Security Domain

### Applicable ASVS Categories (L1)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (accounts are removed in Phase 2) | - |
| V3 Session Management | no | - |
| V4 Access Control | yes (CI/branch) | Branch protection with `enforce_admins:true`; Actions approval for first-time contributors on a public repo |
| V5 Input Validation | yes | `validateModes` on the mode list and settings; runtime validation of data-driven config |
| V6 Cryptography | yes (limited) | Do not touch `secretCrypto.js` logic; rename keychain `SERVICE` only |
| V14 Config | yes | Pin actions by SHA; no secrets in CI; `Hand signles/` ignored; no `.env` committed |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Importing untrusted upstream scripts | Tampering | Archive copy by pinned SHA; verify with `diff -r`; no install run inside the clone |
| Supply chain (new pkg) | Tampering | Legitimacy audit; exact pin; human checkpoint for `@mediapipe/tasks-vision` |
| GPL dependency (ffmpeg-static) | Legal/policy | THIRD_PARTY_NOTICES plus owner decision (Q1) |
| Camera/face photos in a public repo | Information disclosure | `Hand signles/` git-ignored, numbers-only guard test |
| Shared keychain entry with real OpenWhispr | Info disclosure / Denial | Rename `SERVICE` |
| Fork CI executing PR code with secrets | Elevation | No secrets in `ci.yml`; require approval for first-time contributors |
| Upstream auto-update feed | Spoofing/Tampering | Repoint or disable `updater.js` feed |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | App id `io.github.metdez.promptengine` and protocol `promptengine` are acceptable | Rebrand | Id is frozen after v1 (TCC, AUMID); needs owner OK |
| A2 | Node 24 ships npm 11 | Pitfall 1 | Lockfile churn if npm differs |
| A3 | electron-builder excludes devDependencies from the asar by default | Standard Stack | `@mediapipe/tasks-vision` adds 69 MB to the package |
| A4 | electron-builder tolerates a missing `.env` extraResource and missing `from` paths (CI creates an empty `.env`) | ci.yml | Windows build fails; fix by creating the file |
| A5 | `npm_config_ignore_scripts=true npm run dev` skips predev for an explicit run | Pitfall 2 | Dev run does extra work; harmless |
| A6 | Real Linux/Windows CI baseline equals local baseline minus environmental failures | Validation | First CI run may reveal pre-existing red tests |
| A7 | Brew `node@24` is installable on the owner's Mac | Environment | Use fnm/nvm instead |
| A8 | Windows prebuild chain can run unmodified on `windows-latest` within time/cost limits | ci.yml | Need trimming; public-repo minutes are free |

## Open Questions

1. **ffmpeg-static GPL-3.0-or-later**
   - Known: it is a dependency, downloads an ffmpeg binary at install, is in `asarUnpack`; the project says "avoid GPL code".
   - Unclear: what uses it (likely meeting/audio features that Phase 2 deletes).
   - Recommendation: record it in THIRD_PARTY_NOTICES now; ask the owner whether to keep it until Phase 2 removes the consumer. Do not decide silently.
2. **App id, protocol, GitHub owner for `publish`/updater.** Needs owner confirmation of `io.github.metdez.promptengine` / `promptengine` before it freezes.
3. **S9 hotkey ownership.** ROADMAP gives Phase 1 "hotkey-slot lines"; Phases 2 and 8 own the files. Recommend Phase 1 only reserves a slot name/setting key and documents anchors. Owner/planner to confirm.
4. **Exclusions that CLAUDE.md says need owner consent:** excluding `.github/` and relocating upstream `CLAUDE.md`/README are deviations from "import the fork". They are mechanical and reversible but should be confirmed.
5. **Shared fakes file** (`src/promptengine/testing/fakes.ts`) is not in the ownership table; add it to FORK-DIFFS if used.
6. **Real baseline on Linux.** The first CI run decides whether any upstream tests must be quarantined.
7. **`openwhispr-mobile/` removal timing.** Excluded at import (saves 80 MB); FORK-03 (Phase 2) then has nothing to delete there; confirm this satisfies FORK-03 without the owner losing anything.

## Sources

### Primary (HIGH)
- upstream@34ff0ff source files named inline (read-only; `package.json`, `main.js`, `electron-builder.json`, `afterPack.js`, `useAudioRecording.js`, `audioManager.js`, `BaseReasoningService.ts`, `database.js`, `preload.js`, `hotkeyValidator.ts`, `hotkeyManager.js`, `secretCrypto.js`, `updater.js`, `installer.nsh`, workflows).
- Local runs in scratch copies: tsc, lint, format, i18n, registry verify, full test run, rebrand regression experiment, tsx glob experiments (Node 22.23.4 and 24.24.0).
- npm registry, `gsd package-legitimacy check` for `@mediapipe/tasks-vision`; `gh api` for action versions and repo permission/protection state.
- Project docs: ROADMAP.md, REQUIREMENTS.md, STATE.md, `.planning/research/ARCHITECTURE.md`, topics 05 and 20, sibling `03/04/05-RESEARCH.md`, `.claude/CLAUDE.md`.

### Secondary (MEDIUM)
- docs.github.com REST "Update branch protection" (page content, not executed against the repo).
- electron-userland/electron-builder#9529 (via project stack notes).

### Tertiary (LOW)
- None relied on.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, nothing new beyond a pin; legitimacy SUS flagged.
- Architecture and seams: HIGH, anchors read from source (three corrections found).
- Rebrand sites and test fallout: HIGH, measured in a scratch copy.
- CI and branch protection: MEDIUM, upstream workflow read and API docs cited, but no run on Linux or Windows runners and the PUT was not executed.
- Dev run on Mac: MEDIUM, prerequisites verified, the app was not launched.

**Research date:** 2026-12-20
**Valid until:** 2026-12-27 for the MediaPipe version/SUS data (fast-moving); 30 days for the rest.
