// Hand-skeleton pictures for the gesture list: numbers in, SVG coordinates out. No image is read or stored.
import type { GestureTemplate } from '../contracts.ts';
import { points, vectorPoints, type P } from './geometry.ts';
import { isNegative, mirrorDistance, VECTOR_LENGTH } from './knn.ts';

// MediaPipe hand joints: thumb, four fingers, palm edge.
export const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
export const TIPS = [4, 8, 12, 16, 20];

// Built-in signs as 21 x,y landmarks (frame space, 4:3), made with the synthetic hand model in
// test/promptengine/gestures/synth.ts. picture.test.ts checks each one passes its own rule.
const ASPECT = 4 / 3;
export const BUILTIN_POSES: Record<string, number[]> = {
  Victory: [0.55, 1.05, 0.591, 0.98, 0.602, 0.899, 0.557, 0.864, 0.518, 0.894, 0.606, 0.813, 0.625, 0.711, 0.637, 0.648, 0.646, 0.599, 0.55, 0.8, 0.535, 0.684, 0.525, 0.61, 0.518, 0.556, 0.503, 0.82, 0.501, 0.801, 0.508, 0.871, 0.509, 0.888, 0.466, 0.845, 0.463, 0.831, 0.473, 0.879, 0.476, 0.894],
  'gesture:l': [0.55, 1.05, 0.591, 0.98, 0.653, 0.98, 0.706, 0.98, 0.751, 0.98, 0.606, 0.813, 0.617, 0.709, 0.624, 0.644, 0.629, 0.595, 0.55, 0.8, 0.55, 0.78, 0.55, 0.855, 0.55, 0.873, 0.503, 0.82, 0.501, 0.801, 0.508, 0.871, 0.509, 0.888, 0.466, 0.845, 0.463, 0.831, 0.473, 0.879, 0.476, 0.894],
  'gesture:ok': [0.55, 1.05, 0.591, 0.98, 0.631, 0.917, 0.638, 0.851, 0.615, 0.784, 0.606, 0.813, 0.614, 0.738, 0.613, 0.748, 0.609, 0.784, 0.55, 0.8, 0.55, 0.683, 0.55, 0.608, 0.55, 0.553, 0.503, 0.82, 0.493, 0.713, 0.487, 0.644, 0.482, 0.594, 0.466, 0.845, 0.45, 0.765, 0.44, 0.717, 0.431, 0.674],
  Thumb_Up: [0.6, 0.7, 0.554, 0.652, 0.554, 0.579, 0.554, 0.517, 0.554, 0.465, 0.443, 0.634, 0.431, 0.632, 0.474, 0.64, 0.485, 0.642, 0.435, 0.7, 0.422, 0.7, 0.471, 0.7, 0.483, 0.7, 0.448, 0.755, 0.436, 0.757, 0.482, 0.749, 0.493, 0.748, 0.465, 0.799, 0.456, 0.802, 0.487, 0.791, 0.497, 0.787],
  Thumb_Down: [0.6, 0.35, 0.646, 0.398, 0.646, 0.471, 0.646, 0.533, 0.646, 0.585, 0.757, 0.416, 0.769, 0.418, 0.726, 0.41, 0.715, 0.408, 0.765, 0.35, 0.778, 0.35, 0.729, 0.35, 0.717, 0.35, 0.752, 0.295, 0.764, 0.293, 0.718, 0.301, 0.707, 0.302, 0.735, 0.251, 0.744, 0.248, 0.713, 0.259, 0.703, 0.263],
  Open_Palm: [0.6, 0.95, 0.641, 0.88, 0.689, 0.827, 0.729, 0.782, 0.763, 0.743, 0.656, 0.712, 0.667, 0.609, 0.674, 0.544, 0.679, 0.495, 0.6, 0.7, 0.6, 0.583, 0.6, 0.507, 0.6, 0.452, 0.553, 0.72, 0.543, 0.613, 0.537, 0.544, 0.532, 0.494, 0.516, 0.745, 0.5, 0.665, 0.49, 0.617, 0.481, 0.574],
  'gesture:call_me': [0.55, 0.95, 0.591, 0.88, 0.649, 0.852, 0.699, 0.828, 0.741, 0.807, 0.606, 0.712, 0.608, 0.694, 0.601, 0.759, 0.6, 0.776, 0.55, 0.7, 0.55, 0.68, 0.55, 0.755, 0.55, 0.773, 0.503, 0.72, 0.501, 0.701, 0.508, 0.771, 0.509, 0.788, 0.466, 0.745, 0.45, 0.665, 0.44, 0.617, 0.431, 0.574],
};

const valid = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === VECTOR_LENGTH && v.every((x) => typeof x === 'number' && Number.isFinite(x));

// The taught sample closest to all the others (medoid): a pose the user really held, never an average.
// Upright by construction (toVector turns wrist -> middle knuckle up), so the hand's on-camera tilt is not kept.
export function templatePose(t: Pick<GestureTemplate, 'vectors'>): P[] | null {
  const vs = (t.vectors ?? []).filter(valid);
  if (!vs.length) return null;
  let best = vs[0];
  let bestSum = Infinity;
  for (const a of vs) {
    const sum = vs.reduce((s, b) => s + mirrorDistance(a, b), 0);
    if (sum < bestSum) [best, bestSum] = [a, sum];
  }
  return vectorPoints(best);
}

/** Pose for a gesture id: a taught template (it overrides a built-in of the same id), else the built-in, else null. */
export function gesturePose(id: string, library: GestureTemplate[]): P[] | null {
  const taught = library.find((t) => t.id === id);
  if (taught) return templatePose(taught);
  const lm = BUILTIN_POSES[id];
  return lm ? points(vectorPoints(lm).map(([x, y]) => ({ x, y })), ASPECT) : null;
}

// Mirrored, like the camera preview, then fitted into a size x size box with the aspect kept.
export function fitPose(p: P[], size = 24, pad = 2.5): P[] {
  const xs = p.map((q) => -q[0]);
  const ys = p.map((q) => q[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1;
  const k = (size - 2 * pad) / span;
  const [ox, oy] = [(size - (Math.max(...xs) - x0) * k) / 2, (size - (Math.max(...ys) - y0) * k) / 2];
  return p.map((_, i) => [ox + (xs[i] - x0) * k, oy + (ys[i] - y0) * k]);
}

/** Gestures mapped to a mode or skill that can be drawn, in map order. Negatives and dangling taught ids (template deleted) are left out. */
export const gesturesFor = (target: string, gestureMap: Record<string, string>, library: GestureTemplate[]): string[] =>
  Object.entries(gestureMap)
    .filter(([g, to]) => to === target && !isNegative(g) && gesturePose(g, library))
    .map(([g]) => g);
