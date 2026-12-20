# 01 — OpenWhispr architecture map (dictation flow + signal-layer seams)

Source: shallow clone of `OpenWhispr/openwhispr` @ `34ff0ff` (2026-12-18), read-only; nothing run. All paths relative to repo root. Line numbers are from that commit and will drift. "✔" = read in code; "?" = not checked.

## 1. End-to-end flow

| # | Stage | Owning code (path:line) | Process | IPC / link |
|---|---|---|---|---|
| 1 | Hotkey press | Combos: `src/helpers/hotkeyManager.js:640` (`registerGlobalShortcut` → Electron `globalShortcut`). Lone-modifier / key-up: `src/helpers/windowsKeyManager.js` (+`resources/windows-key-listener.c`), `globeKeyManager.js` (+`resources/macos-globe-listener.swift`), Linux evdev. Wired in `main.js:767-870`; push-hold timing in `main.js:2136-2210` | main + native helper child process | callbacks → `windowManager.sendToggleDictation()` (`windowManager.js:1163`), `sendStartDictation` (`:1247`), `sendStopDictation` (`:1256`) |
| 2 | Recording window | `mainWindow` = the "dictation panel" (`windowManager.js:166`, `MAIN_WINDOW_CONFIG` `windowConfig.js:179`); shown by `showDictationPanel` | main creates; renderer = dictation-panel window | main→renderer: `toggle-dictation`, `start-dictation`, `stop-dictation` (`preload.js:144,159,160`); consumed `src/hooks/useAudioRecording.js:1669,1842,1891` |
| 3 | Audio capture | `src/helpers/audioManager.js` — `getUserMedia` `:1072`, `MediaRecorder` `:1875/2260`, AudioWorklet streaming `:2192`. Driven by `useAudioRecording.js:538,566,660` | **dictation-panel renderer** | none (all in-renderer) |
| 4 | STT | Local Whisper: `audioManager.processWithLocalWhisper :3039` → `electronAPI.transcribeLocalWhisper` → `ipcHandlers.js:6174` (`transcribe-local-whisper`) → `whisper.js`/`whisperServer.js`. Parakeet: `:3254` → `ipcHandlers.js:6628`; `parakeet*.js`, sherpa-onnx. Cloud/streaming providers also present (strip) | main + spawned whisper.cpp / sherpa-onnx server | `ipcRenderer.invoke("transcribe-local-whisper" / "transcribe-local-parakeet", ArrayBuffer, opts)` (`preload.js:523`) |
| 5 | Cleanup / reasoning | Entry `audioManager.processTranscription :4190` → `processTranscriptionCore :4221` → `processWithReasoningModel :3606` → `src/services/ReasoningService.ts` → `ai/inferenceProviders/local.ts:20-80`. **System prompt built in the renderer**: `BaseReasoningService.getSystemPrompt` (`:72`) → `getCleanupSystemPrompt` (`src/config/prompts.ts:25`) → `appendDefaultCleanupLines` (`prompts/toneStyle.ts:187`). Falls back to raw text if the reply is blank (`audioManager.js:~4440`) | renderer builds prompt; main runs llama.cpp (`llamaServer.js`, `localReasoningBridge.js`) | `invoke("process-local-reasoning", text, model, agent, config{systemPrompt,…})` (`preload.js:847` → `ipcHandlers.js:8938`) |
| 6 | Paste | `useAudioRecording.js:1344` → `audioManager.safePaste :5750` → `electronAPI.pasteText` | renderer → main → native helper | `invoke("paste-text")` (`preload.js:131` → `ipcHandlers.js:5962`) → `src/helpers/clipboard.js:1079/1120`; mac `resources/macos-fast-paste.swift` (CGEvent ⌘V; Chromium targets get typed unicode instead, `CLAUDE.md`), Win `windows-fast-paste.c` |
| 7 | History write | `useAudioRecording.js:1104/1246` → `audioManager.saveTranscription :5848` → `electronAPI.saveTranscription` | renderer → main SQLite | `invoke("db-save-transcription")` (`preload.js:175` → `ipcHandlers.js:3395` → `database.js:3093`). Table `transcriptions(id,text,timestamp,created_at,raw_text,has_audio,audio_duration_ms,…)` `database.js:1403+`. Honors `dataRetentionEnabled` (`:5857`) |

Order caveat: result callback `onTranscriptionComplete` (`useAudioRecording.js:1077`) fires paste and save; the sequence between them is not strictly "paste then write" in every branch (`sameOwner` early-save path `:1104`). ✔

## 2. BrowserWindows (5 construction sites)

| Window | Created | Purpose | Route flag |
|---|---|---|---|
| Dictation panel (`mainWindow`) | `windowManager.js:166` | Always-on-top pill; **hosts audioManager, STT calls, cleanup prompt, paste calls** | plain URL (`utils/windowContext.ts`) |
| Control panel | `windowManager.js:1643` | Settings, history, onboarding | `?panel=true` |
| Notification window | `windowManager.js:2523` (`NOTIFICATION_WINDOW_CONFIG`, 416×84, frameless, unfocusable) | Meeting-notification overlay; a ready-made unfocusable toast surface (candidate for mode toast; ?) | `?meeting-notification=true` (`:2617`) |
| Agent window | `agentWindowManager.js:246` | Voice-agent chat (strip) | `?agent=true` |
| Permission guide | `permissionGuideManager.js:256` | Onboarding mac permission walkthrough | ? |

All load the same React bundle (`src/AppRouter.jsx`), so a hook added to the dictation-panel `App.jsx` runs only in window #1.

## 3. Smallest seams for a signal layer (webcam + MediaPipe in a renderer)

**Key fact:** recording, `getCleanupSystemPrompt`, `useSettingsStore` and `ReasoningService` all live in the *same* renderer (dictation panel). So signals need **no new IPC**.

1. **Publish seam — new zustand store** `src/stores/signalStore.ts` (precedent: 38 stores in `src/stores`, zustand ^5). A hook `useSignalLayer` mounted in dictation-panel `App.jsx` starts camera + MediaPipe on the `start-dictation`/`toggle-dictation` event (`useAudioRecording.js:1669/1842`) and stops on stop; writes `{mode, gesture, confidence}`. Zero edits to audioManager.
2. **Read seam — `consumeToneStyle`** (`audioManager.js:1536`, called at `:4412` for cleanup route). It already returns a `DictationToneStyle {appCategory, tone?, customStyle?}` that `appendToneStyleSuffix` (`prompts/toneStyle.ts:54`) turns into a hidden system-prompt suffix. Returning a `customStyle` string from the signal store = hidden instruction with ~3 changed lines. Caveat: `customStyle` appends `CUSTOM_STYLE_PRIORITY_INSTRUCTION` and tone gating (`isFillerOnly` `:1546`); a dedicated `modeInstruction` param on `appendDefaultCleanupLines` is cleaner but touches 3 signatures (`prompts.ts:25`, `BaseReasoningService:72`, `local.ts`) — and `local.ts:34-50` bypasses them for fine-tuned "profiles" (`cleanupPromptProfiles.ts`), so strip those.
3. **Fallback seam (LLM off)** — append snippet to `result.text` just before `safePaste` at `useAudioRecording.js:1344`; same hook point can fire the toast and attach `mode` to the history save (`:1104/1246`).
4. **History column** — additive `ALTER TABLE … ADD COLUMN mode` in the same try/catch pattern (`database.js:1410-1425`) + extra field in `saveTranscription` options (`preload.js:175`, `ipcHandlers.js:3395`).
5. **Toast** — reuse notification window (`:2523`) or in-panel `useToast` (`App.jsx:4`); ? not verified which suits.

## 4. Camera feasibility (verified from files)

- CSP in `src/index.html:16` restricts **only `img-src`** — no `script-src`/`worker-src`/`wasm`/`media` limit. ✔ (matches brief)
- **Missing for camera:** `electron-builder.json:185` has only `NSMicrophoneUsageDescription`; `resources/mac/entitlements.mac.plist:18` has only `device.audio-input`. No `NSCameraUsageDescription` / `com.apple.security.device.camera`. ✔ Must add. No `setPermissionRequestHandler` in main/helpers (grep empty) → Electron default allows media.
- Mic permission flow is `systemPreferences.askForMediaAccess("microphone")` (`ipcHandlers.js:9616`); needs a `"camera"` twin.

## 5. Language split, state, settings, tests

- **TS vs JS:** `src/` ≈ 1084 `.ts/.tsx` vs 464 `.js/.jsx`. All of **main** (`main.js`, `preload.js`, `src/helpers/*.js`) is plain JS CommonJS; renderer is mixed — the **critical dictation path is JS** (`audioManager.js` 8.7k lines, `useAudioRecording.js`), prompts/services/stores are TS. Typed bridge: `src/types/electron.ts`. `npm run typecheck` = `cd src && tsc --noEmit` (TS ^6). New code should be TS in `src/stores|hooks|services`.
- **Giant files:** `ipcHandlers.js` 23.7k lines, `audioManager.js` 8.7k, `database.js` 15.3k, `windowManager.js` 3.0k, `main.js` 2.9k, `preload.js` 1.9k, `hotkeyManager.js` 2.3k. Fork-strip will mostly be deleting branches inside these, not whole files.
- **State:** zustand stores; `settingsStore.ts` (`create` at `:2048`, `getSettings()` `:4133`) persists user settings to **renderer `localStorage`** (`:294-344`); API keys/secrets are separate in main (`environment.js`, `secretCrypto`); history is SQLite via `better-sqlite3` 12.11.1; `transcriptionStore.ts` mirrors history for the UI. Cross-window sync is via main broadcast (`windowBroadcast.js`) — ? exact channels for settings not mapped.
- **Tests:** `npm test` = `node --import tsx --test "test/**/*.test.js" "model-registry/test/*.test.cjs"` (`package.json:81`). ~1515 test files outside mobile; `test/{components,helpers,hooks,stores,services,config,locales,native,…}` mirrors `src/`. Node built-in runner, no jest/vitest. `npm run lint` = eslint root + `src`.
- **Docs for agents:** `CLAUDE.md` (huge, authoritative), `DEBUG.md`.

## 6. Surprises / corrections to the brief

- Brief says paste/hotkey helpers etc. ✔; **`CLAUDE.md` says Electron 41, `package.json:116` says ^43.8.3** — trust package.json.
- Camera entitlement and Info.plist string absent — must be added (brief already flags).
- "Cleanup step" is **renderer-built, main-executed** — the injection point is renderer code, not main.
- `prestart` runs `compile:native` + many `download:*` (sherpa-onnx, yt-dlp, qdrant, embedding model…) (`package.json:28`) — a fork-strip must prune these or dev builds stay heavy; native helpers need Xcode/MSVC toolchains.
- Multi-account/sync logic pervades `database.js` (`account_id`, tombstones, `legacy_unattributed`) — stripping sync means untangling history schema too.
- Not verified: whether local-LLM cleanup is enabled by default; analytics defaults; exact `?` items above.
