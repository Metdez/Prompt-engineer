export interface SignalDef {
  needs: 'audio' | 'face' | 'hand' | 'motion';
  agg:
    | { kind: 'quantile'; p: number }
    | { kind: 'sustainedPeak'; holdMs: number; q: number }
    | { kind: 'nod' }
    | { kind: 'pause' };
  lo: number;
  hi: number;
  floor?: number;
  speechDiscount?: number;
}

export interface ModeRule {
  evidence: { signal: string; weight: number }[];
  fireAt?: number;
  strongAt?: number;
}

export interface Rules {
  signals: Record<string, SignalDef>;
  modes: Record<string, ModeRule>;
  margin: number;
}

export const kOf = (s: number): number => 1.5 - Math.min(1, Math.max(0, s));

export function uMap(
  x: number,
  lo: number,
  hi: number,
  k: number,
  floor = -Infinity,
): number {
  const l = Math.max(lo * k, floor);
  const h = Math.max(hi * k, l + 1e-6);
  return Math.min(1, Math.max(0, (x - l) / (h - l)));
}

export const DEFAULT_PRIORITY = ['research_first', 'swarm', 'keep_going'];

export const DEFAULT_RULES: Rules = {
  signals: {
    loudness_p90: {
      needs: 'audio',
      agg: { kind: 'quantile', p: 0.9 },
      lo: 1.5,
      hi: 3.5,
      floor: 1.6,
    },
    loudness_burst: {
      needs: 'audio',
      agg: { kind: 'sustainedPeak', holdMs: 300, q: 0 },
      lo: 2.5,
      hi: 4.5,
      floor: 2.2,
    },
    hand_speed: {
      needs: 'hand',
      agg: { kind: 'sustainedPeak', holdMs: 300, q: 0.25 },
      lo: 1.0,
      hi: 2.5,
      floor: 0.9,
    },
    frame_motion: {
      needs: 'motion',
      agg: { kind: 'quantile', p: 0.9 },
      lo: 2,
      hi: 5,
      floor: 1.8,
    },
    brow_down: {
      needs: 'face',
      agg: { kind: 'sustainedPeak', holdMs: 400, q: 0.25 },
      lo: 0.3,
      hi: 0.6,
      floor: 0.25,
    },
    brow_inner_up: {
      needs: 'face',
      agg: { kind: 'sustainedPeak', holdMs: 400, q: 0.25 },
      lo: 0.3,
      hi: 0.6,
      floor: 0.25,
    },
    brow_asym: {
      needs: 'face',
      agg: { kind: 'sustainedPeak', holdMs: 400, q: 0.25 },
      lo: 0.1,
      hi: 0.3,
      floor: 0.08,
    },
    head_roll: {
      needs: 'face',
      agg: { kind: 'sustainedPeak', holdMs: 600, q: 0.25 },
      lo: 10,
      hi: 22,
      floor: 8,
    },
    pause_max: {
      needs: 'audio',
      agg: { kind: 'pause' },
      lo: 1.2,
      hi: 3.0,
      floor: 1.0,
    },
    mouth_corner_up: {
      needs: 'face',
      agg: { kind: 'sustainedPeak', holdMs: 400, q: 0.25 },
      lo: 0.3,
      hi: 0.6,
      floor: 0.25,
      speechDiscount: 0.6,
    },
    head_nod: {
      needs: 'face',
      agg: { kind: 'nod' },
      lo: 5,
      hi: 10,
      floor: 3.5,
    },
  },

  modes: {
    swarm: {
      evidence: [
        { signal: 'loudness_p90', weight: 0.4 },
        { signal: 'loudness_burst', weight: 0.25 },
        { signal: 'hand_speed', weight: 0.2 },
        { signal: 'frame_motion', weight: 0.15 },
        { signal: 'brow_down', weight: 0.35 },
      ],
    },
    research_first: {
      evidence: [
        { signal: 'brow_inner_up', weight: 0.35 },
        { signal: 'brow_asym', weight: 0.15 },
        { signal: 'head_roll', weight: 0.35 },
        { signal: 'pause_max', weight: 0.4 },
      ],
    },
    keep_going: {
      evidence: [
        { signal: 'mouth_corner_up', weight: 0.4 },
        { signal: 'head_nod', weight: 0.35 },
      ],
    },
  },

  margin: 0.15,
};

export const DEFAULT_GESTURE_MAP: Record<string, string> = {
  Victory: 'swarm',
  Thumb_Up: 'keep_going',
  OK: 'keep_going',
  ILoveYou: 'research_first',
  Open_Palm: 'plan_first',
  Call_Me: 'grill_me',
  Thumb_Down: 'review_it',
};
