import type { CaptureDeps } from '../../../../src/promptengine/signals/capture/capture.ts';
import type { FrameSource } from '../../../../src/promptengine/signals/capture/camera.ts';
import type { VisionTasks } from '../../../../src/promptengine/signals/capture/mediapipe.ts';
import type { CameraState, FrameFeatures } from '../../../../src/promptengine/contracts.ts';
import type { LoudnessBaseline } from '../../../../src/promptengine/signals/loudness.ts';

export interface FakeTrack {
  kind: string;
  stopped: boolean;
  enabledWrites: number;
  stop(): void;
}

function track(kind: string): FakeTrack {
  const t = {
    kind,
    stopped: false,
    enabledWrites: 0,
    stop() { t.stopped = true; },
  };
  Object.defineProperty(t, 'enabled', { get: () => true, set: () => { t.enabledWrites++; } });
  return t;
}

export function fakeWorld(opts: { videoinput?: boolean; videoError?: string; frameReady?: boolean } = {}) {
  const calls: { video: boolean; audio: boolean }[] = [];
  const tracks: FakeTrack[] = [];
  const frames: FrameFeatures[] = [];
  const states: CameraState[] = [];
  let notices = 0;
  const saved: Record<string, LoudnessBaseline> = {};
  let t = 0;
  let interval: (() => void) | null = null;
  const timeouts: (() => void)[] = [];
  let onRms: ((rms: number) => void) | null = null;
  let meterStopped = 0;
  let framesClosed = 0;
  let pendingVideo: ((s: unknown) => void) | null = null;
  const world = {
    frameReady: opts.frameReady ?? true,
    holdVideo: false,
    faceCalls: 0,
    handCalls: 0,
    closed: 0,
    handInView: true,
  };

  const stream = (kind: string) => {
    const tr = track(kind);
    tracks.push(tr);
    return { getTracks: () => [tr] } as unknown as MediaStream;
  };

  const vision: VisionTasks = {
    face: () => {
      world.faceCalls++;
      return {
        faceLandmarks: [Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }))],
        faceBlendshapes: [{ categories: [{ categoryName: 'browInnerUp', score: 0.6 }] }],
        facialTransformationMatrixes: [{ rows: 4, columns: 4, data: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -60, 1] }],
      };
    },
    hand: () => {
      world.handCalls++;
      return world.handInView
        ? {
          landmarks: [Array.from({ length: 21 }, (_, i) => ({ x: 0.4 + i / 100, y: 0.6 - i / 100 }))],
          gestures: [[{ categoryName: 'Thumb_Up', score: 0.9 }]],
          handedness: [[{ categoryName: 'Left' }]],
        }
        : { landmarks: [], gestures: [] };
    },
    handImage: async () => {
      world.handCalls++;
      return world.handInView ? vision.hand({} as TexImageSource) : null;
    },
    close: () => { world.closed++; },
  };

  const deps: CaptureDeps = {
    media: {
      enumerateDevices: async () =>
        (opts.videoinput === false ? [{ kind: 'audioinput' }] : [{ kind: 'audioinput' }, { kind: 'videoinput' }]) as MediaDeviceInfo[],
      getUserMedia: async (c?: MediaStreamConstraints) => {
        const video = Boolean(c?.video);
        calls.push({ video, audio: Boolean(c?.audio) });
        if (video && opts.videoError) throw Object.assign(new Error('x'), { name: opts.videoError });
        if (video && world.holdVideo) return new Promise((res) => { pendingVideo = res as (s: unknown) => void; }).then(() => stream('video'));
        return stream(video ? 'video' : 'audio');
      },
    },
    loadVision: async () => vision,
    onFrame: (f) => frames.push(f),
    onCameraState: (s) => states.push(s),
    onCameraUnavailable: () => { notices++; },
    baselines: { load: (id) => saved[id] ?? { samples: [] }, save: (id, b) => { saved[id] = b; } },
    frames: (): FrameSource => ({
      frame: {} as TexImageSource,
      ready: () => world.frameReady,
      gray: () => new Uint8Array(64 * 48).fill(t % 2 ? 200 : 0, 0, 768),
      close: () => { framesClosed++; },
    }),
    meter: async (_s, cb) => {
      onRms = cb;
      return () => { meterStopped++; };
    },
    now: () => t,
    timers: {
      setInterval: ((fn: () => void) => { interval = fn; return 1; }) as typeof setInterval,
      clearInterval: (() => { interval = null; }) as typeof clearInterval,
      setTimeout: ((fn: () => void) => { timeouts.push(fn); return 2; }) as typeof setTimeout,
      clearTimeout: (() => { timeouts.length = 0; }) as typeof clearTimeout,
    },
  };

  return {
    deps, calls, tracks, frames, states, saved, world,
    get notices() { return notices; },
    /** Advance the clock by one 40 ms tick and run the loop. */
    tick(n = 1) { for (let i = 0; i < n; i++) { t += 40; interval?.(); } },
    rms(v: number) { onRms?.(v); },
    fireTimeouts() { for (const fn of timeouts.splice(0)) fn(); },
    releaseVideo() { pendingVideo?.(null); },
    get loopRunning() { return interval !== null; },
    get meterStopped() { return meterStopped; },
    get framesClosed() { return framesClosed; },
  };
}
