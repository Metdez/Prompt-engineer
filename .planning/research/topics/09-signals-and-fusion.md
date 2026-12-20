# 09 — Non-model signals and fusion into one mode

Legend: **[V]** verified against a source I opened or saw. **[U]** unverified: engineering judgment or recall. Search was thin on this topic: several queries returned no web hits, and I found no engineering write-up of rule-based fusion for this use case.

## Sources actually seen
- MDN `autoGainControl` constraint: https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints/autoGainControl **[V]** A plain `true`/`false` is a request that the browser may silently ignore. `{exact:false}` throws if it can't be met. Support is "limited availability", and the page gives no per-OS detail.
- Whisper discussion #607 (removing fillers and silence from audio changes transcription quality): https://github.com/openai/whisper/discussions/607 — only the snippet was seen **[partial]**.
- Whisper-cluster doc saying fillers and laughter "will not get captured": https://rtis-docs.github.io/research-cluster/other_services/hosted/stt/ **[V, snippet]**
- Fusion literature, titles from the paper search; I did not read the full texts **[U on content]**:
  - "Temporal Bayesian Fusion for Affect Sensing: Combining Video, Audio, and Lexical Modalities"
  - "Affect Intensity Estimation Using Multiple Modalities"
  - "A Comprehensive Review of Multimodal Emotion Recognition"
  - "Audio-Visual Fusion for Emotion Recognition in the Valence-Arousal Space Using Joint Cross-Attention"
  - Also arXiv 2204.10242, whose snippet reports audio-visual fusion beating either modality alone.
  - These are all learned models. Nothing I found matches a rule-based scorer, so the scheme below is original design **[U]**.

## 1. Loudness
- **Use an AudioWorklet, not AnalyserNode.** `AnalyserNode.getFloatTimeDomainData` is polled from rAF, which throttles or stops when the window is hidden. That is likely for a tray app, and the recording window may be hidden or unfocused **[U]**. A worklet gets every 128-sample block on the audio thread. Compute RMS over ~50 ms and post `{rmsDb}` about 20 times a second.
- **Math:** `dBFS = 20·log10(rms + 1e-9)`. Speech sits around −35 to −15 dBFS depending on mic gain **[U]**.
- **Absolute thresholds fail** because mic gain, distance and OS input level move the whole scale by 20–30 dB **[U]**. Use a relative measure instead.
- **Baseline:** keep the speech-frame levels (frames above the noise floor + 6 dB) from the last N recordings in a persisted ring buffer (N ≈ 2000 frames).
  - Baseline `med` is their median. `mad` is the median absolute deviation, floored at 3 dB.
  - Per frame, `z = (dB − med) / (1.4826·mad)`.
  - The first-run default is `med = −28 dBFS, mad = 4 dB`. Within the first 3 s of each recording, update the baseline slowly (EMA) and don't fire loudness yet. The same 3 s gives a noise-floor estimate from the 10th percentile.
- **Features per utterance:** `loudP90_z` (90th-percentile z over speech frames) and `spike` (a ≥300 ms run of z > 2.5, or a rise of ≥8 dB within 200 ms).
- **AGC:** set `{autoGainControl:false, noiseSuppression:false, echoCancellation:false}` on the mic stream used for the loudness meter. AGC squashes the exact dynamics we want to measure.
- **Does disabling AGC hurt STT?** I found no source. My expectation is that Whisper-class models handle level variation, and the risk is quiet speakers on low-gain mics **[U]**. Cheap fix: open one stream with AGC off, feed it to both the meter and STT, and apply a software normalisation gain before STT. Verify empirically on 2–3 mics before locking this in.
- OpenWhispr likely already sets constraints in its recorder. Check before editing **[U]**.

## 2. Motion
- **Frame difference:** draw the video to a 64×48 grayscale canvas about 10 times a second. `m = mean(|f_t − f_{t−1}|)/255`. Cost is negligible.
- **Camera noise and lighting:** blur slightly, then ignore per-pixel diffs under 8/255. Divide by a per-session noise floor measured from the first 1 s, when the user is typically still. Auto-exposure flicker raises every pixel at once, so subtract the median diff first. Keep `m' = max(0, m − median_diff_over_frame)`.
- **Hand-wave vs background:** frame differencing can't separate these. Better:
  - Use landmark velocity from the Face Landmarker head transform and the Gesture Recognizer wrist landmark, both of which the app already runs.
  - Compute the normalised displacement per second. The wrist velocity is `|Δwrist|/(face_width·Δt)`, which is scale-invariant.
  - Keep the whole-frame `m'` only as a fallback, and weight it low.
- **Features:** `motionP90` (90th percentile of `m'/baseline` over the utterance) and `handVel` (peak wrist speed in face-widths per second). The default "animated" cut is `handVel > 1.5` for ≥300 ms **[U]**; tune it on real clips.

## 3. Hesitation
- **Silence from VAD:** reuse the worklet and mark a frame as silent when it is within +3 dB of the noise floor. A long pause is a silent run ≥1.2 s that sits inside the utterance, after the first word and before the last. Leading and trailing silence is excluded.
- **Fillers from the transcript:** match `\b(u+m+|u+h+|er+m?|hmm+|mm+)\b` plus "like, you know, I mean" counts.
- **Do the engines keep fillers?**
  - Whisper tends to drop fillers by default. The cluster doc above says so **[V]**.
  - The common trick of an initial prompt containing "Umm, let me think like, hmm… Okay, here's what I'm, like, thinking." encourages them. I recall this from the Whisper community **[U, not verified here]**.
  - For Parakeet I found nothing. Assume it also drops them **[U]**.
  - **Conclusion:** don't rely on the transcript for fillers. Use VAD pauses as the primary hesitation signal and transcript fillers as a bonus that only counts if present.
- **Features:** `pauseMax` in seconds, `pauseCount` of runs ≥0.8 s, `fillerCount`.

## 4. Fusion design
Principle: score each mode from clipped per-signal contributions. Accumulate over the utterance, and add an "any one strong signal" OR rule. All thresholds scale with a single knob.

**Sensitivity `s ∈ [0,1]`, default 0.6** (liberal, per the brief). `k = 1.5 − s`, which runs 1.5 down to 0.5. Every threshold below is multiplied by `k`, so higher `s` means lower thresholds and more firing.

**Signals (normalised 0–1):** `u(x, lo, hi) = clamp((x−lo)/(hi−lo))`, with `lo`/`hi` pre-multiplied by `k`.

| Mode | Signal | Weight | lo→hi (before k) |
|---|---|---|---|
| swarm | loudP90_z | 0.40 | 1.5→3.5 |
| swarm | spike | 0.25 | binary |
| swarm | handVel | 0.20 | 1.0→2.5 |
| swarm | motionP90 | 0.15 | 2→5 |
| swarm | frown (blendshape browDown mean) | 0.35 | 0.3→0.6 |
| swarm | swarm gesture | 1.0 | binary, strong |
| research | browInnerUp / head tilt | 0.35 | 0.3→0.6 and 10°→20° |
| research | pauseMax | 0.40 | 1.2→3.0 s |
| research | fillerCount | 0.20 | 1→4 |
| research | gaze away or look-up | 0.15 | optional |
| keep | smile (mouthSmile mean) | 0.40 | 0.3→0.6 |
| keep | nod (pitch oscillation ≥2 cycles) | 0.35 | binary |
| keep | thumbs-up gesture | 1.0 | binary, strong |

The swarm weights are not meant to sum to 1. Score is `min(1, Σ w·u)`. A signal counts as **strong** when `u ≥ 0.9`, and a gesture is always strong. **[U]** All numbers are starting points that need tuning on recorded clips.

```
// per utterance: collect samples at 10–20 Hz
score[m] = min(1, sum_i w_i * smoothedMax(u_i))   // u_i: EMA(0.3) then max over utterance
strong[m] = any(u_i >= 0.9 for i in m) or gesture fired for m
fire(m)   = score[m] >= T   or strong[m]          // T = 0.45 * k
// priority when several fire: swarm > research > keep (acting with less info is the costliest error)
// a gesture beats everything; otherwise higher score wins when gap > 0.15, else apply priority
// hysteresis: a signal must stay above its threshold for >=300 ms to count (debounce);
//   inside one utterance, once a mode is chosen it only switches if another beats it by 0.2
// none: no mode fires => mode:"none", append nothing
```

**Why the order is swarm > research > keep:** frowns and loudness are the signals most likely to co-occur with confusion. Research (stop and look things up) is safer than swarm (act without asking), so on a tie between the two I'd prefer research, but the brief lists swarm first. **Open decision for the orchestrator.**

**Evidence accumulation:** each evidence entry is the signal's peak `u`, its duration, and the point in the utterance where it happened. Use the max for peaky signals (spike, gesture) and the mean for sustained ones (smile, frown).

**Result shape (internal; never shown as an emotion):**
```json
{
  "mode": "swarm" | "research" | "keep_going" | "none",
  "confidence": 0.0-1.0,
  "evidence": [
    {"signal": "loudness_p90", "value": 0.82, "u": 0.91, "t": [1.2, 2.9]},
    {"signal": "hand_velocity", "value": 1.9, "u": 0.7, "t": [0.8, 1.4]}
  ],
  "sensitivity": 0.6
}
```
- `confidence` is `score[mode]` clipped to 0–1.
- The `signal` strings are neutral technical names ("loudness_p90", "brow_down", "pause_max"), never "angry", "frustrated" or "confused".
- The toast and history UI show only `mode`. `evidence` goes to a debug panel and the LLM prompt. Per the brief, don't put emotion words in the LLM instruction either: map evidence to *intent* ("act without asking") rather than to a state.
- `mode` values are snake_case identifiers for the engine. User-facing labels are separate.

## Pitfalls
- **Calibration:** the 3-second warm-up is the main uncertainty. If the user starts talking right away the baseline is biased high, so persist the baseline across sessions and only adapt slowly.
- **Mic switches** (e.g. AirPods): key the baseline by `deviceId`.
- **Noise:** keyboard clatter and background talk produce spikes. Require speech-band energy and, when available, that the VAD marks the frame as speech.
- **Face signals** (frown, smile) are unreliable with glasses or low light. Only count a face signal when the landmarker confidence is ≥0.5.
- **Misfires are expected** (the brief says liberal). The toast is the safety net.
