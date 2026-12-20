import type { GestureConfig } from './defaults.ts';

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

// One hand as MediaPipe GestureRecognizer reports it, adapted by the capture loop. No MediaPipe import here.
export interface HandObservation {
  landmarks: Landmark[]; // 21 points from the un-mirrored frame, normalised 0..1, never clamped (wrist may sit below the frame)
  handedness: 'Left' | 'Right';
  canned: { label: string; score: number } | null; // gestures[i]?.[0]; null when MediaPipe returned none
  aspect: number; // frame width / height
}

export type P = [number, number];

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// x and y in one unit (frame heights), y down
export const points = (lm: Landmark[], aspect: number): P[] => lm.map((p) => [p.x * aspect, p.y]);

export function angleDeg(a: P, b: P): number {
  const c = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

export const handScale = (p: P[]) => dist(p[0], p[9]);
export const centre = (p: P[]): P => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
export const handTop = (lm: Landmark[]) => Math.min(...lm.map((l) => l.y));
export const rollDeg = (p: P[]) => angleDeg(sub(p[9], p[0]), [0, -1]);
export const thumbDir = (p: P[]) => sub(p[4], p[2]);
export const indexDir = (p: P[]) => sub(p[8], p[5]);

// Ratios order T I M R P. Distances only, so they survive roll, mirroring and the vector normalisation.
export function fingerRatios(p: P[]): number[] {
  const out = [dist(p[4], p[17]) / dist(p[2], p[17])];
  for (const [mcp, tip] of [[5, 8], [9, 12], [13, 16], [17, 20]]) out.push(dist(p[tip], p[0]) / dist(p[mcp], p[0]));
  return out;
}

// 1 extended, 0 curled, -1 unknown
export function fingerStates(p: P[], cfg: GestureConfig): number[] {
  return fingerRatios(p).map((r, i) => {
    const t = i === 0 ? cfg.thumb : cfg.curl;
    return r >= t.extendedMin ? 1 : r <= t.curledMax ? 0 : -1;
  });
}

// Palm toward the camera: z of (index mcp - wrist) x (pinky mcp - wrist), sign flipped by handedness.
// MediaPipe >= 0.10.5 labels the subject's own hand on un-mirrored input (google-ai-edge/mediapipe#6376), so a right
// palm shows its thumb side on the image's right and the cross is negative (y down).
export function palmFacing(p: P[], handedness: 'Left' | 'Right'): boolean {
  const a = sub(p[5], p[0]);
  const b = sub(p[17], p[0]);
  return (handedness === 'Right') === a[0] * b[1] - a[1] * b[0] < 0;
}

// kinivi normalisation (subtract wrist, flatten, divide by max abs) plus aspect correction and rotation so wrist -> middle knuckle points up.
export function toVector(lm: Landmark[], aspect: number): number[] {
  const p = points(lm, aspect);
  const [vx, vy] = sub(p[9], p[0]);
  const n = Math.hypot(vx, vy) || 1;
  const c = -vy / n;
  const s = -vx / n;
  const flat = p.flatMap(([x, y]) => {
    const dx = x - p[0][0];
    const dy = y - p[0][1];
    return [dx * c - dy * s, dx * s + dy * c];
  });
  const max = Math.max(...flat.map(Math.abs)) || 1;
  return flat.map((v) => v / max + 0); // + 0 turns -0 into 0
}

export const mirrorVector = (v: number[]) => v.map((x, i) => (i % 2 === 0 && x !== 0 ? -x : x));

export function vectorPoints(v: number[]): P[] {
  const out: P[] = [];
  for (let i = 0; i < v.length; i += 2) out.push([v[i], v[i + 1]]);
  return out;
}
