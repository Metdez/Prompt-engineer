// Every number the engine uses. Phase 10 tunes here only; no code edit is needed to retune or to add a mode.
// All thresholds are STARTING VALUES from synthetic data (05-RESEARCH.md). None has been checked on a real recording.
// lo / hi are stated at k = 1; at runtime they scale by k = 1.5 - sensitivity (default 0.6 gives k = 0.9).
import type { FrameFeatures } from "../contracts.ts";

/** A frame after sanitising: camera fields are null when the camera is off, warming up, or the face is turned away. */
export interface Frame {
  t: number;
  speaking: boolean;
  loudnessZ: number;
  face: FrameFeatures["face"];
  gesture: FrameFeatures["gesture"];
  handVel: number | null;
  motion: number | null;
}

export type AggDef =
  | { kind: "quantile"; p: number }
  | { kind: "sustainedPeak"; holdMs: number; q: number }
  | { kind: "nod"; gate: number; minMs: number; maxMs: number; spanMs: number; detrendMs: number }
  | { kind: "pause"; bridgeMs: number };

export interface SignalDef {
  from: (f: Frame) => number | null; // per-frame value; null = no data on this frame
  speechDiscount?: number; // multiply the value by this on frames where speaking is true
  agg: AggDef;
  lo: number; // u = 0 at or below lo (times k)
  hi: number; // u = 1 at or above hi (times k)
  floor: number; // lo never drops below this, so the top of the slider does not fire on ordinary talking
  minFrames: number; // fewer frames with data = signal contributes nothing
}

export interface ModeRule {
  evidence: { signal: string; weight: number }[];
}

export interface Rules {
  signals: Record<string, SignalDef>;
  /** Modes decidable from evidence. Gesture-only modes have no entry; a held gesture is their only way in. */
  modes: Record<string, ModeRule>; // keyed by ModeId
  fireAt: number; // candidate when score >= fireAt * k ...
  strongAt: number; // ... or any one signal's u >= strongAt
  margin: number; // contenders are candidates within this of the top score; priority picks among them
  gesture: { minScore: number; bridgeMs: number; holdMs: number; minHoldMs: number }; // held >= max(minHoldMs, holdMs * k)
  face: { maxYaw: number; maxPitch: number; minConfidence: number }; // a face frame outside these is ignored
  maxFrames: number; // only the last maxFrames are read
  defaultSensitivity: number; // used when config.sensitivity is not a number
  liveSwitchMargin: number; // the live pill switches leader only when beaten by this much
}

const bs = (f: Frame, name: string) => Math.min(1, Math.max(0, f.face?.blendshapes?.[name] ?? 0));
const both = (f: Frame, a: string, b: string) => (f.face ? (bs(f, a) + bs(f, b)) / 2 : null);
const voiced = (f: Frame) => (f.speaking ? f.loudnessZ : null);
const peak = (holdMs: number, q: number) => ({ kind: "sustainedPeak", holdMs, q }) as const;

export const DEFAULT_RULES: Rules = {
  signals: {
    loudness_p90: { from: voiced, agg: { kind: "quantile", p: 0.9 }, lo: 1.5, hi: 3.5, floor: 1.6, minFrames: 6 },
    loudness_burst: { from: voiced, agg: peak(300, 0), lo: 2.5, hi: 4.5, floor: 2.2, minFrames: 6 },
    hand_speed: { from: (f) => f.handVel, agg: peak(300, 0.25), lo: 1.0, hi: 2.5, floor: 0.9, minFrames: 3 },
    frame_motion: { from: (f) => f.motion, agg: { kind: "quantile", p: 0.9 }, lo: 2, hi: 5, floor: 1.8, minFrames: 8 },
    brow_down: { from: (f) => both(f, "browDownLeft", "browDownRight"), agg: peak(400, 0.25), lo: 0.3, hi: 0.6, floor: 0.25, minFrames: 8 },
    brow_inner_up: { from: (f) => (f.face ? bs(f, "browInnerUp") : null), agg: peak(400, 0.25), lo: 0.3, hi: 0.6, floor: 0.25, minFrames: 8 },
    brow_asym: {
      from: (f) => (f.face ? Math.abs(bs(f, "browDownLeft") - bs(f, "browDownRight")) : null),
      agg: peak(400, 0.25), lo: 0.1, hi: 0.3, floor: 0.08, minFrames: 8,
    },
    head_roll: { from: (f) => (f.face ? Math.abs(f.face.headPose.roll) : null), agg: peak(600, 0.25), lo: 10, hi: 22, floor: 8, minFrames: 8 },
    pause_max: { from: (f) => (f.speaking ? 1 : 0), agg: { kind: "pause", bridgeMs: 150 }, lo: 1.2, hi: 3.0, floor: 1.0, minFrames: 2 },
    mouth_corner_up: {
      from: (f) => both(f, "mouthSmileLeft", "mouthSmileRight"), speechDiscount: 0.6,
      agg: peak(400, 0.25), lo: 0.3, hi: 0.6, floor: 0.25, minFrames: 8,
    },
    head_nod: {
      from: (f) => (f.face ? f.face.headPose.pitch : null),
      agg: { kind: "nod", gate: 3, minMs: 150, maxMs: 600, spanMs: 1500, detrendMs: 1100 },
      lo: 5, hi: 10, floor: 3.5, minFrames: 8,
    },
  },
  modes: {
    swarm: { evidence: [
      { signal: "loudness_p90", weight: 0.4 }, { signal: "loudness_burst", weight: 0.25 },
      { signal: "hand_speed", weight: 0.2 }, { signal: "frame_motion", weight: 0.15 }, { signal: "brow_down", weight: 0.35 },
    ] },
    research_first: { evidence: [
      { signal: "brow_inner_up", weight: 0.35 }, { signal: "brow_asym", weight: 0.15 },
      { signal: "head_roll", weight: 0.35 }, { signal: "pause_max", weight: 0.4 },
    ] },
    keep_going: { evidence: [{ signal: "mouth_corner_up", weight: 0.4 }, { signal: "head_nod", weight: 0.35 }] },
  },
  fireAt: 0.45,
  strongAt: 0.9,
  margin: 0.15,
  gesture: { minScore: 0.5, bridgeMs: 250, holdMs: 300, minHoldMs: 150 },
  face: { maxYaw: 35, maxPitch: 25, minConfidence: 0.5 },
  maxFrames: 2400,
  defaultSensitivity: 0.6,
  liveSwitchMargin: 0.2,
};
