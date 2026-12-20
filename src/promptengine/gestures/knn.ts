import type { GestureTemplate } from '../contracts.ts';
import type { GestureConfig } from './defaults.ts';
import { fingerStates, mirrorVector, vectorPoints } from './geometry.ts';
import type { Candidate } from './rules.ts';

export const VECTOR_LENGTH = 42;
export const NONE_ID = 'gesture:_none';
// ids starting gesture:_ are negatives (rest, typing, talking): nearest one means "no gesture". The UI hides them.
export const isNegative = (id: string) => id.startsWith('gesture:_');

export interface PreparedVector {
  id: string;
  name: string;
  vector: number[];
  sig: number[];
  few: boolean;
}

// GestureTemplate.landmarks holds `samples` normalised 42-number vectors back to back.
export function prepareLibrary(templates: GestureTemplate[], cfg: GestureConfig): PreparedVector[] {
  return templates.flatMap((t) => {
    const out: PreparedVector[] = [];
    for (let i = 0; i + VECTOR_LENGTH <= t.landmarks.length; i += VECTOR_LENGTH) {
      const vector = t.landmarks.slice(i, i + VECTOR_LENGTH);
      out.push({ id: t.id, name: t.name, vector, sig: fingerStates(vectorPoints(vector), cfg), few: t.samples < cfg.knn.fewSamples });
    }
    return out;
  });
}

const l2 = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));

// Distance to the hand or its mirror image, so either hand matches.
export const mirrorDistance = (q: number[], v: number[]) => Math.min(l2(q, v), l2(mirrorVector(q), v));

// Nearest neighbour per id; returns the best id and distances.
export function nearest(q: number[], lib: PreparedVector[]) {
  const best = new Map<string, { d: number; p: PreparedVector }>();
  for (const p of lib) {
    const d = mirrorDistance(q, p.vector);
    const cur = best.get(p.id);
    if (!cur || d < cur.d) best.set(p.id, { d, p });
  }
  return [...best.values()].sort((a, b) => a.d - b.d);
}

export function matchLibrary(q: number[], lib: PreparedVector[], cfg: GestureConfig): Candidate | null {
  if (!lib.some((p) => isNegative(p.id))) return null; // the none class is mandatory
  const [first, second] = nearest(q, lib);
  if (!first || isNegative(first.p.id)) return null;
  const tau = cfg.knn.tau * (first.p.few ? cfg.knn.fewTauScale : 1);
  if (first.d >= tau) return null;
  if (second && first.d >= cfg.knn.ratio * second.d) return null;
  const qs = fingerStates(vectorPoints(q), cfg);
  if (qs.some((s, i) => s !== -1 && first.p.sig[i] !== -1 && s !== first.p.sig[i])) return null;
  return { id: first.p.id, score: 1 - first.d / tau };
}
