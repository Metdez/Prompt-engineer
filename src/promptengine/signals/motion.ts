export const MOTION_W = 64;
export const MOTION_H = 48;

/**
 * Whole-frame motion between two grey frames of equal size, 0..1.
 * The median signed change is removed first, so a global brightness shift
 * (auto-exposure, a lamp) reads as no motion.
 */
export function frameDiff(prev: Uint8Array, next: Uint8Array): number {
  const n = Math.min(prev.length, next.length);
  if (n === 0) return 0;
  const d = new Int16Array(n);
  for (let i = 0; i < n; i++) d[i] = next[i] - prev[i];
  const median = Int16Array.from(d).sort()[n >> 1];
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(d[i] - median);
  return sum / n / 255;
}

// shortcut: floor rise and minimum are first guesses; tune in Phase 10 on real cameras.
const FLOOR_RISE = 1.01; // per frame, so the floor recovers from a one-off very still frame
const MIN_FLOOR = 0.002; // ~0.5 grey levels; stops a perfectly static fake camera dividing by 0

/** Motion relative to this session's noise floor: about 1 when still. */
export function createMotionMeter(): { push(raw: number): number } {
  let floor: number | null = null;
  return {
    push(raw) {
      floor = floor === null ? raw : Math.min(raw, floor * FLOOR_RISE);
      return raw / Math.max(floor, MIN_FLOOR);
    },
  };
}
