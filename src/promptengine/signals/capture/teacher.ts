// K6 GestureTeacher for "Teach a gesture": the capture module's camera and hand recogniser, hand only, numbers out.
// The camera opens only from start() (an explicit user action) and every track stops in stop().
// A recording anywhere in the app stops it (announceRecording), so the two never hold the camera together.
import type { CameraState, GestureTeacher, TeacherFrame } from '../../contracts.ts';
import { toVector } from '../../gestures/geometry.ts';
import { handFeatures } from '../hand.ts';
import type { CaptureDeps } from './capture.ts';
import { CAMERA_CHANNEL, openCamera, stopStream, videoFrames, type FrameSource } from './camera.ts';
import { loadBundledVision, type VisionTasks } from './mediapipe.ts';

export const TEACH_MS = 66; // about 15 Hz, the hand rate during recordings

export type TeacherDeps = Pick<CaptureDeps, 'media' | 'loadVision' | 'frames' | 'now' | 'timers'>;

interface Pending {
  n: number;
  got: TeacherFrame[];
  onProgress?: (captured: number, total: number) => void;
  resolve: (frames: TeacherFrame[]) => void;
  reject: (e: Error) => void;
}

export function createTeacher(deps: TeacherDeps): GestureTeacher {
  const now = deps.now ?? (() => performance.now());
  const timers = deps.timers ?? globalThis;
  const makeFrames = deps.frames ?? videoFrames;
  const listeners = new Set<(f: TeacherFrame) => void>();
  let vision: Promise<VisionTasks> | null = null;
  let run = 0; // bumped by every start and stop, so a late async step can tell it is stale
  let stream: MediaStream | null = null;
  let frames: FrameSource | null = null;
  let preview: HTMLVideoElement | null = null;
  let loop: ReturnType<typeof setInterval> | null = null;
  let channel: BroadcastChannel | null = null;
  let still = false; // fromImage switches the hand task to IMAGE mode; the loop waits
  let pending: Pending | null = null;

  const getVision = () =>
    (vision ??= deps.loadVision().catch((e) => {
      vision = null;
      throw e;
    }));

  function stop() {
    run++;
    if (loop !== null) timers.clearInterval(loop);
    loop = null;
    channel?.close();
    channel = null;
    frames?.close();
    frames = null;
    stopStream(stream);
    stream = null;
    if (preview) preview.srcObject = null;
    pending?.reject(new Error('camera stopped'));
    pending = null;
  }

  function tick(tasks: VisionTasks, t: number) {
    if (still || !frames?.ready()) return;
    const r = tasks.hand(frames.frame);
    const hand = r ? handFeatures(r) : null;
    const frame: TeacherFrame = {
      t,
      face: null,
      gesture: null,
      handVel: null,
      motion: 1,
      loudnessZ: 0,
      speaking: false,
      landmarks: hand?.landmarks ?? null,
      recognized: hand?.gesture?.id ?? null,
      ...(hand?.handedness ? { handedness: hand.handedness } : {}),
    };
    for (const l of listeners) l(frame);
    const p = pending;
    if (!p || !frame.landmarks) return;
    p.got.push(frame);
    p.onProgress?.(p.got.length, p.n);
    if (p.got.length >= p.n) {
      pending = null;
      p.resolve(p.got);
    }
  }

  return {
    async start(options) {
      stop();
      const mine = run;
      const answer = (camera: CameraState) => ({ camera });
      try {
        channel = new BroadcastChannel(CAMERA_CHANNEL);
        channel.onmessage = (e) => e.data === 'recording' && stop();
        channel.postMessage('ask'); // a recording in progress answers 'recording', which stops this start
      } catch {
        channel = null;
      }
      const opened = await openCamera(deps.media, options?.camDeviceId ?? null);
      if (mine !== run) {
        stopStream(opened);
        return answer('off');
      }
      if (!opened) {
        stop();
        return answer('unavailable');
      }
      stream = opened;
      frames = makeFrames(opened);
      if (preview) preview.srcObject = opened;
      let tasks: VisionTasks;
      try {
        tasks = await getVision();
      } catch {
        if (mine === run) stop();
        return answer('unavailable');
      }
      if (mine !== run) return answer('off');
      const t0 = now();
      loop = timers.setInterval(() => tick(tasks, now() - t0), TEACH_MS);
      return answer('live');
    },

    attachPreview(video) {
      preview = video;
      if (stream) video.srcObject = stream;
    },

    onFrame(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    captureSamples(n, onProgress) {
      if (loop === null) return Promise.reject(new Error('camera off'));
      pending?.reject(new Error('replaced'));
      return new Promise((resolve, reject) => {
        pending = { n, got: [], onProgress, resolve, reject };
      });
    },

    async fromImage(image) {
      let bitmap: ImageBitmap | null = null;
      still = true;
      try {
        bitmap = await createImageBitmap(image);
        const r = await (await getVision()).handImage(bitmap);
        const hand = r ? handFeatures(r) : null;
        if (!hand) return null;
        const lm = Array.from({ length: hand.landmarks.length / 2 }, (_, i) => ({
          x: hand.landmarks[2 * i],
          y: hand.landmarks[2 * i + 1],
        }));
        return toVector(lm, bitmap.width / bitmap.height);
      } catch {
        return null;
      } finally {
        still = false;
        bitmap?.close(); // the picture is dropped here; only the 42 numbers leave
      }
    },

    stop,
  };
}

/** The Settings window's teacher. Nothing opens until start(). */
export const gestureTeacher: GestureTeacher = createTeacher({
  media: globalThis.navigator?.mediaDevices,
  loadVision: loadBundledVision,
});
