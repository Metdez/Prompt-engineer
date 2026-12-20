import type { GestureConfig } from './defaults.ts';
import type { Candidate } from './rules.ts';

export interface GestureOutput {
  id: string;
  score: number; // mean candidate score over the hold
  onset: boolean; // true only on the frame the hold is first confirmed
}

// Time-based hold gate: a candidate must persist holdMs (gaps under graceMs allowed) before it is emitted,
// and stays emitted until absent for exitMs. A new id always needs its own full hold.
export function createHoldTracker(cfg: GestureConfig) {
  let cur: { id: string; since: number; lastSeen: number; sum: number; n: number } | null = null;
  let confirmed: { id: string; lastSeen: number; score: number } | null = null;

  return function step(t: number, cand: Candidate | null): GestureOutput | null {
    let onset = false;
    if (cand) {
      const sameHold = cur?.id === cand.id && (t - cur.lastSeen <= cfg.graceMs || confirmed?.id === cand.id);
      if (cur && sameHold) cur = { ...cur, lastSeen: t, sum: cur.sum + cand.score, n: cur.n + 1 };
      else cur = { id: cand.id, since: t, lastSeen: t, sum: cand.score, n: 1 };
      const score = cur.sum / cur.n;
      if (confirmed?.id === cur.id) confirmed = { ...confirmed, lastSeen: t, score };
      else if (t - cur.since >= (cfg.holdMs[cur.id] ?? cfg.holdMs.taught)) {
        confirmed = { id: cur.id, lastSeen: t, score };
        onset = true;
      }
    }
    if (confirmed && t - confirmed.lastSeen > cfg.exitMs) confirmed = null;
    return confirmed && { id: confirmed.id, score: confirmed.score, onset };
  };
}
