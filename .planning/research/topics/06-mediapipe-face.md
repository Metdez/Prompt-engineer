# 06 — MediaPipe Face Landmarker in an Electron renderer

Researched 2026-12-20. **[V]** = verified against a source or by running a command. **[U]** = unverified, my inference or heuristic.

## 1. Version and API

- `@mediapipe/tasks-vision` latest is **1.5.0** (nightly 1.5.1-rc.20261220) **[V: `npm view`]**. The package is Apache-2.0. The repo `google-ai-edge/mediapipe` has ~38k stars and was last pushed 2026-12-18 **[V: `gh`]**. The project brief says "3.8 MB model"; I did not measure it.
- I unpacked the 1.5.0 tarball **[V]**. `wasm/` holds `vision_wasm_internal.{js,wasm}` (13.8 MB wasm), the `vision_wasm_module_internal.*` pair (ES-module build), and two `mask_tracker_*` pairs (18 MB each, not needed).
- `BaseOptions.delegate` is `"CPU" | "GPU"`. The default is CPU **[V: setup_web docs + `vision.d.ts`]**. The `.d.ts` has `outputFaceBlendshapes` and `outputFacialTransformationMatrixes`.

```ts
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
const fileset = await FilesetResolver.forVisionTasks("app-asset://mp/wasm"); // self-hosted dir, no CDN
const fl = await FaceLandmarker.createFromOptions(fileset, {
  baseOptions: { modelAssetPath: "app-asset://mp/face_landmarker.task", delegate: "CPU" },
  runningMode: "VIDEO", numFaces: 1,
  outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
});
// per tick (~10 Hz): timestamps must be strictly increasing
const r = fl.detectForVideo(videoEl, performance.now());
const bs = Object.fromEntries(r.faceBlendshapes[0]?.categories.map(c => [c.categoryName, c.score]) ?? []);
const m = r.facialTransformationMatrixes[0]?.data; // Matrix = {rows, columns, data:number[16]}
// on stop: fl.close()
```

- **Doc discrepancy [V]:** the docs example shows the matrix as nested arrays. The `.d.ts` type is `{rows, columns, data: number[]}`. Trust the type. Console-log it once in the spike.
- **Left/Right [V]:** `*Left`/`*Right` mean the subject's own face. A mirrored input swaps them. Feed the un-mirrored frame to the model and mirror only the preview.
- The output has 53 entries: `_neutral` at index 0, then the 52 ARKit names **[V: issue #4403 output dump + Python enum]**. `tongueOut` is always about 0 because the mesh has no tongue **[V: #4403]**. Only 51 of the names carry signal.

## 2. Bundling offline in Electron + Vite

- With no `WasmFileset`, MediaPipe fetches from `https://www.gstatic.com/mediapipe/`. Always pass an explicit fileset **[V: docs]**. Google's own docs say self-hosting is for "offline support or strict CSP".
- Copy `node_modules/@mediapipe/tasks-vision/wasm/*` into your static dir with a build step. Google's samples do this in `copy-wasm.js` **[V: mediapipe-samples-web]**. Do not import the wasm through a bundler. Issue #5961 notes the `new URL(..., import.meta.url)` trick does not work for esbuild-without-Vite **[V]**. The wasm must keep its original file names (the docs say "published without renaming").
- Only the `.js` loader and `.wasm` are needed. The `.task` model is fetched from `modelAssetPath`. Ship it in `resources/`. Download it once at build time from `https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/resolve/main/face_landmarker.task` (Google's agent docs list this URL) **[V]**. Alternatively, read the file in the main process and pass `modelAssetBuffer` (a `Uint8Array`). That sidesteps URL/protocol problems entirely.
- **`file://` vs custom protocol [U, not tested in Electron 43]:** the wasm loader uses `fetch` and `WebAssembly.instantiateStreaming`. Streaming needs `Content-Type: application/wasm`, and Chromium's `fetch` of `file://` is restricted. Recommended: register a privileged scheme (`protocol.registerSchemesAsPrivileged({scheme:'app', privileges:{standard:true, secure:true, supportFetchAPI:true}})`) and serve with `protocol.handle`, setting `application/wasm` on `.wasm`. In dev, Vite's server already sets the MIME type. Test the packaged build early, because this is the likeliest failure.
- No COOP/COEP headers are needed for vision tasks at the CPU delegate. The sample repo sets them for pthreads, and I did not confirm whether `vision_wasm_internal` needs `SharedArrayBuffer` **[U]**.
- Old issue #4140 ("holistic assets in Electron", legacy `@mediapipe/holistic`, closed stale with no fix) is the only Electron-specific issue I found. The failure was that `locateFile` URLs got prefixed with the app path **[V]**. It is a hint to always pass absolute URLs.

## 3. GPU vs CPU delegate

- **Recommendation: start with `delegate: "CPU"`.** At 10 fps on a 640×480 face the CPU cost is small, and CPU avoids every GPU failure mode below.
- GPU failure modes **[V]**:
  - #5970 (open): on an M1 MacBook Air, `StartGraph failed: kGpuService … emscripten_webgl_create_context() returned error 0`. It failed *even with `delegate:"CPU"`* for PoseLandmarker.
  - #4720: after a WebGL context loss the only recovery is to recreate the task. Listen for `webglcontextlost` and rebuild. Closed with that workaround.
  - #6442 (open, Python/Windows ARM64): the GPU delegate leaks about 0.15 MB per create/close. CPU stays flat. A single long-lived instance is fine. That is not the JS runtime, but it supports "create once, reuse".
  - #6433 (open): `HandLandmarker.close()` traps with `RuntimeError: index out of bounds` on Firefox when GPU creation silently fell back to CPU. This matters because the plan also uses a Gesture/Hand Landmarker. Wrap `close()` in try/catch.
- Per-platform GPU behavior in Electron on macOS (Metal/ANGLE) and Windows (D3D11/ANGLE) is **[U]**. I found no benchmark or issue for either.
- Run Face and Hand/Gesture tasks in one renderer, one `<video>`, one loop. Two WebGL contexts is the thing to avoid.

## 4. Hidden/background window **[U]**

I found no MediaPipe issue about hidden windows. Electron facts **[V]**: the Page Visibility state goes `hidden` when a window is minimized or hidden, and on macOS also when it is fully occluded. Chromium throttles `requestAnimationFrame` and timers then. `webPreferences.backgroundThrottling:false` / `webContents.setBackgroundThrottling(false)` is the switch. Issue #33703 reports that OffscreenCanvas-in-worker still did not update under it, and #52844 reports a blank view if you toggle it on a hidden `WebContentsView`.
Design for this: drive the loop with `setInterval(…,100)` (not rAF, which would stall), set `backgroundThrottling:false`, and keep the recording window `show:false` or tiny rather than minimized. Check `document.hidden` and `video.readyState`, and test with the window occluded on macOS.

## 5. The 52 blendshapes

```
browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight
cheekPuff cheekSquintLeft cheekSquintRight
eyeBlinkLeft/Right eyeLookDownLeft/Right eyeLookInLeft/Right eyeLookOutLeft/Right
eyeLookUpLeft/Right eyeSquintLeft/Right eyeWideLeft/Right
jawForward jawLeft jawOpen jawRight
mouthClose mouthDimpleLeft/Right mouthFrownLeft/Right mouthFunnel mouthLeft
mouthLowerDownLeft/Right mouthPressLeft/Right mouthPucker mouthRight
mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper
mouthSmileLeft/Right mouthStretchLeft/Right mouthUpperUpLeft/Right
noseSneerLeft noseSneerRight tongueOut
```
**[V: Python enum + easyfacelandmarker list]**.

### Published thresholds: almost none
- The only concrete one I found is `stack-chan` (1,961★, Apache-2.0). It uses a smile average of `mouthSmileLeft/Right`, **happy ≥ 0.35, back to neutral ≤ 0.20** (hysteresis) **[V]**. https://github.com/stack-chan/stack-chan/blob/825f0eca61d20d07409923d1154d576ff9f1c035/web/mediapipe/tracking.mjs
- `mediapipe_face_mesh` (Dart) suggests `(smileL+smileR)/2 > 0.5` for "smiling". The `face_detection_tflite` README maps `smilingProbability` to the same mean **[V]**.
- `vladmandic/human` (3.4k★, MIT) is the usual JS head-angle reference, but it uses its own mesh, not these blendshapes **[V]**.
- I found no popular repo with frown, confusion or nod thresholds for MediaPipe. A search for nod detection returned only a 1★ C++ repo and a StackOverflow question. Everything below is **[U] — starting points for the sensitivity slider, to calibrate on real faces.**

### Starting heuristics [U]
| Signal | Formula | Liberal start |
|---|---|---|
| frown/anger | `browDown=(browDownL+R)/2`; `frown=(mouthFrownL+R)/2`; `sneer=(noseSneerL+R)/2` | `browDown>0.35 ∨ (frown>0.3 ∧ browDown>0.2) ∨ sneer>0.3` |
| confusion | `browInnerUp`, `abs(browDownL-browDownR)`, `eyeSquint` | `browInnerUp>0.3 ∧ (asym>0.15 ∨ squint>0.3)`; add head roll >10° |
| pleasure | `smile=(smileL+R)/2`, `cheekSquint` | `smile>0.35` (stack-chan), with off at 0.2 |

`jawOpen` rises during speech, so it is a poor anger signal while the user is dictating. Use it for shouting only, if at all. Because the user talks the whole time, use the mean over the last ~1 s rather than per-frame values. Baseline against each user's first 2 s of neutral. Raw blendshapes bias by face shape, glasses and lighting. One GitHub issue (#4210) reports the right eye reading smaller than the left.

## 6. Head pose from the 4×4 matrix

The JS `Matrix.data` order is **[U for JS]**. The C++ `pose_transform_matrix().packed_data()` is column-major (issue #1642) **[V]**, and the Dart doc says column-major. Check with the sample: the translation, `(-0.37, 22.77, -65.12)` in the doc example, should land at indices 12–14.

```ts
// R[r][c] = d[c*4 + r]  (column-major, camera space, OpenGL-style axes)
function headPose(d: number[]) {
  const r12 = d[9], r02 = d[8], r22 = d[10], r10 = d[1], r11 = d[5];
  const deg = 180 / Math.PI;
  return {                                   // three.js 'YXZ' decomposition
    pitch: Math.asin(-Math.max(-1, Math.min(1, r12))) * deg,  // nod up/down
    yaw:   Math.atan2(r02, r22) * deg,                        // turn left/right
    roll:  Math.atan2(r10, r11) * deg,                        // ear-to-shoulder tilt
  };
}
```
Gimbal lock is not an issue for normal head ranges. Sign conventions (pitch up positive or negative, image mirrored or not) need a 30-second empirical check. Show the live angles in a debug overlay.

## 7. Nod and tilt detection (my design, no OSS reference found [U])

- **Nod:** keep a ~1.5 s ring buffer of `pitch`. Subtract a slow EMA baseline (α≈0.05). Count zero-crossings or direction reversals where the peak-to-peak swing is ≥ 8° and each half-swing takes 150–600 ms. Fire on **≥ 2 reversals within 1.5 s**. At 10 fps a nod gives roughly 3–6 samples per half-swing, which is enough. A shake is the same on `yaw`.
- **Tilt (research-first cue):** `|roll − baseline| > 12°` held for ≥ 600 ms. This is the same idea as easyfacelandmarker's `atan2` of the eye line, which is a landmark-based roll alternative **[V]**.
- **Long pause:** compute it from audio, not from the face.

## 8. Speed and CPU

- **No Electron or Face Landmarker benchmark found [U].** The only numbers I found are a Medium article on the older Pose Landmarker (CPU wasm 10–15 FPS, GPU 30+; full model ~30 ms on CPU, ~8 ms on GPU), which I could not verify as authoritative. Treat the Face Landmarker as ~15–40 ms per frame on CPU wasm on a modern laptop, to be measured in the spike.
- At 10 fps with a 10–40 ms inference budget, that is a 10–40% duty cycle on one core, and under 30 ms on typical modern hardware. This is the case for CPU: the inference time is smaller than the frame interval.
- Cut cost further by running on a ≤ 320×240 downscale (the model's input is 256×256 regardless; the face detector runs at 128×128 per the model table) **[V: model table]**, by running only during recording, and by calling `close()` at stop.
- Use `runningMode:"VIDEO"` for steady tracking: it only re-detects when tracking is lost. `IMAGE` mode resets tracking on each call (slower, jitterier) **[V: docs]**. `LIVE_STREAM` is not offered on web. Web tasks are synchronous, so pair VIDEO with your own timer **[V]**.
- 10 fps is fine for expressions. For nods it is borderline but workable (see §7). Go to 15 fps only if nod recall is poor.

## Decisions for the plan
1. CPU delegate, one long-lived `FaceLandmarker`, created at record start (or lazily once) and closed on idle.
2. Self-host the wasm with a copy step. Serve it from a privileged custom protocol, or pass `modelAssetBuffer` read in the main process.
3. First spike: load in a packaged Electron 43 build on both OSes, log `Matrix.data`, and time `detectForVideo`.
4. Thresholds ship as tunable defaults behind the sensitivity slider. They are not research-backed.
