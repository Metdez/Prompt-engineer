import type { CameraState, FrameFeatures, SignalTimeline } from '../../contracts.ts';
import { faceFeatures } from '../face.ts';
import { handFeatures, type GestureResultLike } from '../hand.ts';
import { addSample, baselineStats, createVad, rmsToDb, zScore, type LoudnessBaseline } from '../loudness.ts';
import { createMotionMeter, frameDiff } from '../motion.ts';
import { createScheduler, TICK_MS } from '../scheduler.ts';
import { createTimeline, type TickInput } from '../timeline.ts';
import { announceRecording, answerAsks, FIRST_FRAME_MS, METER_AUDIO_CONSTRAINTS, openCamera, setPreview, setPreviewHand, stopStream, videoFrames, type FrameSource, type Media } from './camera.ts';
import type { VisionTasks } from './mediapipe.ts';
import { startMeter } from './meter.ts';

// The only data capture produces are numbers: FrameFeatures, a SignalTimeline and a CameraState.
// The live stream is also handed to the on-screen preview (setPreview) while recording; nothing visual is kept.

export interface CaptureDeps {
  media: Media;
  /** Loads (once) the long-lived MediaPipe tasks; see loadVision. */
  loadVision: () => Promise<VisionTasks>;
  onFrame: (f: FrameFeatures) => void;
  onCameraState: (s: CameraState) => void;
  /** Called at most once per capture instance, the first time the camera cannot be used. */
  onCameraUnavailable: () => void;
  /** Phase 4 seam: turns the raw per-tick label into a confirmed, held gesture. Default: pass through.
   *  Also gets every hand MediaPipe returned (null when the task gave nothing) and the frame's width / height. */
  confirmGesture?: (
    raw: { id: string; score: number } | null,
    t: number,
    hands: GestureResultLike | null,
    aspect: number,
  ) => { id: string; score: number } | null;
  baselines: { load(micId: string): LoudnessBaseline; save(micId: string, b: LoudnessBaseline): void };
  // Injected for tests; the defaults are the browser ones.
  frames?: (stream: MediaStream) => FrameSource;
  meter?: (stream: MediaStream, onRms: (rms: number) => void) => Promise<() => void>;
  now?: () => number;
  timers?: Pick<typeof globalThis, 'setInterval' | 'clearInterval' | 'setTimeout' | 'clearTimeout'>;
}

export interface BeginOptions {
  /** The single camera switch. false: the camera is never opened. */
  cameraEnabled: boolean;
  cameraDeviceId: string | null;
  micDeviceId: string | null;
}

export interface Capture {
  /** Pre-warm the models; never opens the camera. */
  warm(): Promise<void>;
  begin(opts: BeginOptions): Promise<void>;
  end(): SignalTimeline;
  dispose(): void;
}

export function createCapture(deps: CaptureDeps): Capture {
  const now = deps.now ?? (() => performance.now());
  const timers = deps.timers ?? globalThis;
  const makeFrames = deps.frames ?? videoFrames;
  const meter = deps.meter ?? startMeter;
  const confirm = deps.confirmGesture ?? ((raw) => raw);
  let vision: Promise<VisionTasks> | null = null;
  let told = false;
  let session: { end(): SignalTimeline } | null = null;

  const getVision = () => {
    vision ??= deps.loadVision().catch((e) => {
      vision = null; // try again next recording
      throw e;
    });
    return vision;
  };

  let camera: CameraState = 'off';
  const setCamera = (s: CameraState) => {
    camera = s;
    deps.onCameraState(s);
  };
  function unavailable() {
    setCamera('unavailable');
    if (!told) {
      told = true;
      deps.onCameraUnavailable();
    }
  }

  return {
    async warm() {
      await getVision();
    },

    async begin(opts) {
      session?.end();
      if (opts.cameraEnabled) announceRecording(); // a recording wins: the Teach dialog stops its camera
      const stopAnswering = answerAsks(); // and Teach cannot start while any recording runs
      let live = true;
      let camStream: MediaStream | null = null;
      let micStream: MediaStream | null = null;
      let frames: FrameSource | null = null;
      let tasks: VisionTasks | null = null;
      let stopMeter: (() => void) | null = null;
      let watchdog: ReturnType<typeof setTimeout> | null = null;
      let prevGray: Uint8Array | null = null;
      const startT = now();
      let micId = opts.micDeviceId ?? 'default';
      let baseline = deps.baselines.load(micId);
      let stats = baselineStats(baseline); // fixed per recording; the updated baseline applies next time
      const vad = createVad();
      const audio = { loudnessZ: 0, speaking: false };
      const motionMeter = createMotionMeter();
      const timeline = createTimeline();
      const scheduler = createScheduler();
      setCamera('off'); // becomes live or unavailable once the camera answers

      const closeCamera = () => {
        if (watchdog !== null) timers.clearTimeout(watchdog);
        watchdog = null;
        frames?.close();
        frames = null;
        if (camStream) {
          setPreview(null);
          setPreviewHand(null);
        }
        stopStream(camStream);
        camStream = null;
      };

      const tick = () => {
        const t = now() - startT;
        const input: TickInput = { t, ...audio, motion: 0 };
        const opening = opts.cameraEnabled && camera === 'off';
        if (camera === 'live' && frames?.ready()) {
          const gray = frames.gray();
          input.motion = prevGray ? motionMeter.push(frameDiff(prevGray, gray)) : 1;
          prevGray = gray;
          const task = tasks ? scheduler.next(t) : null;
          if (task && tasks) {
            const start = now();
            if (task === 'face') {
              const r = tasks.face(frames.frame);
              input.face = r ? faceFeatures(r) : null;
            } else {
              const img = frames.frame as { width?: number; height?: number };
              const r = tasks.hand(img as TexImageSource);
              input.hand = r ? handFeatures(r) : null;
              setPreviewHand(input.hand?.landmarks ?? null);
              input.gesture = confirm(input.hand?.gesture ?? null, t, r, (img.width ?? 0) / (img.height ?? 0) || 4 / 3);
            }
            scheduler.report(task, now() - start);
          }
        } else if (opening || camera === 'live') {
          input.warmup = true;
        } else {
          input.face = null;
          input.hand = null;
          input.gesture = null;
        }
        const f = timeline.add(input);
        if (f) deps.onFrame(f);
      };
      const interval = timers.setInterval(tick, TICK_MS);

      session = {
        end() {
          live = false;
          session = null;
          stopAnswering();
          timers.clearInterval(interval);
          stopMeter?.();
          stopStream(micStream);
          closeCamera();
          deps.baselines.save(micId, baseline);
          const result = timeline.finish(camera, now() - startT);
          setCamera('off');
          return result;
        },
      };

      // Mic meter. A failure here only loses the loudness numbers; recording itself is upstream's.
      try {
        const openMic = (id: string | null) =>
          deps.media.getUserMedia({ audio: { ...METER_AUDIO_CONSTRAINTS, ...(id ? { deviceId: { exact: id } } : {}) }, video: false });
        micStream = await openMic(opts.micDeviceId).catch(() => {
          if (!opts.micDeviceId) throw new Error('no mic');
          micId = 'default'; // the selected device is gone: meter the default mic against its own baseline
          baseline = deps.baselines.load(micId);
          stats = baselineStats(baseline);
          return openMic(null);
        });
        if (!live) return stopStream(micStream);
        stopMeter = await meter(micStream, (rms) => {
          const db = rmsToDb(rms);
          audio.speaking = vad.push(now() - startT, db);
          if (audio.speaking) baseline = addSample(baseline, db);
          audio.loudnessZ = zScore(db, stats);
        });
        if (!live) stopMeter();
      } catch {
        /* voice numbers stay at their silent defaults */
      }
      if (!live || !opts.cameraEnabled) return;

      const opened = await openCamera(deps.media, opts.cameraDeviceId);
      if (!live) return stopStream(opened);
      if (!opened) return unavailable();
      camStream = opened;
      setPreview(camStream);
      frames = makeFrames(camStream);
      watchdog = timers.setTimeout(() => {
        watchdog = null;
        if (live && camStream && !frames?.ready()) {
          closeCamera();
          unavailable();
        }
      }, FIRST_FRAME_MS);

      try {
        tasks = await getVision();
      } catch {
        if (live) {
          closeCamera();
          unavailable();
        }
        return;
      }
      if (live && camStream) setCamera('live');
    },

    end() {
      return session?.end() ?? { camera: 'off', durationMs: 0, frames: [] };
    },

    dispose() {
      session?.end();
      void vision?.then((v) => v.close()).catch(() => {});
      vision = null;
    },
  };
}
