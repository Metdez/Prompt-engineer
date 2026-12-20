# FORK-DIFFS

How Prompt Engine differs from upstream OpenWhispr, and who owns what.

## Upstream pin

- Upstream: https://github.com/OpenWhispr/openwhispr (MIT)
- Pinned commit: `34ff0ff1f924b51e448237483fc3c46e6e3b1b23` (v1.12.7)
- Imported in our commit `7525d6b` (verbatim `git archive`, minus `openwhispr-mobile/` and `.github/`; upstream `CLAUDE.md` and `README.md` moved to `docs/upstream/`). Attribution is in `NOTICE`.

## Seams

Upstream code reaches Prompt Engine only through `src/promptengine/host.ts` (the K4 `PromptEngineHost` facade, `promptEngine` instance) and the `modeInstruction` config field. Each edit is marked in the code with `// PE-SEAM S<n>`; `grep -rn "PE-SEAM" src main.js preload.js` lists them. With Prompt Engine disabled (the default: no `pe.settings.v1` in localStorage, or `enabled: false`) every seam returns upstream's own value; `test/promptengine/host/` checks this.

| Id | File | Function / anchor | What it does | Owner |
|----|------|-------------------|--------------|-------|
| S1 | `src/hooks/useAudioRecording.js` | `onStateChange` callback, next to `wasRecordingRef.current = isRecording` | Rising edge: `promptEngine.begin({source})`; falling edge: `promptEngine.end()`. Hooking the edge (not start/stop) covers Esc-cancel, force-stop and streaming fallbacks. | 1 |
| S1 | `src/hooks/useAudioRecording.js` | effect cleanup, `if (wasRecordingRef.current)` block | `promptEngine.end()` when the hook unmounts mid-recording (no state report there). | 1 |
| S2 | `src/helpers/audioManager.js` | `processWithReasoningModel`, the `ReasoningService.processText` config | For `inferenceScope === "dictationCleanup"` only: `modeInstruction: await promptEngine.modeBlock()` (null when disabled). | 1 |
| S3 | `src/services/BaseReasoningService.ts` → `src/config/prompts.ts` | `getSystemPrompt` passes `config.modeInstruction` to `getCleanupSystemPrompt`, which appends it last after a blank line (field `ReasoningConfig.modeInstruction`). No instruction = byte-identical upstream prompt. `wrapCleanupTranscript(text, withMode)` in `src/config/prompts/index.ts`, `ReasoningService.processText` and `local.ts` switches the transcript footer only when an instruction is present. Every provider builds its prompt via `config.systemPrompt \|\| ctx.getSystemPrompt(...)`. | 6 (landed by the prompt-layer PR #3) |
| S4 | `src/hooks/useAudioRecording.js` | `onTranscriptionComplete`, after snippet expansion, before `setTranscript` / save / `safePaste` | `result.text = (await promptEngine.finalize({rawTranscript: result.rawText ?? result.text, llmText: result.text})).text`; skipped for selection edits and assistant conversations. | 1 |

Known gaps for later phases (not edits yet):

- `src/services/ai/inferenceProviders/local.ts`: the tuned cleanup-profile path (`getCleanupPromptProfile`, top of `processText`) builds its own prompt and still bypasses S3 when a tuned model is selected. Phase 6 should add `|| !!config.modeInstruction` to its bypass check.
- S4 passes `llmText: result.text` whether or not cleanup ran; upstream has no "cleanup applied" flag. Phase 9 adds one through `_takePendingResultExtras` in `audioManager.js`.
- Import-boundary exception (main process): `src/helpers/windowManager.js` requires `../promptengine/hotkeys/reducer` (hotkeys PR #7) for the hold lifecycle. The renderer facade cannot serve the main process; the guard test lists this one path by name. Owner: 8.
- Import-boundary exceptions (UI mounts): `src/App.jsx` → `ui/overlay` (UI2), `src/components/SettingsPage.tsx` → `ui/PromptEngineSettings` (UI3), `src/components/OnboardingFlow.tsx` → `ui/CameraStep` (UI4). A React component cannot go through the K4 facade. Owner: 7 / teacher ticket.
- UI4: `src/components/onboarding/flow.ts` adds the `"camera"` step to the closed `OnboardingStepId` union, both routes (after `dictation-hotkey`) and `STEP_ORDER` (after `activation-mode`, so old sessions reconcile as before); `OnboardingFlow.tsx` renders it and hides the shell Continue. Sessions saved before the change still parse (`test/promptengine/ui/cameraOnboarding.test.js`); `test/components/onboardingFlow.test.js` route and progress counts updated.
- S11 (camera permission): `request-camera-access`, `check-camera-access`, `open-camera-settings` in `src/helpers/ipcHandlers.js`, exposed in `preload.js` and typed in `src/types/electron.ts`.
- S5/S6 (mode in history), S7 (session permission handlers) and S8 (camera plist/entitlement) are not wired yet.

## Upstream files we have edited

Generated, not hand-written. Regenerate with:

```sh
git diff --stat 7525d6b -- . ':!src/promptengine' ':!test/promptengine' ':!.planning' ':!FORK-DIFFS.md'
```

As of this commit (seam rows in bold; everything else is listed for the area that made it):

| File | Why | Area |
|------|-----|------|
| `.claude/CLAUDE.md`, `CLAUDE.md` | Our project instructions (upstream's are in `docs/upstream/`) | 1 |
| `.gitignore` | Our ignores (owner photos, build output) | 1 |
| `package.json`, `package-lock.json` | Test glob `test/**/*.test.{js,ts}`; MediaPipe pin and scripts | 1 / 3 |
| `tsconfig.json` | New: strict typecheck for `src/promptengine/**` and its tests | 1 |
| **`src/hooks/useAudioRecording.js`** | **S1, S4** (+ one import) | 1 |
| **`src/helpers/audioManager.js`** | **S2** (+ one import) | 1 |
| **`src/services/BaseReasoningService.ts`** | **S3** and `ReasoningConfig.modeInstruction` | 6 |
| **`src/config/prompts.ts`**, **`src/config/prompts/index.ts`**, **`src/services/ReasoningService.ts`**, **`src/services/ai/inferenceProviders/local.ts`** | **S3**: append the instruction; transcript footer when an instruction is present | 6 |
| `model-registry/registry/local-gguf.json`, `src/models/modelRegistryData.json`, `src/models/registryMetadata.json`, `src/models/localSetupTable.json` | Local model catalogue: Qwen3.5 2B default | 6 |
| `scripts/pe-eval-rewrite.mjs` | Rewrite eval | 6 |
| `scripts/download-mediapipe.js`, `scripts/mediapipe-pins.json` | MediaPipe asset download, SHA-pinned | 3 |
| `main.js`, `src/helpers/hotkeyManager.js`, `src/helpers/windowManager.js`, `src/helpers/globeKeyManager.js`, `src/helpers/windowsKeyManager.js`, `resources/macos-globe-listener.swift`, `resources/windows-key-listener.c`, `src/components/settings/HotkeysSection.tsx`, `src/locales/*/translation.json` (12 files) | Alt+Space toggle plus right-modifier hold | 8 |
| `test/components/localSetupSettings.test.js`, `test/components/localSetupStep.test.js`, `test/components/openwhisprLocalModels.test.js`, `test/config/localSetup.test.js` | Upstream tests updated for the catalogue change | 6 |
| `package.json`, `package-lock.json`, `electron-builder.json`, `main.js`, `cleanup.js`, `src/index.html`, `src/helpers/autoStartPolicy.js`, `src/helpers/secretCrypto.js`, `src/helpers/menuManager.js`, `resources/nsis/installer.nsh`, `src/locales/*/translation.json` (12 files) | Rebrand: name `Prompt Engine`, package `prompt-engine`, app id `io.github.metdez.promptengine`, scheme `promptengine`, keychain service, ad-hoc mac identity; installer no longer deletes `~/.cache/openwhispr`. Strings naming upstream-run services (OpenWhispr Cloud, its GitHub App, its model list, its models, its invoices) keep "OpenWhispr". | 1 |
| `test/components/localOffInstalledModels.test.js`, `test/components/meetingRecordingMountSaver.test.js`, `test/helpers/autoStartPolicy.test.js`, `test/helpers/cleanupFailureToast.test.js`, `test/helpers/connectors/salesforceConnector.test.js`, `test/helpers/hotkeyActivationMode.test.js`, `test/helpers/hotkeyModeInfoIpc.test.js`, `test/helpers/hotkeyModifierOnlyNative.test.js`, `test/helpers/menuManager.test.js`, `test/helpers/singleInstanceStartup.test.js`, `test/helpers/useAudioRecordingInterruptedRecovery.test.js` | Upstream tests updated for the rebrand | 1 |
| **`src/components/onboarding/flow.ts`**, **`src/components/OnboardingFlow.tsx`**, **`src/helpers/ipcHandlers.js`**, **`preload.js`**, **`src/types/electron.ts`**, `test/components/onboardingFlow.test.js` | **UI4** camera onboarding step; **S11** camera permission IPC; route and progress counts in the upstream test | teacher |
| `test/components/directionalContentPolicy.test.js`, `test/components/meetingHotkeyClear.test.js`, `test/components/settingsSpeechOwnership.test.js`, `test/helpers/controlPanelReopen.test.js`, `test/helpers/hotkeyActivationMode.test.js`, `test/helpers/hotkeyEventLog.test.js`, `test/helpers/hotkeyStartup.test.js`, `test/helpers/windowManagerDictationWindow.test.js`, `test/native/windowsKeyListenerHotkey.c` (new) | Upstream tests updated or added for the hotkey change | 8 |

## Strip freeze list

Phase 2 deletes around these and never changes or removes them:

- Every line marked `// PE-SEAM`, the `import { promptEngine } from "../promptengine/host"` lines, `ReasoningConfig.modeInstruction`, and the `modeInstruction` / `withMode` lines in `src/config/prompts.ts`, `src/config/prompts/index.ts`, `ReasoningService.processText` and `local.ts`.
- The files that hold them must survive the strip: `src/hooks/useAudioRecording.js`, `src/helpers/audioManager.js` (`processWithReasoningModel`), `src/services/BaseReasoningService.ts` (`getSystemPrompt`), `src/config/prompts.ts` (`getCleanupSystemPrompt`).
- Everything under `src/promptengine/` and `test/promptengine/`.
- Phase 6's model-catalogue data and Phase 8's hotkey files (see ownership).

## Path ownership

One owner per path; the most specific entry wins. From `.planning/ROADMAP.md`.

| Path | Owner |
|------|-------|
| `src/promptengine/contracts.ts`, `src/promptengine/host.ts`, `src/promptengine/settings/**`, `test/promptengine/host/**`, seam lines S1-S8 and S11, `FORK-DIFFS.md`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, `.github/workflows/ci.yml`, test globs, `tsconfig.json`, app name, id and icons | 1 Foundation |
| Every other upstream file outside `src/promptengine/` (deletions, defaults, `src/updater.js`, `package.json` scripts, `electron-builder*.json`, `resources/mac/*.plist`, `.github/workflows/**` except `ci.yml`, `README.md`) | 2 Local-first fork |
| `src/promptengine/signals/**` (except gestures), `src/promptengine/main/**`, `scripts/download-mediapipe.js`, `resources/mediapipe/**`, `test/promptengine/signals/**`, `spikes/capture/**` | 3 Signal capture |
| `src/promptengine/gestures/**` (ROADMAP wrote `signals/gestures/**`; the code landed here), `tools/gesture-recorder/**`, `test/promptengine/gestures/**`, `test/fixtures/gestures/**` | 4 Gestures |
| `src/promptengine/engine/**`, `test/promptengine/engine/**` | 5 Mode engine |
| `src/promptengine/prompt/**`, `scripts/pe-eval-rewrite.mjs`, the eval set, `test/promptengine/prompt/**`, local model-catalogue data (registry data, setup table, cleanup prompt profiles) | 6 Prompt layer |
| `src/promptengine/ui/**`, `test/promptengine/ui/**`, `.planning/design/**` | 7 Interface |
| `src/promptengine/hotkeys/**`, `src/helpers/hotkeyManager.js`, `src/utils/hotkeyValidator.ts`, `HotkeysSection.tsx`, native key-listener sources, `test/promptengine/hotkeys/**` | 8 Hotkeys |
| Real parts injected into `createHost(...)` in `src/promptengine/host.ts`, S10 mount lines, any cross-area change from then on | 9 Integration |
| Engine default thresholds (from Phase 5 on), recorded timeline fixtures, release notes, the v1.0 tag | 10 Tuning and ship |

## Hotkey anchors (recorded, not edited)

Phase 8 owns every hotkey change. Anchors at the pinned commit:

- `src/utils/hotkeyValidator.ts`: `MAC_RESERVED_SHORTCUTS` (line 112; lists `Command+Alt+Space` at 142), `WINDOWS_RESERVED_SHORTCUTS` (163), `LINUX_RESERVED_SHORTCUTS` (215; holds `Alt+Space` at 262). Neither the Mac nor the Windows list reserves `Alt+Space`, so no validator edit is needed for the default hotkey.
- `src/helpers/hotkeyManager.js`: `this.slots = new Map()` (line 132) holds the hotkey slots; the global `activationMode` applies only to the dictation slot.
- `activationMode` branches: 24 in `src/helpers/hotkeyManager.js`, 7 in `src/helpers/windowManager.js`, 17 in `main.js`.

## Licence items to resolve

- `ffmpeg-static` (`package.json` dependency `^5.2.0`) is **GPL-3.0-or-later**. Imported unchanged; Phase 2 must remove or replace it before a release.
- OpenWhispr's `openwhispr-text-edit-*` models are AGPL-3.0: never ship or default to them (Phase 6).
- Keep upstream `LICENSE` (MIT, OpenWhispr Team) and `NOTICE` attribution intact.
