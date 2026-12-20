# 10 — Webcam capture in Electron 43 (macOS + Windows)

Legend: **[V]** verified against a fetched source (link given). **[U]** unverified: from memory or a single weak source, and needs a spike on real hardware. Research only; nothing was run inside Electron 43.

## 1. macOS permissions

**Required pieces [V]** ([Electron systemPreferences docs](https://www.electronjs.org/docs/latest/api/system-preferences), [BigBinary guide](https://www.bigbinary.com/blog/request-camera-micophone-permission-electron)):
- `NSCameraUsageDescription` in Info.plist. Without it the API is unusable and the prompt cannot show. With electron-builder: `mac.extendInfo`.
- Entitlement `com.apple.security.device.camera` in the entitlements plist, applied to the main app and, under hardened runtime, its helpers. The `.inherit` plist needs it too. [U: the exact helper split. Check that the current electron-builder defaults pass it to the Renderer helper.]
- Hardened runtime is on for notarization. OpenWhispr already ships with it, so reuse its entitlements file and add one key.

```xml
<key>com.apple.security.device.camera</key><true/>
<!-- mic entitlement com.apple.security.device.audio-input is already needed for dictation -->
```
```js
// electron-builder
mac: { extendInfo: { NSCameraUsageDescription: "Prompt Engine reads your expression and gestures locally while you hold the hotkey. No video is stored or sent." } }
```

**API behaviour [V]:**
- `systemPreferences.getMediaAccessStatus('camera')` returns `not-determined | granted | denied | restricted | unknown`. It works on macOS and Windows.
- `askForMediaAccess('camera')` is macOS only. It resolves a boolean.
- If access was already denied, no prompt appears. The promise resolves with the existing status, and the user must change it in System Settings > Privacy & Security > Camera.
- After a user flips the setting, an **app restart is required** for it to take effect. Build a "Restart to apply" path.
- Deep link to the pane: `shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Camera')` [U].

**Dev builds / TCC [partly V]:**
- The stock `Electron.app` in `node_modules` is only linker-signed with an unsealed bundle ([nimbalyst re-sign script](https://github.com/nimbalyst/nimbalyst/blob/b7d617cac98d1ed84d534d445f6086cd3251a3fe/scripts/resign-dev-electron.sh)). TCC attributes camera permission to the process that launched it, so in dev it often attaches to the terminal or IDE, or to `com.github.Electron`.
- Electron's own docs warn that unsigned or ad-hoc apps behave inconsistently, and that the OS cannot tell two builds apart across updates ([code-signing docs](https://www.electronjs.org/docs/latest/tutorial/code-signing)).
- **Surprise [V]:** electron-builder ≥ 26.0.13 ad-hoc signing (`identity: "-"`) produced apps where `getUserMedia` *resolves* with `readyState: "live"` but no frames arrive, no prompt appears, and the LED stays off. Unsigned builds (`identity: null`) worked ([electron-builder #9529](https://github.com/electron-userland/electron-builder/issues/9529)). Electron's earlier macOS reports describe a missing prompt on Monterey ([SO 72024011](https://stackoverflow.com/questions/72024011/electron-app-not-asking-for-camera-and-microphone-permission-on-macos-monterey)).
- **Implication:** a "stream is live" check is not enough. Treat "no frame within N ms" as failure (section 3).
- Updates: grants are keyed to code identity (bundle ID plus Developer ID team requirement). Proper Developer ID signing keeps the grant across auto-updates. Ad-hoc builds re-prompt or silently break [U, consistent with the code-signing docs].
- Reset a dev machine: `tccutil reset Camera <bundle-id>`.

## 2. Chromium permission handlers

Electron auto-grants nothing for `media` unless you allow it. Gate it to your own origin, and be explicit that `media` covers mic and camera.

```js
const ses = session.defaultSession;
const ok = (wc, perm) => perm === 'media' && wc.getURL().startsWith(APP_ORIGIN); // file:// or app://
ses.setPermissionRequestHandler((wc, perm, cb, details) =>
  cb(ok(wc, perm) && (details.mediaTypes ?? []).every(t => t === 'video' || t === 'audio')));
ses.setPermissionCheckHandler((wc, perm) => ok(wc, perm));
```
`details.mediaTypes` is `['video'|'audio']` [U: confirm field in Electron 43 types]. The Chromium layer prompt is separate from the OS (TCC) prompt. Call `askForMediaAccess('camera')` first, on the macOS settings screen and not on first hotkey press, so the OS dialog is not hidden behind other windows.

## 3. Windows

- `getMediaAccessStatus('camera')` reflects the global Windows 10/11 camera switch for win32 apps and returns `granted` on older Windows [V, same docs page]. The toggles are Settings > Privacy & security > Camera: *Camera access*, then *Let desktop apps access your camera*.
- There is no `askForMediaAccess` on Windows. If denied, `getUserMedia` rejects (`NotAllowedError` or `NotReadableError`) [U: which one depends on build, so test both]. Treat both as "unavailable".
- Deep link: `shell.openExternal('ms-settings:privacy-webcam')` [U].
- Not verified: some corporate devices disable the camera by policy or driver.

## 4. Camera in use / missing / lid closed

- **Windows: exclusive.** The first process to open the camera wins ([SO 65879713](https://stackoverflow.com/questions/65879713/mediadevices-getusermedia-throws-exception-on-windows-when-zoom-or-msteams): `NotReadableError: Could not start video source` while Zoom or Teams holds it). Many cameras on macOS can be shared. Treat a Zoom call on Windows as a normal case that falls back to audio-only. This matters for Claude Code users on calls.
- Fallback ladder:
  - `NotFoundError`, `OverconstrainedError`, `NotAllowedError`, `NotReadableError`, or no first frame within ~3 s → set `signals.camera = 'unavailable'`, record audio-only, show one quiet toast ("Camera busy, voice only").
  - Do not retry in a loop during a held recording.
- Lid closed or no camera: `enumerateDevices()` has no `videoinput`. Check this before calling `getUserMedia` (it is free). Also listen to `navigator.mediaDevices.ondevicechange`.
- Device selection: persist `deviceId` in settings. Use `{ deviceId: { ideal: saved } }` so a missing external camera falls back to the default and never throws. Labels are empty until permission is granted.

## 5. Constraints and stream start-up

```js
const stream = await navigator.mediaDevices.getUserMedia({
  video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 15 }, facingMode: 'user' },
  audio: false,
});
```
- `ideal` is the safe form. Chromium snaps to the nearest native mode (usually 640x480 or 640x360), so downscale in your canvas anyway. 320x240 is accepted by most UVC cameras; do not assume exact. The Face Landmarker model input is small, so 320x240 is plenty [U: accuracy for blendshapes at that size needs a spike].
- **Latency: unverified.** The brief's 300–1500 ms is plausible for warm USB/FaceTime cameras. First start after idle or a macOS wake can be slower. A verified outlier: **8–10 s plus `NotReadableError`** on Apple-silicon Ventura with an *x64 Electron build* ([electron#36523](https://github.com/electron/electron/issues/36523)). **Ship native arm64 builds.** Measure `t(getUserMedia call) → first rVFC callback` in a spike on both OSes and log it.
- Hold-to-talk strategy:
  - **Open on key-down, close on key-up** is the only option consistent with "camera only while recording" and the LED. The LED is hardware or OS driven. It lights while a capture session is open. Stopping all tracks turns it off.
  - `track.enabled = false` is **not** a release [U: on macOS the LED behaviour varies]. Use `track.stop()`.
  - Pre-warm option: create the page/window and load MediaPipe `.task` files at app start, keeping the stream closed. The expensive parts (model load, WASM init, GPU delegate) happen once. Only the camera open sits on the hotkey path.
  - Accept that the first 300–800 ms of speech has no video signal (mark `warmup`). Do not block recording on the camera.
  - Tap-to-toggle (hands-free) sessions open the same way.

## 6. Hidden / offscreen / unfocused windows (key risk)

- `webPreferences.backgroundThrottling: false` is documented ("throttle animations and timers when the page becomes background") [V: [BrowserWindow docs](https://electronjs.org/docs/latest/api/browser-window)].
- But it does **not reliably restore `requestAnimationFrame`** in a hidden window: [electron#9567](https://github.com/electron/electron/issues/9567) [V]. Also, a hidden window with throttling disabled can go blank or stop after minutes: [electron#42378](https://github.com/electron/electron/issues/42378) [V title only].
- `requestVideoFrameCallback` also stops when the page is not visible, because it follows the render cycle ([SO 77617828](https://stackoverflow.com/questions/77617828/requestvideoframecallback-not-firing-when-tab-in-background); a weak source, so [U]).
- **Recommended design (cheapest first):**
  1. Do not use `show:false`. Make a real `BrowserWindow` that is "visible" to the compositor but invisible to the user: `{ width: 1, height: 1, x: -10000 or on-screen corner, frame:false, transparent:true, skipTaskbar:true, focusable:false, show:true }` + `backgroundThrottling:false`. (On Windows, `showInactive()` avoids stealing focus from the target text field. That matters, because paste goes to the focused app.) [U: test occlusion on macOS Sonoma+ and Windows 11.]
  2. Drive processing from `setInterval(…, 1000/15)` calling `landmarker.detectForVideo(video, performance.now())`. At 10–15 fps the throttled timer limit (1 s) is the failure mode only if throttling is on.
  3. Fallback if (1) fails: capture in a Worker with `MediaStreamTrackProcessor` + `OffscreenCanvas` and run MediaPipe in the Worker. MediaPipe tasks-vision supports Workers via `importScripts`, but the ESM build is awkward [U].
- Test matrix: window hidden, 1x1, other app fullscreen, Mission Control, screen lock, macOS App Nap, Windows battery saver. Add `powerSaveBlocker.start('prevent-app-suspension')` during recording.

## 7. Sandbox + contextIsolation

The camera and WASM both run in the renderer, so sandbox + contextIsolation are fine. No Node is needed: `getUserMedia`, `WebAssembly`, WebGL all work in a sandboxed renderer [U: not run in v43, but nothing here needs Node]. Keep `sandbox:true`, `contextIsolation:true`, `nodeIntegration:false`.
- The page must be a secure context. `file://` or a custom protocol works [V: MDN says `file:///` counts].
- CSP must allow `wasm-unsafe-eval` and `blob:`/worker if you use workers. The brief says CSP already allows this.
- Load MediaPipe WASM and models from the app bundle (`asarUnpack` for `.wasm` and `.task`), never a CDN. Privacy requires no network.
- The renderer sends only small signal objects (numbers) to main via IPC. Never frames.

## Decisions for the plan

1. Open camera on hotkey-down, `track.stop()` on up. Pre-warm models. Camera is best-effort and never blocks audio.
2. Permission UX in settings: `getMediaAccessStatus` → `askForMediaAccess` on macOS; deep link to Settings on denied; restart note.
3. Real 1x1 non-focusable window with `showInactive()`, `backgroundThrottling:false`, `setInterval` loop. Spike this first.
4. Sign dev builds with a stable certificate (or at least test with a Developer ID build) before debugging camera "bugs".
5. Windows camera-busy is common. It must degrade to audio-only with a toast.
