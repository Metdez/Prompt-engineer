import type { CameraState, FrameFeatures, SignalTimeline } from '../contracts.ts';
import type { FaceFeatures } from './face.ts';
import { handSpeed, type HandFeatures } from './hand.ts';

export interface TickInput {
  t: number; // ms since begin()
  loudnessZ: number;
  speaking: boolean;
  motion: number;
  /** Camera on but not delivering yet. */
  warmup?: boolean;
  /** null: looked, nothing found. Omitted: not measured this tick, so the last result carries over. */
  face?: FaceFeatures | null;
  hand?: HandFeatures | null;
  /** The confirmed gesture for this tick (the hold check lives outside this builder). */
  gesture?: { id: string; score: number } | null;
}

export interface TimelineBuilder {
  /** Returns the frame it stored, or null when `t` did not increase. */
  add(input: TickInput): FrameFeatures | null;
  finish(camera: CameraState, durationMs: number): SignalTimeline;
}

export const KEEP_MS = 120_000; // K1: frames are capped at the last 120 s
const PEAK_MS = 300; // handVel is the peak wrist speed over this window

export function createTimeline(keepMs = KEEP_MS): TimelineBuilder {
  let frames: FrameFeatures[] = [];
  let lastT = -Infinity;
  let face: FaceFeatures | null = null;
  let faceWidth = 0; // from the last tick that found a face
  let hand: { t: number; h: HandFeatures } | null = null;
  let speeds: { t: number; v: number }[] = [];
  let gesture: FrameFeatures['gesture'] = null;

  return {
    add(i) {
      if (!(i.t > lastT)) return null;
      lastT = i.t;

      if (i.warmup) {
        face = null;
        hand = null;
        speeds = [];
        gesture = null;
      }
      if (i.face !== undefined) {
        face = i.face;
        if (i.face) faceWidth = i.face.faceWidth;
      }
      if (i.hand !== undefined) {
        const v = i.hand && hand ? handSpeed(hand.h.wrist, i.hand.wrist, i.t - hand.t, faceWidth) : null;
        if (v !== null) speeds.push({ t: i.t, v });
        if (!i.hand) speeds = [];
        hand = i.hand ? { t: i.t, h: i.hand } : null;
      }
      if (i.gesture !== undefined) gesture = i.gesture;
      speeds = speeds.filter((s) => s.t > i.t - PEAK_MS);

      const frame: FrameFeatures = {
        t: i.t,
        ...(i.warmup ? { warmup: true } : {}),
        face: face && { blendshapes: face.blendshapes, headPose: face.headPose },
        gesture,
        handVel: hand ? Math.max(0, ...speeds.map((s) => s.v)) : null,
        motion: i.warmup ? 0 : i.motion,
        loudnessZ: i.loudnessZ,
        speaking: i.speaking,
      };
      frames.push(frame);
      if (frames[0].t <= i.t - keepMs) frames = frames.filter((f) => f.t > i.t - keepMs);
      return frame;
    },
    finish(camera, durationMs) {
      return { camera, durationMs, frames };
    },
  };
}
