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
| S1 | `src/hooks/useAudioRecording.js` | `onStateChange` callback, next to `wasRecordingRef.current = isRecording` | Rising edge: `promptEngine.begin({source, micDeviceId})` (the mic upstream opened, `audioManager.cachedMicDeviceId`); falling edge: `promptEngine.end()`. Hooking the edge (not start/stop) covers Esc-cancel, force-stop and streaming fallbacks. | 1 |
| S1 | `src/hooks/useAudioRecording.js` | effect cleanup, `if (wasRecordingRef.current)` block | `promptEngine.end()` when the hook unmounts mid-recording (no state report there). | 1 |
| S2 | `src/helpers/audioManager.js` | `processWithReasoningModel`, the `ReasoningService.processText` config | For `inferenceScope === "dictationCleanup"` only: `modeInstruction: await promptEngine.modeBlock()` (null when disabled). | 1 |
| S3 | `src/services/BaseReasoningService.ts` → `src/config/prompts.ts` | `getSystemPrompt` passes `config.modeInstruction` to `getCleanupSystemPrompt`, which appends it last after a blank line (field `ReasoningConfig.modeInstruction`). No instruction = byte-identical upstream prompt. `wrapCleanupTranscript(text, withMode)` in `src/config/prompts/index.ts`, `ReasoningService.processText` and `local.ts` switches the transcript footer only when an instruction is present. Every provider builds its prompt via `config.systemPrompt \|\| ctx.getSystemPrompt(...)`. | 6 (landed by the prompt-layer PR #3) |
| S3 | `src/services/ai/inferenceProviders/local.ts` | `processText`, `hasCustomCleanupPrompt` passed to `getCleanupPromptProfile` | `\|\| !!config.modeInstruction`: with a mode instruction a tuned cleanup model gets the general prompt (which carries it) instead of its own profile. | 9 |
| S4 | `src/hooks/useAudioRecording.js` | `onTranscriptionComplete`, after snippet expansion, before `setTranscript` / save / `safePaste` | `promptEngine.finalize(...)`: `llmText: result.text` only when `result.cleanupApplied`, else `{rawTranscript: result.text, llmText: null}`; keeps `result.rawText` for "Copy original"; skipped for selection edits and assistant conversations. | 1 / 9 |
| S4 | `src/helpers/audioManager.js` | `processWithReasoningModel` success return; `_takePendingResultExtras`; `_requestStreamingCancellation` | `pendingCleanupApplied` set when a `dictationCleanup` call returns text, carried once as `result.cleanupApplied`, cleared on cancel. | 9 |
| S5 | `src/hooks/useAudioRecording.js`, `src/helpers/audioManager.js` | history save options; `saveTranscription` | `{mode, via}` from the finalize result (mode = library snippet id when a gesture picked one); omitted while Prompt Engine is off. | 9 |
| S6 | `src/helpers/database.js`, `src/types/electron.ts` | `ALTER TABLE` block; `saveTranscription` | Nullable `mode` and `via` columns (additive try/catch pattern); `via` accepts only `llm`/`snippet`/`passthrough`. `raw_text` already keeps the original. | 9 |
| S7 | `main.js` | after `require("./src/helpers/environment")`; `installManagedNetworkGuard` call in `startApp` | `registerAssetScheme` before ready; the guard's `isAllowed` also refuses MediaPipe telemetry (upstream's guard owns the session's one `onBeforeRequest` listener); `restrictMediaPermission(defaultSession, dev URL)`; `pe-asset://mediapipe/*` served from `resources/mediapipe` (dev) or `<resources>/mediapipe` (packaged) with `application/wasm`; IPC `pe-request-camera-access`. Helpers in `src/promptengine/main/privacy.js`. | 9 |
| S8 | `electron-builder.json`, `resources/mac/entitlements.mac.plist`, `package.json` | `extraResources`, `mac.extendInfo`; plist (both `entitlements` keys point at it); `pre*` scripts | `resources/mediapipe/` → `mediapipe/`; `NSCameraUsageDescription`; `com.apple.security.device.camera`; `npm run download:mediapipe` in `prestart`, `predev:main`, `prebuild`, `prebuild:mac`, `prebuild:win`, `prepack`, `predist`. | 9 |
| S11 | `preload.js` | `electronAPI` | `peRequestCameraAccess()` for the Settings camera switch and the onboarding camera step (macOS prompt; true elsewhere). | 9 |
| UI2 | `src/App.jsx`; `src/hooks/useAudioRecording.js` | dictation window root; S4 | `<PEOverlay/>` mount (it subscribes to the host for the chip); `setResult(promptEngine.lastResult())` after finalize for the toast. | 7 / 9 |
| UI3 | `src/components/SettingsPage.tsx` | settings sections | `<PromptEngineSettings/>` mount. | 7 |
| UI4 | `src/components/ui/TranscriptionItem.tsx` | under the transcript text | `<HistoryRowMode row={item}/>`: mode tag and "Copy original"; nothing for rows saved with Prompt Engine off. | 9 |
| UI5 | `src/components/onboarding/flow.ts`, `src/components/OnboardingFlow.tsx` | `OnboardingStepId` union, both routes, `STEP_ORDER`; `renderStep` switch, `choiceStep` | `"camera"` step after `dictation-hotkey` (in `STEP_ORDER` after `activation-mode`, so a session saved there reconciles as before). Old sessions never name it and still parse. The step owns its buttons: Allow asks the OS and sets `cameraAsked`; "Continue without camera" sets `cameraEnabled: false`. | teacher |
| UI6 | `src/helpers/windowConfig.js` | `PILL_WINDOW_SIZE` | Height 120 → 264: 144 px of transparent, click-through room above the pill for the camera preview in `<PEOverlay/>`. Bottom edge unchanged; still no resize at a recording edge. | preview |
| S11 | `src/helpers/ipcHandlers.js`, `preload.js`, `src/types/electron.ts` | next to `check-microphone-access`; `SYSTEM_SETTINGS_URLS` | `checkCameraAccess()` (OS status for the onboarding step) and `openCameraSettings()` (`Privacy_Camera`, `ms-settings:privacy-webcam`; deep links unverified). | teacher |

The real parts are composed in `src/promptengine/compose.ts` (capture with the gesture recogniser in its `confirmGesture` hook, `decide`, the prompt layer, settings parsed by `ui/useSettings.ts` from `pe.settings.v1`; nothing stored = off). `host.ts` builds the app instance from it.

Import-boundary rules (checked by `test/promptengine/host/seams.test.ts`): upstream may import `promptengine/host` and `promptengine/contracts`; every other import is listed below by exact file and path (no whole directories), and the guard test lists the same pairs.

UI mounts:

- `src/App.jsx` and `src/hooks/useAudioRecording.js` import `promptengine/ui/overlay` (UI2). Owner: 7 / 9.
- `src/components/SettingsPage.tsx` imports `../promptengine/ui/PromptEngineSettings` (UI3). Owner: 7.
- `src/components/ui/TranscriptionItem.tsx` imports `../../promptengine/ui/HistoryMode` (UI4). Owner: 9.
- `src/components/OnboardingFlow.tsx` imports `../promptengine/ui/CameraStep` (UI5). Owner: teacher.

Main-process exceptions, since the renderer facade cannot serve the main process:

- `src/helpers/windowManager.js` requires `../promptengine/hotkeys/reducer` (hotkeys PR #7). Owner: 8.
- `main.js` requires `./src/promptengine/main/privacy.js` (S7). Owner: 9.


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
| **`src/hooks/useAudioRecording.js`** | **S1, S4, S5, UI2** (+ two imports) | 1 / 9 |
| **`src/helpers/audioManager.js`** | **S2, S4, S5** (+ one import) | 1 / 9 |
| **`src/helpers/database.js`**, **`src/types/electron.ts`** | **S6**: `mode`, `via` history columns | 9 |
| **`main.js`**, **`preload.js`** | **S7**, **S11** | 9 |
| **`electron-builder.json`**, **`resources/mac/entitlements.mac.plist`**, **`package.json`** | **S8**: MediaPipe assets in the installer, camera usage string and entitlement, `download:mediapipe` in the build path | 9 |
| **`src/App.jsx`**, **`src/components/SettingsPage.tsx`**, **`src/components/ui/TranscriptionItem.tsx`** | **UI2, UI3, UI4** mounts | 7 / 9 |
| `src/components/SettingsModal.tsx`, `src/lib/settingsNav.ts`, `src/stores/settingsNavigationStore.ts`, `test/lib/settingsNav.test.js`, `design/tokens/colors.json`, `src/styles/theme-tokens.css` | Prompt Engine settings section in the nav; mode colour tokens | 7 |
| **`src/services/BaseReasoningService.ts`** | **S3** and `ReasoningConfig.modeInstruction` | 6 |
| **`src/config/prompts.ts`**, **`src/config/prompts/index.ts`**, **`src/services/ReasoningService.ts`**, **`src/services/ai/inferenceProviders/local.ts`** | **S3**: append the instruction; transcript footer when an instruction is present | 6 |
| `model-registry/registry/local-gguf.json`, `src/models/modelRegistryData.json`, `src/models/registryMetadata.json`, `src/models/localSetupTable.json` | Local model catalogue: Qwen3.5 2B default | 6 |
| `scripts/pe-eval-rewrite.mjs` | Rewrite eval | 6 |
| `scripts/download-mediapipe.js`, `scripts/mediapipe-pins.json` | MediaPipe asset download, SHA-pinned | 3 |
| `main.js`, `src/helpers/hotkeyManager.js`, `src/helpers/defaultHotkeys.js` (new; the default table main and `src/utils/hotkeys.ts` share), `src/utils/hotkeys.ts`, `test/helpers/hotkeyStartup.test.js`, `src/helpers/windowManager.js`, `src/helpers/globeKeyManager.js`, `src/helpers/windowsKeyManager.js`, `resources/macos-globe-listener.swift`, `resources/windows-key-listener.c`, `src/components/settings/HotkeysSection.tsx`, `src/locales/*/translation.json` (12 files) | Alt+Space toggle plus right-modifier hold | 8 |
| `test/components/localSetupSettings.test.js`, `test/components/localSetupStep.test.js`, `test/components/openwhisprLocalModels.test.js`, `test/config/localSetup.test.js` | Upstream tests updated for the catalogue change | 6 |
| `package.json`, `package-lock.json`, `electron-builder.json`, `main.js`, `cleanup.js`, `src/index.html`, `src/helpers/autoStartPolicy.js`, `src/helpers/secretCrypto.js`, `src/helpers/menuManager.js`, `resources/nsis/installer.nsh`, `src/locales/*/translation.json` (12 files) | Rebrand: name `Prompt Engine`, package `prompt-engine`, app id `io.github.metdez.promptengine`, scheme `promptengine`, keychain service, ad-hoc mac identity; installer no longer deletes `~/.cache/openwhispr`. Model and app caches live in `~/.cache/prompt-engine` (Windows ASCII fallback `%ProgramData%\PromptEngine\cache`); the uninstaller and wipe scripts clean that folder only. Strings naming upstream-run services (OpenWhispr Cloud, its GitHub App, its model list, its models, its invoices) keep "OpenWhispr". | 1 |
| `test/components/localOffInstalledModels.test.js`, `test/components/meetingRecordingMountSaver.test.js`, `test/helpers/autoStartPolicy.test.js`, `test/helpers/cleanupFailureToast.test.js`, `test/helpers/connectors/salesforceConnector.test.js`, `test/helpers/hotkeyActivationMode.test.js`, `test/helpers/hotkeyModeInfoIpc.test.js`, `test/helpers/hotkeyModifierOnlyNative.test.js`, `test/helpers/menuManager.test.js`, `test/helpers/singleInstanceStartup.test.js`, `test/helpers/useAudioRecordingInterruptedRecovery.test.js` | Upstream tests updated for the rebrand | 1 |
| **`src/components/onboarding/flow.ts`**, **`src/components/OnboardingFlow.tsx`**, **`src/helpers/ipcHandlers.js`**, **`preload.js`**, **`src/types/electron.ts`**, `test/components/onboardingFlow.test.js` | **UI5** camera onboarding step; **S11** camera status IPC and System Settings link; route and progress counts in the upstream test | teacher |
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
