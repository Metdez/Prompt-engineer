# 07 — Hand gestures (research, 2026-12-20)

Legend: **[V]** verified against a source I read today; **[U]** unverified / inference.

## 1. MediaPipe Gesture Recognizer (JS)

- Package `@mediapipe/tasks-vision` latest **1.5.0**, published 2026-12-18 (npm registry) **[V]**. Repo `google-ai-edge/mediapipe`: 38.2k stars, Apache-2.0, pushed 2026-12-18 **[V]**.
- Docs: <https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer>
- API: `GestureRecognizer.createFromOptions(vision, { baseOptions: { modelAssetPath: "gesture_recognizer.task", delegate: "GPU" }, runningMode: "VIDEO", numHands: 2 })`, then `recognizeForVideo(frame, tsMs)`. `numHands` defaults to **1**; set 2 for two-hand support **[V]**. Modes: IMAGE, VIDEO (sync, every frame), LIVE_STREAM (async, drops frames when busy). The docs list LIVE_STREAM among the modes, but the Web SDK page I read shows only IMAGE and VIDEO samples, so check whether JS offers LIVE_STREAM **[U]**.
- **Labels.** The docs list 8 category strings (7 gestures plus a "none" bucket), exactly: `None`, `Closed_Fist`, `Open_Palm`, `Pointing_Up`, `Thumb_Down`, `Thumb_Up`, `Victory`, `ILoveYou` **[V]**. There is no "wave" or "swarm".
- **Output per hand** (arrays indexed by hand): `gestures` (`Category[][]` with `categoryName` and `score` 0–1), `handedness` (Left/Right plus score), `landmarks` (21 image-space points) and `worldLandmarks`. Handedness flips if you pass a mirrored frame **[V]**.
- Tunables: `minHandDetectionConfidence`, `minHandPresenceConfidence` and `minTrackingConfidence` (all default 0.5), plus `cannedGesturesClassifierOptions.scoreThreshold` (default 0) **[V]**. For "liberal" detection, lower the thresholds.
- `customGesturesClassifierOptions` exists "if present in the model bundle", so a custom `.task` loads through the same `modelAssetPath` and the same JS class **[V]**.
- Benchmark: Pixel 6, FP16, CPU 16.8 ms and GPU 20.9 ms per frame **[V]**. That is mobile, not desktop.
- **Cost beside Face Landmarker: no authoritative figure found [U].** Both are separate WASM graphs. Face Landmarker is 3.8 MB and Gesture Recognizer 8.4 MB (from the brief). Reasonable plan: one shared `<video>`, both calls in one rAF loop, with hands run at ~15 Hz and face at ~10–15 Hz (interleave frames). **Spike needed** in Electron 43: measure ms/frame and check for WebGL context conflicts when two tasks use `delegate:"GPU"`.
- Sanity check on the brief: the brief says "7 built-in gestures". True, but code must handle the 8th label, `None`.

## 2. Custom gestures: three routes

### (a) MediaPipe Model Maker → custom `.task`
- Needs ~**100 images per class** and a mandatory **`none`** class (training will not run without it) **[V]**, per a walkthrough that cites Google's docs: <https://www.samproell.io/posts/ai/asl-detector-with-mediapipe-wsl/>. That post's example used 30 epochs, batch 32 and ~95% validation accuracy; the head is small, so training takes minutes on a laptop **[U]** (no timing quoted).
- Pipeline: `Dataset.from_folder` → `GestureRecognizer.create(hparams)` → `export_model()` writes `gesture_recognizer.task`. Docs say the custom head is a float, non-quantised model on top of MediaPipe's hand embeddings **[V]** (source: `model_maker/.../gesture_recognizer.py`).
- **Maintenance — a trap.** A Google maintainer wrote on 2026-06-25 that "MediaPipe Model Maker is now deprecated and is no longer actively maintained" and advised **Python 3.10 only** (Colab/Linux, or x86_64 under Rosetta on Apple Silicon): <https://github.com/google-ai-edge/mediapipe/issues/5214> **[V]**. PyPI `mediapipe-model-maker` last release is **0.2.1.4 (April 2024)**, with classifiers for Python 3.8–3.10 **[V]**. An earlier issue's workaround used Python 3.11 with `tensorflow==2.15.1` and `numpy==1.26.4` (<https://github.com/google-ai-edge/mediapipe/issues/6154>). The `model_maker` folder still gets dependency-pin commits (latest 2026-12-09), but that is not active development **[V]**.
- **Verdict:** works, but it is a Python/TensorFlow toolchain that cannot ship in an Electron app. Fine as an offline "pro" path for a developer. **Not** an in-app path.

### (b) kinivi/hand-gesture-recognition-mediapipe
- 824 stars, **Apache-2.0**, last push 2024-07-16. It is an English translation of Kazuhito00's original (780 stars, Apache-2.0, 2023). Repo: <https://github.com/kinivi/hand-gesture-recognition-mediapipe> **[V]**.
- **Why it works** (read from `app.py` and the notebooks) **[V]**:
  1. Take the 21 (x,y) landmarks.
  2. Subtract the wrist (landmark 0), so the result is position-invariant.
  3. Flatten to 42 numbers and divide by the max absolute value, so it is scale-invariant.
  4. Feed a tiny MLP: Input(42) → Dropout 0.2 → Dense 20 → Dropout 0.4 → Dense 10 → softmax. The shipped `.tflite` is **6 KB**.
- The training data is a CSV (class id plus 42 floats per row). The app logs samples when you press `k` then a digit, so collecting data is "hold a pose, press a key". The notebook runs up to 1000 epochs with early stopping. The shipped labels are Open, Close, Pointer, OK.
- **Motion gestures:** the point-history classifier keeps the last **16** index-fingertip positions (a `deque`), made relative to the first point and divided by image size. That gives 32 inputs, fed to an MLP or optional LSTM. Labels: Stop, Clockwise, Counter Clockwise, Move **[V]**. Results are smoothed by a majority vote over the last 16 predictions. This is the closest existing thing to the circular "swarm" motion.
- **JS port:** the algorithm is about 20 lines. I found no maintained JS port **[U]**. Three options, in order of effort:
  - **No training (recommended):** store the normalised 42-vector (or 63 with z) for each sample. Classify by cosine or Euclidean k-NN with a distance threshold and a "none" reject. A single photo yields one template: run the `HandLandmarker`/`GestureRecognizer` in IMAGE mode on it and save the landmarks.
  - A small MLP trained in the renderer with `@tensorflow/tfjs` (a 42→20→10→N net trains in seconds) **[U]**, or `onnxruntime-web` with a model trained offline. Both add a dependency for little gain at this scale.
  - `@tensorflow-models/knn-classifier` is stale (v1.2.6, Oct 2023) **[V]**; write the 15 lines yourself instead.

### (c) fingerpose (rule-based)
- `andypotato/fingerpose`: 514 stars, MIT, **last push 2023-05-01, npm 0.1.0 (May 2022)**, 13 open issues. Effectively **unmaintained** **[V]**. It was built for the old TFJS Handpose output, and the 21-point layout is the same as MediaPipe's, but wiring it to `tasks-vision` landmark objects is unverified **[U]**.
- Gestures are declared in code as per-finger curl (none/half/full) and direction rules with weights. This is good for hand-written gestures like "swarm" if the shape is distinctive. It is a poor fit for "users send photos": a human must translate a photo into rules.
- Verdict: copy the idea (curl and direction from landmark angles) if rules are wanted; do not depend on the package.

### Which lets end users add a gesture from a few webcam samples inside the app, no Python?
**Only (b)'s approach, as k-NN on normalised landmarks (or a tiny in-browser MLP).** The flow: UI shows "hold the gesture", capture ~20–30 frames of landmarks (about 1–2 s, with small jitters), save them with a name, and match at runtime. Photos also work: run landmarks on the image and add them as templates. This is fully local, needs no new model file, and is instant. (a) needs Python and ~100 images per class. (c) needs hand-authoring.

## 3. Dynamic vs static
- **Static poses** (thumb-up, fist, open palm, custom poses) are reliable with landmarks. Add a hold-time gate (about 300–500 ms of consistent frames) and a majority vote over ~8–16 frames (kinivi's trick) to cut flicker.
- **Dynamic gestures** (wave, circle): practical, **not** via the Gesture Recognizer. Track the index-tip or wrist over ~16–30 frames (about 1 s). Wave = ≥3 sign changes of x-velocity over a minimum amplitude. Circle = a path whose cumulative angle around its centroid exceeds ~270°, with signed direction giving CW/CCW. Both are about 30 lines of plain JS and need no ML **[U]**, and the kinivi point-history MLP validates the input representation. Use a trained sequence model only if hand-rolled rules prove too noisy.
- Beware: the user's "swarm" gesture is undefined until the photos arrive. If it is a static pose, the k-NN path covers it. If it is circular motion, use the tip-path circle detector.
- Two hands: `numHands:2` is supported; for "swarm" with both hands, require the same label on both.

## Recommendation
- **v1:** the built-in `.task` as-is (use `Thumb_Up` for Keep going; map "swarm" to a custom pose) **plus** a ~100-line in-app **landmark k-NN** layer (kinivi normalisation, cosine distance, reject threshold, hold-time gate). Custom poses from photos or webcam samples need no Python. Add the wave/circle detectors as ~30-line rules over wrist/tip history.
- **Later:** if k-NN accuracy disappoints with many gestures, train a tiny MLP in the renderer (tfjs) on the saved landmark samples. Only if per-image embedding quality is needed, offer an advanced "import a Model Maker `.task`" setting. Do not build on Model Maker or fingerpose.

Open items to spike: dual-task frame cost in Electron 43; whether `recognizeForVideo` and a second `HandLandmarker` can be avoided by reusing the recognizer's `landmarks` (they are in its output **[V]**, so likely yes).
