import type { GestureConfig } from './defaults.ts';
import {
  angleDeg, dist, fingerRatios, fingerStates, handScale, handTop, indexDir, palmFacing, points, rollDeg, thumbDir,
  type HandObservation,
} from './geometry.ts';

export interface Candidate {
  id: string;
  score: number;
}

// Built-in gestures that pass geometry (and, for the four canned ids, an acceptable label) on this frame.
// speed is hand lengths per second, measured by the caller.
export function ruleCandidates(hand: HandObservation, speed: number, cfg: GestureConfig): Candidate[] {
  const p = points(hand.landmarks, hand.aspect);
  const r = fingerRatios(p);
  const s = fingerStates(p, cfg);
  const sig = (want: string) => [...want].every((c, i) => c === '-' || Number(c) === s[i]);
  const thumbsVertical = (down: boolean) => angleDeg(thumbDir(p), [0, down ? 1 : -1]) <= cfg.thumbDirMaxDeg;
  const lAngle = angleDeg(thumbDir(p), indexDir(p));

  const pass: Record<string, boolean> = {
    Victory: sig('-1100') && rollDeg(p) <= cfg.victoryRollMaxDeg,
    'gesture:l': sig('11000') && lAngle >= cfg.lAngleDeg.min && lAngle <= cfg.lAngleDeg.max,
    'gesture:ok': sig('--111') && dist(p[4], p[8]) / handScale(p) < cfg.okTipGapMax,
    Thumb_Up: sig('10000') && thumbsVertical(false),
    Thumb_Down: sig('10000') && thumbsVertical(true) && p[4][1] > p[0][1],
    Open_Palm:
      sig('11111') &&
      palmFacing(p, hand.handedness) &&
      rollDeg(p) <= cfg.palmRollMaxDeg &&
      speed <= cfg.guards.palmMaxSpeed &&
      handTop(hand.landmarks) <= cfg.guards.palmTopMaxY,
    'gesture:call_me': sig('10001') && r[4] >= cfg.curl.extendedMin + cfg.callMePinkyMargin,
  };

  const out: Candidate[] = [];
  for (const [id, ok] of Object.entries(pass)) {
    if (!ok) continue;
    const accepted = cfg.labels[id];
    if (accepted && hand.canned && !accepted.includes(hand.canned.label)) continue;
    const labelled = hand.canned?.label === id;
    // MediaPipe agreeing can only raise the score: a low-confidence label must not sink a geometry pass below the engine floor
    out.push({ id, score: labelled ? Math.max(hand.canned!.score, cfg.geometryScore) : cfg.geometryScore });
  }
  return out;
}
