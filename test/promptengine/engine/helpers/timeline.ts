import type { FrameFeatures, SignalTimeline, EngineConfig, CameraState } from '../../../../src/promptengine/contracts.ts';
import { USED_BLENDSHAPES, DEFAULT_GESTURE_MAP, DEFAULT_PRIORITY } from '../../../../src/promptengine/contracts.ts';

export function emptyBlendshapes(): Record<string, number> {
  return Object.fromEntries(USED_BLENDSHAPES.map((n: string) => [n, 0])) as Record<string, number>;
}

export interface SegmentOverride {
  from: number;
  to: number;
  loudnessZ?: number;
  speaking?: boolean;
  browDownLeft?: number;
  browDownRight?: number;
  browInnerUp?: number;
  mouthSmileLeft?: number;
  mouthSmileRight?: number;
  headPitch?: number;
  headRoll?: number;
  headYaw?: number;
  handVel?: number;
  motion?: number;
  gesture?: string | null;
  gestureScore?: number;
}

export function buildTimeline(opts: {
  hz?: number;
  durationMs: number;
  segments?: SegmentOverride[];
  cameraOff?: boolean;
}): SignalTimeline {
  const hz = opts.hz ?? 10;
  const dt = 1000 / hz;
  const frames: FrameFeatures[] = [];
  const count = Math.ceil(opts.durationMs / dt);
  const camera: CameraState = opts.cameraOff ? 'off' : 'live';

  for (let i = 0; i < count; i++) {
    const t = i * dt;
    const frame: FrameFeatures = {
      t,
      speaking: true,
      loudnessZ: 0,
      face: {
        blendshapes: emptyBlendshapes(),
        headPose: { yaw: 0, pitch: 0, roll: 0 },
        confidence: 1,
      },
      gesture: null,
      handVel: null,
      motion: 1,
    };

    if (opts.cameraOff) {
      frame.face = null;
      frame.gesture = null;
      frame.handVel = null;
      frame.motion = 0;
    }

    if (opts.segments) {
      for (const seg of opts.segments) {
        if (t >= seg.from && t < seg.to) {
          if (seg.loudnessZ !== undefined) frame.loudnessZ = seg.loudnessZ;
          if (seg.speaking !== undefined) frame.speaking = seg.speaking;
          if (seg.handVel !== undefined) frame.handVel = seg.handVel;
          if (seg.motion !== undefined) frame.motion = seg.motion;
          if (seg.gesture !== undefined) {
            frame.gesture = seg.gesture ? { id: seg.gesture, score: seg.gestureScore ?? 0.9 } : null;
          } else if (seg.gestureScore !== undefined && frame.gesture) {
            frame.gesture = { ...frame.gesture, score: seg.gestureScore };
          }
          if (frame.face) {
            if (seg.browDownLeft !== undefined) frame.face.blendshapes.browDownLeft = seg.browDownLeft;
            if (seg.browDownRight !== undefined) frame.face.blendshapes.browDownRight = seg.browDownRight;
            if (seg.browInnerUp !== undefined) frame.face.blendshapes.browInnerUp = seg.browInnerUp;
            if (seg.mouthSmileLeft !== undefined) frame.face.blendshapes.mouthSmileLeft = seg.mouthSmileLeft;
            if (seg.mouthSmileRight !== undefined) frame.face.blendshapes.mouthSmileRight = seg.mouthSmileRight;
            if (seg.headPitch !== undefined) frame.face.headPose.pitch = seg.headPitch;
            if (seg.headRoll !== undefined) frame.face.headPose.roll = seg.headRoll;
            if (seg.headYaw !== undefined) frame.face.headPose.yaw = seg.headYaw;
          }
        }
      }
    }

    frames.push(frame);
  }

  return { camera, durationMs: opts.durationMs, frames };
}

export function defaultConfig(overrides?: Partial<EngineConfig>): EngineConfig {
  return {
    sensitivity: 0.6,
    gestureMap: { ...DEFAULT_GESTURE_MAP } as Record<string, string>,
    disabled: [],
    priority: [...DEFAULT_PRIORITY],
    ...overrides,
  };
}

export function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function forAll<T>(
  n: number,
  seed: number,
  gen: (r: () => number) => T,
  prop: (x: T) => void,
): void {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = gen(r);
    try {
      prop(x);
    } catch (e) {
      throw new Error(`seed=${seed} case=${i}: ${(e as Error).message}`);
    }
  }
}

export function deepFreeze<T>(obj: T): T {
  if (obj !== null && typeof obj === 'object') {
    Object.freeze(obj);
    for (const value of Object.values(obj)) {
      deepFreeze(value);
    }
  }
  return obj;
}

export { DEFAULT_GESTURE_MAP, DEFAULT_PRIORITY };
