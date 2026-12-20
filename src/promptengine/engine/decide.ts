import type { FrameFeatures, SignalTimeline, EngineConfig, ModeDecision, Evidence } from '../contracts.ts';
import type { Rules } from './defaults.ts';
import { kOf, uMap, DEFAULT_RULES, DEFAULT_PRIORITY, DEFAULT_GESTURE_MAP } from './defaults.ts';
import { heldMs } from './aggregate.ts';
import { extractSignal, buildSignalIdMap, type SignalResult } from './signals.ts';

export interface SignalTrace {
  id: string;
  raw: number;
  u: number;
  skipped?: string;
}

export interface ModeScore {
  mode: string;
  score: number;
  signals: SignalTrace[];
  candidate: boolean;
  strong: boolean;
}

export interface DecisionTrace {
  mode: string | null;
  confidence: number;
  firedFromGesture: boolean;
  gestureResult: { mode: string; heldMs: number } | null;
  modeScores: ModeScore[];
  contenders: string[];
  tieBreak: string | null;
}

export function createDecide(rules: Rules): {
  decide: (timeline: SignalTimeline, config: EngineConfig) => ModeDecision;
  explain: (timeline: SignalTimeline, config: EngineConfig) => DecisionTrace;
} {
  buildSignalIdMap(rules.signals);

  function explain(
    timeline: SignalTimeline,
    config: EngineConfig,
  ): DecisionTrace {
    const frames = sanitize(timeline.frames);
    const k = kOf(config.sensitivity);
    const gestureMap = (config as unknown as Record<string, unknown>).gestureMap as Record<string, string> | undefined ?? DEFAULT_GESTURE_MAP;
    const priority = (config as unknown as Record<string, unknown>).priority as string[] | undefined ?? DEFAULT_PRIORITY;
    const enabledModes = new Set(config.enabledModes);

    const gestureResult = runGestureStage(frames, gestureMap, enabledModes, k);
    if (gestureResult) {
      return {
        mode: gestureResult.mode,
        confidence: 1.0,
        firedFromGesture: true,
        gestureResult,
        modeScores: [],
        contenders: [gestureResult.mode],
        tieBreak: null,
      };
    }

    const signalResults = extractAllSignals(rules.signals, frames);
    const modeScores = scoreAllModes(rules.modes, signalResults, rules.signals, k, enabledModes);

    const fireThreshold = 0.45 * k;
    const strongAt = 0.9;

    for (const ms of modeScores) {
      ms.candidate = ms.score >= fireThreshold || ms.strong;
    }

    const candidates = modeScores.filter((ms) => ms.candidate);
    let mode: string | null = null;
    let confidence = 0;
    let contenders: string[] = [];
    let tieBreak: string | null = null;

    if (candidates.length > 0) {
      const top = Math.max(...candidates.map((c) => c.score));
      contenders = candidates
        .filter((c) => c.score >= top - rules.margin)
        .map((c) => c.mode);

      const winner = priority.find((m) => contenders.includes(m));
      if (winner) {
        mode = winner;
        tieBreak = contenders.length > 1 ? winner : null;
      } else {
        mode = contenders.sort()[0];
      }

      const winnerScore = modeScores.find((ms) => ms.mode === mode);
      confidence = winnerScore?.score ?? 0;
    }

    return {
      mode,
      confidence,
      firedFromGesture: false,
      gestureResult: null,
      modeScores,
      contenders,
      tieBreak,
    };
  }

  function decide(
    timeline: SignalTimeline,
    config: EngineConfig,
  ): ModeDecision {
    const trace = explain(timeline, config);
    const evidence: Evidence[] = [];

    if (trace.mode !== null) {
      if (trace.firedFromGesture && trace.gestureResult) {
        evidence.push({
          mode: trace.mode,
          score: 1.0,
          fired: true,
          topReason: `gesture:${trace.gestureResult.mode} held ${trace.gestureResult.heldMs.toFixed(0)}ms`,
        });
      } else {
        const modeScore = trace.modeScores.find((ms) => ms.mode === trace.mode);
        if (modeScore) {
          for (const sig of modeScore.signals.sort((a, b) => b.u - a.u)) {
            if (sig.u > 0) {
              evidence.push({
                mode: trace.mode,
                score: sig.u,
                fired: true,
                topReason: sig.id,
              });
            }
          }
        }
      }
    }

    return {
      mode: trace.mode,
      evidence,
      firedFromGesture: trace.firedFromGesture,
    };
  }

  return { decide, explain };
}

function runGestureStage(
  frames: FrameFeatures[],
  gestureMap: Record<string, string>,
  enabledModes: Set<string>,
  k: number,
): { mode: string; heldMs: number } | null {
  if (frames.length === 0) return null;

  const ts = frames.map((f) => f.t);
  const ids = frames.map((f) => f.hand.gesture);
  const scores = frames.map((f) => f.hand.gestureScore);

  const seen = new Set<string>();
  let best: { mode: string; heldMs: number; endT: number } | null = null;
  const requiredHold = Math.max(150, 300 * k);

  for (let i = 0; i < ids.length; i++) {
    const gid = ids[i];
    if (gid === null || seen.has(gid)) continue;
    if (!Object.hasOwn(gestureMap, gid)) continue;

    const targetMode = gestureMap[gid];
    if (typeof targetMode !== 'string' || targetMode === 'none') continue;
    if (!enabledModes.has(targetMode)) continue;

    seen.add(gid);
    const held = heldMs(ts, ids, scores, gid);
    if (held >= requiredHold) {
      const endT = ts[ts.length - 1];
      if (
        best === null ||
        held > best.heldMs ||
        (held === best.heldMs && endT > best.endT)
      ) {
        best = { mode: targetMode, heldMs: held, endT };
      }
    }
  }

  return best ? { mode: best.mode, heldMs: best.heldMs } : null;
}

function extractAllSignals(
  signals: Record<string, { needs: string; agg: object; lo: number; hi: number; floor?: number; speechDiscount?: number }>,
  frames: FrameFeatures[],
): Record<string, SignalResult> {
  const results: Record<string, SignalResult> = {};
  for (const [id, def] of Object.entries(signals)) {
    results[id] = extractSignal(def as never, frames);
  }
  return results;
}

function scoreAllModes(
  modes: Record<string, { evidence: { signal: string; weight: number }[] }>,
  signalResults: Record<string, SignalResult>,
  signalDefs: Record<string, { lo: number; hi: number; floor?: number }>,
  k: number,
  enabledModes: Set<string>,
): ModeScore[] {
  const scores: ModeScore[] = [];

  for (const [modeId, rule] of Object.entries(modes)) {
    if (!enabledModes.has(modeId)) continue;

    const traces: SignalTrace[] = [];
    let totalScore = 0;
    let hasStrong = false;

    for (const ev of rule.evidence) {
      const sig = signalResults[ev.signal];
      if (!sig) continue;

      const def = signalDefs[ev.signal];
      if (!def) continue;

      const u = sig.skipped
        ? 0
        : uMap(sig.raw, def.lo, def.hi, k, def.floor);

      traces.push({ id: ev.signal, raw: sig.raw, u, skipped: sig.skipped });
      totalScore += ev.weight * u;
      if (u >= 0.9) hasStrong = true;
    }

    scores.push({
      mode: modeId,
      score: Math.min(1, totalScore),
      signals: traces,
      candidate: false,
      strong: hasStrong,
    });
  }

  return scores;
}

function sanitize(frames: FrameFeatures[]): FrameFeatures[] {
  if (frames.length === 0) return [];

  const valid = frames.filter((f) => Number.isFinite(f.t));
  const sorted = valid.filter((f, i) => i === 0 || f.t >= valid[i - 1].t);
  const capped = sorted.length > 2400 ? sorted.slice(-2400) : sorted;

  return capped.map((f) => ({
    ...f,
    rms: clampFinite(f.rms, 0, 1),
    loudnessDb: Number.isFinite(f.loudnessDb) ? f.loudnessDb : 0,
    loudnessRelative: clampFinite(f.loudnessRelative, 0, 10),
    pauseMs: Number.isFinite(f.pauseMs) && f.pauseMs >= 0 ? f.pauseMs : 0,
    blendshapes: clampBlendshapes(f.blendshapes),
    head: {
      pitch: clampFinite(f.head.pitch, -90, 90),
      yaw: clampFinite(f.head.yaw, -90, 90),
      roll: clampFinite(f.head.roll, -90, 90),
    },
    headMotion: clampFinite(f.headMotion, 0, 100),
    hand: {
      detected: f.hand.detected,
      landmarks: f.hand.landmarks,
      gesture: f.hand.gesture,
      gestureScore: clampFinite(f.hand.gestureScore, 0, 1),
    },
    handMotion: clampFinite(f.handMotion, 0, 100),
    frameMotion: clampFinite(f.frameMotion, 0, 100),
  }));
}

function clampFinite(x: number, lo: number, hi: number): number {
  if (!Number.isFinite(x)) return lo;
  return Math.min(hi, Math.max(lo, x));
}

function clampBlendshapes(
  bs: FrameFeatures['blendshapes'],
): FrameFeatures['blendshapes'] {
  const out = {} as FrameFeatures['blendshapes'];
  for (const key of Object.keys(bs) as (keyof typeof bs)[]) {
    out[key] = clampFinite(bs[key], 0, 1);
  }
  return out;
}
