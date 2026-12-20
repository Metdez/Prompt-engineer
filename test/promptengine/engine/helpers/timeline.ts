import type { FrameFeatures, BlendshapeName, SignalTimeline, EngineConfig } from '../../../../src/promptengine/contracts.ts';
import { USED_BLENDSHAPES } from '../../../../src/promptengine/contracts.ts';
import { DEFAULT_RULES, DEFAULT_GESTURE_MAP, DEFAULT_PRIORITY } from '../../../../src/promptengine/engine/defaults.ts';

export function emptyBlendshapes(): Record<BlendshapeName, number> {
  return Object.fromEntries(USED_BLENDSHAPES.map((n: string) => [n, 0])) as Record<BlendshapeName, number>;
}

export interface SegmentOverride {
  from: number;
  to: number;
  loudnessRelative?: number;
  pauseMs?: number;
  browDownLeft?: number;
  browDownRight?: number;
  browInnerUp?: number;
  mouthSmileLeft?: number;
  mouthSmileRight?: number;
  headPitch?: number;
  headRoll?: number;
  headYaw?: number;
  handMotion?: number;
  frameMotion?: number;
  gesture?: string | null;
  gestureScore?: number;
  handDetected?: boolean;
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

  for (let i = 0; i < count; i++) {
    const t = i * dt;
    const frame: FrameFeatures = {
      t,
      rms: 0.1,
      loudnessDb: -40,
      loudnessRelative: 0,
      pauseMs: 0,
      blendshapes: emptyBlendshapes(),
      head: { pitch: 0, yaw: 0, roll: 0 },
      headMotion: 0,
      hand: { detected: false, landmarks: null, gesture: null, gestureScore: 0 },
      handMotion: 0,
      frameMotion: 0,
    };

    if (opts.cameraOff) {
      frame.blendshapes = emptyBlendshapes();
      frame.hand = { detected: false, landmarks: null, gesture: null, gestureScore: 0 };
      frame.frameMotion = 0;
      frame.handMotion = 0;
    }

    if (opts.segments) {
      for (const seg of opts.segments) {
        if (t >= seg.from && t < seg.to) {
          if (seg.loudnessRelative !== undefined) frame.loudnessRelative = seg.loudnessRelative;
          if (seg.pauseMs !== undefined) frame.pauseMs = seg.pauseMs;
          if (seg.browDownLeft !== undefined) frame.blendshapes.browDownLeft = seg.browDownLeft;
          if (seg.browDownRight !== undefined) frame.blendshapes.browDownRight = seg.browDownRight;
          if (seg.browInnerUp !== undefined) frame.blendshapes.browInnerUp = seg.browInnerUp;
          if (seg.mouthSmileLeft !== undefined) frame.blendshapes.mouthSmileLeft = seg.mouthSmileLeft;
          if (seg.mouthSmileRight !== undefined) frame.blendshapes.mouthSmileRight = seg.mouthSmileRight;
          if (seg.headPitch !== undefined) frame.head.pitch = seg.headPitch;
          if (seg.headRoll !== undefined) frame.head.roll = seg.headRoll;
          if (seg.headYaw !== undefined) frame.head.yaw = seg.headYaw;
          if (seg.handMotion !== undefined) frame.handMotion = seg.handMotion;
          if (seg.frameMotion !== undefined) frame.frameMotion = seg.frameMotion;
          if (seg.gesture !== undefined) frame.hand.gesture = seg.gesture;
          if (seg.gestureScore !== undefined) frame.hand.gestureScore = seg.gestureScore;
          if (seg.handDetected !== undefined) frame.hand.detected = seg.handDetected;
        }
      }
    }

    frames.push(frame);
  }

  return { frames, durationMs: opts.durationMs };
}

export function defaultConfig(overrides?: Partial<EngineConfig>): EngineConfig {
  return {
    sensitivity: 0.6,
    loudness: {
      loudMinDb: -30,
      shoutDb: -10,
      shoutHoldMs: 300,
      pauseTriggerMs: 400,
      pauseHoldMs: 800,
      pauseQuietRms: 0.01,
    },
    motion: {
      handMotionLow: 0.05,
      handMotionHigh: 0.3,
      frameMotionLow: 0.02,
      frameMotionHigh: 0.15,
      motionWindowMs: 500,
    },
    expression: {
      frownMin: 0.3,
      frownHoldMs: 300,
      browMin: 0.4,
      browHoldMs: 300,
      smileMin: 0.5,
      smileHoldMs: 250,
      nodMinDeg: 10,
      nodMinCycles: 1,
      nodWindowMs: 1500,
      tiltMinDeg: 15,
      tiltHoldMs: 400,
    },
    gesture: { minScore: 0.7, holdMs: 300, releaseMs: 200 },
    decision: { gestureBias: 0.2, voiceOnlyBias: -0.1, tieMargin: 0.05, minEvidence: 0.3 },
    enabledModes: ['swarm', 'research_first', 'keep_going', 'plan_first', 'grill_me', 'review_it'],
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

export { DEFAULT_RULES, DEFAULT_GESTURE_MAP, DEFAULT_PRIORITY };
