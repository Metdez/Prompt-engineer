/** dBFS of an RMS value; silence floors at -180. */
export function rmsToDb(rms: number): number {
  return 20 * Math.log10(Math.max(rms, 1e-9));
}

// ---------------------------------------------------------------------------
// Per-device baseline: rolling median/MAD of the dB of speaking ticks.
// The caller keeps one per microphone deviceId (plain JSON, fits localStorage).
// ---------------------------------------------------------------------------

export interface LoudnessBaseline {
  samples: number[];
}

// shortcut: defaults and sizes are first guesses (research A7); tune in Phase 10 on real recordings.
export const DEFAULT_STATS = { median: -28, mad: 4 };
const MIN_SAMPLES = 40; // ~2 s of speech at 20 Hz before the baseline replaces the defaults
const MAX_SAMPLES = 1200; // ~60 s of speech; older samples roll off, so the baseline adapts slowly
const MIN_MAD = 1;

export function addSample(b: LoudnessBaseline, db: number): LoudnessBaseline {
  const samples = [...b.samples, db];
  return { samples: samples.length > MAX_SAMPLES ? samples.slice(-MAX_SAMPLES) : samples };
}

export function baselineStats(b: LoudnessBaseline): { median: number; mad: number } {
  if (b.samples.length < MIN_SAMPLES) return DEFAULT_STATS;
  const median = medianOf(b.samples);
  const mad = medianOf(b.samples.map((s) => Math.abs(s - median)));
  return { median, mad: Math.max(mad, MIN_MAD) };
}

/** Robust z-score of a dB value against the baseline (1.4826 makes MAD comparable to a std dev). */
export function zScore(db: number, stats: { median: number; mad: number }): number {
  return (db - stats.median) / (1.4826 * Math.max(stats.mad, MIN_MAD));
}

function medianOf(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// ---------------------------------------------------------------------------
// Voice activity on a dB series (the engine derives pauses from it).
// A state change needs HOLD_MS of the new state, so clicks and short dips are bridged.
// ---------------------------------------------------------------------------

// shortcut: margin, floor and rise are first guesses (research A7); tune in Phase 10.
const SPEECH_MARGIN_DB = 6;
const FLOOR_RISE_DB_PER_S = 3;
const HOLD_MS = 150;

export interface Vad {
  /** Returns whether the user is speaking at time t (ms). */
  push(t: number, db: number): boolean;
}

export function createVad(): Vad {
  let floor: number | null = null; // starts at the first sample
  let lastT: number | null = null;
  let speaking = false;
  let candidateSince: number | null = null; // when the raw state started disagreeing with `speaking`

  return {
    push(t, db) {
      const dt = lastT === null ? 0 : Math.max(0, t - lastT);
      lastT = t;
      floor = floor === null ? db : Math.min(db, floor + (FLOOR_RISE_DB_PER_S * dt) / 1000);
      const raw = db > floor + SPEECH_MARGIN_DB;
      if (raw === speaking) {
        candidateSince = null;
      } else {
        candidateSince ??= t;
        if (t - candidateSince >= HOLD_MS) {
          speaking = raw;
          candidateSince = null;
        }
      }
      return speaking;
    },
  };
}
