# 18 — Windows (research, 2026-12-20)

Source tree read-only: `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src` (abbrev. `OW/`). Tags: **[V]** verified in source or a fetched page; **[U]** unverified, from background knowledge.

## 1. How OpenWhispr builds Windows

**Native helpers — mixed: compile-first, download fallback, or CI-compile.**
- `windows-key-listener.c`: `scripts/build-windows-key-listener.js` (header, lines 1-10) tries local `cl` first, then falls back to downloading a prebuilt zip. The download script hardcodes `REPO = "OpenWhispr/openwhispr"` and tag prefix `windows-key-listener-v` (`scripts/download-windows-key-listener.js:21-25`). **[V] A fork inherits a download fallback pointing at upstream's releases; repoint it or always compile.** Dedicated workflow `.github/workflows/build-windows-key-listener.yml` runs on `windows-latest`: `ilammy/msvc-dev-cmd` + `cl /O2 ... user32.lib`, plus a native unit test (`test/native/windowsKeyListenerHotkey.c`), then publishes a release zip on `main`.
- `windows-fast-paste.c`: **downloaded prebuilt** in the release job (`release.yml` "Download windows-fast-paste.exe" step, in the `build-windows` job at line 307+). Has its own workflow `build-windows-fast-paste.yml`.
- `windows-mic-listener.c`, `windows-system-audio-helper.c`: **compiled inline** in `release.yml` with `cl` (lines ~389-399). `windows-text-monitor.c`, `windows-meeting-chat.c`: own workflows. Strip candidates for us: mic-listener, system-audio, meeting-chat, text-monitor (meetings/Dictation-context features).
- All helpers ship via `electron-builder.json` extraResources `windows-*` globs (lines 138-143).

**Windows-only code paths** [V]: `clipboard.js` has `win32_fast` (native exe, 10 ms delay) vs `win32_pwsh` (PowerShell fallback, 40/500 ms) paste paths (`src/helpers/clipboard.js:29-30, 58, 1210, 1607-1649`); `main.js:153` `setAppUserModelId`; `tray.js` windowsTrayIdentity; `ipcHandlers.js:9396` opens `ms-settings:privacy-microphone` (a camera equivalent `ms-settings:privacy-webcam` is [U], easy to add).

**CI that touches Windows** [V]: the `tests` job is **ubuntu-only, 8 shards** (`release.yml:74-80`); Windows is exercised only by (a) native compile + hotkey-parse test, (b) the full `build:win` electron-builder run in release (`release.yml:307-460`). **No Playwright, no `--use-fake-device` anywhere** (grepped `.github`, `test`, `package.json`). So upstream has zero automated Windows runtime test of the Electron app — we must add one.

**Signing** [V]: `electron-builder.json:192-201` uses `azureSignOptions` (Azure Trusted Signing) + `forceCodeSigning: true`; `electron-builder.unsigned-win.json` extends it with signing off. Our project has no signing budget → use the unsigned variant, drop the Azure env vars from the workflow.

**Binaries (STT / LLM)** [V]:
- llama-server: `scripts/download-llama-server.js:28-37` pulls `ggml-org/llama.cpp` release `llama-*-bin-win-cpu-x64.zip` (tag pinned `b12110`, `src/helpers/llamaCppRelease.js:2`), plus MSVC runtime DLLs copied in (no VC++ redist assumption). Bundled build = **CPU only**.
- Vulkan: `llama-b12110-bin-win-vulkan-x64.zip` with pinned SHA-256 (`llamaCppRelease.js:13-28`), re-signed via `sign-llama-vulkan-windows.yml` and **downloaded at runtime** as an optional "pack" through `src/helpers/gpuBinaryManager.js` (whisper CUDA, whisper Vulkan, llama Vulkan; CUDA/Vulkan are alternatives per engine, line ~470). No llama CUDA.
- whisper.cpp: `whisper-server-win32-x64-cpu.exe` (`scripts/download-whisper-cpp.js:35-38`, 0.0.10+ bundles MSVC DLLs). sherpa-onnx (Parakeet etc.) win32-x64 exes also bundled. No ARM64 Windows binaries seen.

## 2. Windows behaviours (web + source)

**UIPI / elevated targets** [V web: MS Learn SendInput; SO 17645204]: SendInput "fails when blocked by UIPI" — input only reaches equal-or-lower integrity windows. Failure is silent-ish (returns count 0 only sometimes; Macro-Deck issue #1721 shows apps dropping it unnoticed). `windows-fast-paste.c:259-272` returns nonzero on short `SendInput`, but I found no elevation detection. Mitigation: compare foreground-process integrity with `OpenProcessToken`/`GetTokenInformation(TokenElevation)`; on mismatch leave text on clipboard and toast "Copied — press Ctrl+V". Don't ship `uiAccess` (needs signed binary in Program Files).

**Terminals** [V source]: `windows-fast-paste.c:36-57` sends **Ctrl+Shift+V** for window classes `ConsoleWindowClass`, `CASCADIA_HOSTING_WINDOW_CLASS`, mintty, Alacritty, wezterm, kitty, etc., and by exe name for Electron terminals (termius, tabby, wave, rio). **Gaps [V by absence]: VS Code integrated terminal and Cursor/Windsurf (class `Chrome_WidgetWin_1`, exe `Code.exe`) are not in the list → get Ctrl+V.** VS Code terminal accepts Ctrl+V paste by default [U]; Windows Terminal binds both Ctrl+V and Ctrl+Shift+V to paste [U, MS terminal docs; issue #13403 confirms Ctrl+V pastes by default]. Since our first user is Claude Code in a terminal: Ctrl+V works in WT and VS Code; classic conhost with QuickEdit/legacy mode needs Shift+Insert-like behaviour [U]. WSL inside WT inherits WT's key handling; multi-line paste warnings (WT issue #2240) can pop a confirm dialog on newline-containing text — **our rewritten prompts are multi-line** [V: WT warns on multiline, U on exact default]. Mitigation: test paste of a 5-line prompt in WT + PowerShell + WSL + VS Code on a real box; consider bracketed-paste (WT supports it for WSL shells [U]).

**Right Alt = AltGr** [V source]: on AZERTY/QWERTZ/Spanish layouts Right Alt emits synthetic Left Ctrl + Right Alt. `windows-key-listener.c:118-132, 181-185, 301-313` already detects the synthetic Ctrl (`IsAltGrCtrl`) so it does not satisfy Ctrl+Alt combos (issue #2762 referenced). **But** a lone-`RightAlt` push-to-talk still fires the synthetic Ctrl, and apps that see Ctrl+Alt+<char> (e.g. typing `@`) are disturbed if we ever swallow the key. Also holding AltGr while talking types nothing but can trigger menu-bar focus on release (Alt tap activates menus) [U]. Mitigation: never swallow RMENU events; add Right-Ctrl and a Caps/F-key alternative in settings; default to the listener's existing AltGr logic and test with a German layout on CI via `LoadKeyboardLayout` in a native test [U idea].

**Alt+Space** [U — search returned nothing relevant]: Windows binds Alt+Space to the window system menu (Restore/Move/Close). Electron `globalShortcut` (RegisterHotKey) can claim it system-wide [U], which silently removes the system menu everywhere, and PowerToys Run / Raycast-style tools default to it, so conflicts are likely. OpenWhispr's hotkeyManager handles `"alt"` tokens (`src/helpers/hotkeyManager.js:68,113`) but I found no Alt+Space special case. Mitigation: default Windows toggle to something else (Ctrl+Alt+Space or F-key), keep Alt+Space optional with a conflict warning when `globalShortcut.register` returns false.

**IME** [U]: SendInput Ctrl+V bypasses IME composition for CJK users generally, but an active composition string can swallow the paste or commit garbage first. Low impact for founder audience; mitigate by sending nothing if IME composition is active (`ImmGetCompositionString`) — defer.

**Camera on Windows** [U, Chromium behaviour]: `getUserMedia` goes through Media Foundation. Failure modes: Settings → Privacy → Camera off (error `NotAllowedError`/`NotReadableError`), "Let desktop apps access camera" off, camera held exclusively by Teams/Zoom (`NotReadableError`), no camera present (`NotFoundError`), laptop physical shutter. Electron needs `session.setPermissionRequestHandler` to allow `media` [U]. Mitigation: map each error name to a toast + deep link `ms-settings:privacy-webcam`; run dictation without the signal layer if camera fails (never block paste).

**MediaPipe on Intel iGPU** [V partial: mediapipe issue #6296 — Web ImageSegmenter aborts rather than falling back when WebGL float-mask capability missing; #2458 Intel OpenGL build issue is native, not web]. Conclusion: GPU delegate on WebGL2 can hard-fail on some Intel/old drivers; WASM CPU delegate works everywhere. Mitigation: create landmarker with `delegate:"GPU"` in try/catch, retry `"CPU"`; persist the working choice; check `webgl2` + `EXT_color_buffer_float` first [U]. Electron blocklists GPUs → software WebGL (SwiftShader) is very slow [U]; so prefer CPU delegate and cap inference to ~15 fps.

**SmartScreen / Defender** [V web: MS Learn smartscreen-reputation; todesktop; DigiCert KB]: unsigned installers always show "Windows protected your PC"; reputation accrues per signed file/cert; **EV certs no longer grant instant reputation**. Azure Trusted Signing is cheapest path (~$10/mo, needs ≥3-year-old org identity [U]). Keyboard-hook binaries and unsigned SendInput helpers are classic heuristic false-positive bait [U] — upstream both signs and de-duplicates exes. For v1 free/open-source: ship unsigned, document "More info → Run anyway", publish SHA-256s, submit helper exes to Microsoft Defender false-positive portal [U], build helpers in public CI so provenance is checkable.

## 3. Testing Windows from GitHub Actions

- `windows-latest` runs an interactive desktop session; Playwright's `_electron.launch()` works there headfully (no xvfb needed; xvfb is the Linux trick — Playwright issues #2609, #13288 [V]: Electron has no headless mode). [U for Windows-runner specifics; widely used.]
- **No camera or mic on hosted runners** [U]. Use Chromium flags via `app.commandLine.appendSwitch` before `ready` (or `args` in `electron.launch`): `--use-fake-ui-for-media-stream` (auto-grant), `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture=path.y4m|.mjpeg`, `--use-file-for-fake-audio-capture=path.wav` [V flags exist: zenn.dev Playwright mock-video article, W3C mediacapture-automation]. Gate with env `PE_TEST_FAKE_MEDIA=1` so production never carries them. Feeding a recorded face clip tests MediaPipe→mode pipeline end-to-end, including WASM load under Electron 43.
- Run the Windows job on PRs touching `src/**`, helpers, or workflows: (1) `cl` compile + native hotkey test (copy upstream's), (2) `npm run build:win` unsigned, (3) Playwright smoke: launch packaged exe, fake media, assert toast. SendInput/UIPI/terminal paste cannot be asserted on the runner reliably (runner is elevated admin [U] — which is itself a test of "same integrity" only); write a native paste test that targets a spawned `notepad`/`conhost` window and reads back via UIA/`WM_GETTEXT`.
- Gap to accept: real IME, real Intel iGPU, AltGr layouts, and Windows Terminal need a human with a Windows box once before release.

## 4. Risk list (likelihood × impact → mitigation)

| # | Risk | L×I | Mitigation |
|---|------|-----|-----------|
| 1 | Zero Windows runtime CI upstream → regressions invisible from Mac | H×H | Windows PR job: compile helpers, unsigned build, Playwright + fake media smoke |
| 2 | Fork's helper download points at `OpenWhispr/openwhispr` releases | H×H | Always compile helpers in our CI (`cl`), delete download fallbacks, cache `resources/bin` |
| 3 | Camera denied/in use/absent → no signal layer | H×M | Error-name → toast + `ms-settings:privacy-webcam`; paste still works |
| 4 | Right-Alt PTT on AltGr layouts / menu-bar focus steal | M×H | Keep AltGr filter; alt PTT keys; test German layout |
| 5 | Alt+Space taken by system menu / PowerToys | H×M | Different Windows default; show registration failure |
| 6 | Paste into elevated app silently dropped | M×M | Detect elevation, fall back to clipboard + toast |
| 7 | VS Code/Cursor terminal not in terminal list; multiline paste prompts in WT | M×M | Add `Code.exe` etc. handling; manual matrix test; bracketed paste |
| 8 | SmartScreen warning kills installs; Defender flags hook exe | H×M | Document, SHA-256, Defender submission, Trusted Signing later |
| 9 | MediaPipe GPU delegate fails on Intel iGPU/blocklisted GPU | M×M | GPU→CPU try/catch fallback, persist, fps cap |
| 10 | Bundled llama-server CPU-only is slow on weak laptops | M×M | Offer Vulkan pack (existing mechanism); keep rewrite optional with snippet fallback |
| 11 | IME composition swallows paste | L×L | Defer |

**Not done:** no Windows execution, no `electron-builder.json` full read, did not verify whisper/sherpa download `REPO` constants, and Alt+Space/Camera/IME/runner-details are [U].
