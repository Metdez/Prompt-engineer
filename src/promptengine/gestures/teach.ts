import type { GestureTemplate } from '../contracts.ts';
import { GESTURE_DEFAULTS, type GestureConfig } from './defaults.ts';
import { centre, dist, handScale, points, toVector, type HandObservation } from './geometry.ts';
import { mirrorDistance, prepareLibrary } from './knn.ts';

export interface TemplateMeta {
  id: string; // gesture:<slug>; gesture:_none for a negative sample (resting hand)
  name: string;
  target: string; // mode id or snippet key
  createdAt: number;
}

export type TeachResult = { ok: true; template: GestureTemplate } | { ok: false; problems: string[] };

export const GESTURE_ID = /^gesture:[a-z0-9_-]{1,32}$/;

// Teach flow (K6): 20-30 live frames of one held pose. Returns a numbers-only template or what to fix.
export function captureTemplate(
  frames: { t: number; hand: HandObservation | null }[],
  meta: TemplateMeta,
  library: GestureTemplate[] = [],
  cfg: GestureConfig = GESTURE_DEFAULTS,
): TeachResult {
  const usable = frames.filter((f) => f.hand).slice(0, cfg.teach.maxFrames) as { t: number; hand: HandObservation }[];
  const problems: string[] = [];
  if (usable.length < cfg.teach.minFrames) problems.push(`need at least ${cfg.teach.minFrames} frames with a hand`);
  for (let i = 1; i < usable.length; i++) {
    const a = points(usable[i - 1].hand.landmarks, usable[i - 1].hand.aspect);
    const b = points(usable[i].hand.landmarks, usable[i].hand.aspect);
    const dt = (usable[i].t - usable[i - 1].t) / 1000;
    if (dt > 0 && dist(centre(a), centre(b)) / handScale(b) / dt > cfg.guards.maxSpeed) {
      problems.push('hold the hand still');
      break;
    }
  }
  return finish(usable.map((f) => f.hand), meta, library, cfg, problems, true);
}

// Photo path: one or more still images of the pose. No frame count or speed check.
export function photoTemplate(
  photos: HandObservation[],
  meta: TemplateMeta,
  library: GestureTemplate[] = [],
  cfg: GestureConfig = GESTURE_DEFAULTS,
): TeachResult {
  return finish(photos, meta, library, cfg, photos.length ? [] : ['no hand found in the photo'], false);
}

function finish(
  hands: HandObservation[],
  meta: TemplateMeta,
  library: GestureTemplate[],
  cfg: GestureConfig,
  problems: string[],
  live: boolean,
): TeachResult {
  const T = cfg.teach;
  if (!GESTURE_ID.test(meta.id)) problems.push('invalid gesture id');
  if (new Set(hands.map((h) => h.handedness)).size > 1) problems.push('use the same hand throughout');
  // fingertips and knuckles only: the wrist and thumb base may sit below the frame edge
  const inFrame = (h: HandObservation) =>
    h.landmarks.slice(2).every((l) => l.x >= T.inFrameMin && l.x <= T.inFrameMax && l.y >= T.inFrameMin && l.y <= T.inFrameMax);
  if (!hands.every(inFrame)) problems.push('keep all fingers inside the frame');
  if (hands.some((h) => handScale(points(h.landmarks, h.aspect)) < cfg.guards.minHandScale)) problems.push('move the hand closer');

  const vectors = hands.map((h) => toVector(h.landmarks, h.aspect).map((v) => Math.round(v * 1e4) / 1e4));
  if (live && vectors.length > 1) {
    const d: number[] = [];
    for (let i = 0; i < vectors.length; i++) for (let j = i + 1; j < vectors.length; j++) d.push(mirrorDistance(vectors[i], vectors[j]));
    d.sort((a, b) => a - b);
    const median = d[Math.floor(d.length / 2)];
    if (median < T.minSpread) problems.push('samples are identical; move the hand slightly');
    if (median > T.maxSpread) problems.push('samples vary too much; hold one pose');
  }

  // Cross-confusion: the new samples must sit clearly apart from every other stored gesture, negatives included.
  const others = prepareLibrary(library.filter((t) => t.id !== meta.id), cfg);
  if (others.length && vectors.length) {
    const limit = cfg.knn.tau * T.confusionMargin;
    const close = new Map<string, number>();
    for (const v of vectors) {
      let best: { d: number; name: string } | null = null;
      for (const o of others) {
        const d = mirrorDistance(v, o.vector);
        if (!best || d < best.d) best = { d, name: o.name };
      }
      if (best && best.d < limit) close.set(best.name, (close.get(best.name) ?? 0) + 1);
    }
    for (const [name, n] of close) if (n > vectors.length * (1 - T.confusionShare)) problems.push(`looks like ${name}`);
  }

  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    template: { id: meta.id, name: meta.name, target: meta.target, createdAt: meta.createdAt, samples: vectors.length, landmarks: vectors.flat() },
  };
}
