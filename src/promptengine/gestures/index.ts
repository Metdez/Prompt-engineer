import type { GestureTemplate } from '../contracts.ts';
import { GESTURE_DEFAULTS, type GestureConfig } from './defaults.ts';
import { centre, dist, handScale, handTop, points, toVector, type HandObservation, type P } from './geometry.ts';
import { isNegative, matchLibrary, prepareLibrary } from './knn.ts';
import { ruleCandidates, type Candidate } from './rules.ts';
import { createHoldTracker, type GestureOutput } from './tracker.ts';

export { GESTURE_DEFAULTS, type GestureConfig } from './defaults.ts';
export type { HandObservation, Landmark } from './geometry.ts';
export type { GestureOutput } from './tracker.ts';
export { NONE_ID } from './knn.ts';
export { captureTemplate, photoTemplate, type TeachResult, type TemplateMeta } from './teach.ts';
export { parseGestureLibrary } from './library.ts';

// One recogniser per recording. Call step() for every hand tick with all hands MediaPipe returned (empty array = none).
// Returns the confirmed gesture for FrameFeatures.hand.gesture / gestureScore, or null.
export function createGestureRecognizer(opts: { library?: GestureTemplate[]; config?: GestureConfig } = {}) {
  const cfg = opts.config ?? GESTURE_DEFAULTS;
  const lib = prepareLibrary(opts.library ?? [], cfg);
  // A taught template with a built-in id (e.g. gesture:l on the owner's own hand) replaces that rule.
  const overridden = new Set(lib.filter((p) => !isNegative(p.id)).map((p) => p.id));
  const track = createHoldTracker(cfg);
  const lastCentre = new Map<string, { t: number; c: P }>();

  function handCandidates(t: number, hand: HandObservation): Candidate[] {
    const p = points(hand.landmarks, hand.aspect);
    const scale = handScale(p);
    const c = centre(p);
    const prev = lastCentre.get(hand.handedness);
    lastCentre.set(hand.handedness, { t, c });
    const speed = prev && t > prev.t ? dist(c, prev.c) / scale / ((t - prev.t) / 1000) : 0;

    const g = cfg.guards;
    if (scale < g.minHandScale || handTop(hand.landmarks) > g.handTopMaxY || speed > g.maxSpeed) return [];
    const out = ruleCandidates(hand, speed, cfg).filter((x) => !overridden.has(x.id));
    const taught = matchLibrary(toVector(hand.landmarks, hand.aspect), lib, cfg);
    if (taught) out.push(taught);
    return out;
  }

  return function step(t: number, hands: HandObservation[]): GestureOutput | null {
    const all = hands.flatMap((h) => handCandidates(t, h));
    const ids = new Set(all.map((x) => x.id));
    // two different gestures at once is ambiguous: emit nothing
    const cand = ids.size === 1 ? all.reduce((a, b) => (b.score > a.score ? b : a)) : null;
    return track(t, cand);
  };
}
