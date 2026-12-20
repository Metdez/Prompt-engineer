// One recording's signal timeline -> at most one mode, plus further hand-sign actions in `also`. Pure: no clock, no randomness, never throws.
// Stage 1: held, mapped gestures win outright, each distinct target once, in the order shown. Stage 2: neutral signals -> per-mode score.
// Stage 3: candidates (score >= fireAt*k or one strong signal); among those near the top, priority decides.
import type { DecideMode, EngineConfig, Evidence, ModeDecision, ModeId, SignalTimeline, SkillId, SnippetId } from "../contracts.ts";
import { heldSpan, longestPause, nodAmplitude, quantile, sustainedPeak, type Agg } from "./aggregate.ts";
import { DEFAULT_RULES, type AggDef, type Frame, type Rules } from "./defaults.ts";

const SNIPPETS: readonly string[] = ["prove_it", "test_first", "simplify", "diagnose_first", "careful"] satisfies SnippetId[];

export interface Trace {
  decision: ModeDecision;
  scores: Record<string, number>; // by ModeId: every enabled evidence mode, 0..1
  candidates: ModeId[];
  signals: Evidence[]; // every signal that had enough data, u at this sensitivity
}

function sanitize(tl: SignalTimeline, r: Rules): Frame[] {
  const live = tl?.camera === "live";
  const frames = Array.isArray(tl?.frames) ? tl.frames.slice(-r.maxFrames) : [];
  const out: Frame[] = [];
  let last = -Infinity;
  for (const f of frames) {
    if (!f || !Number.isFinite(f.t) || f.t <= last) continue;
    last = f.t;
    const cam = live && !f.warmup;
    const p = f.face?.headPose;
    const faceOk = cam && !!p && Math.abs(p.yaw) <= r.face.maxYaw && Math.abs(p.pitch) <= r.face.maxPitch
      && (f.face?.confidence ?? 1) >= r.face.minConfidence;
    out.push({
      t: f.t, speaking: f.speaking === true, loudnessZ: f.loudnessZ,
      face: faceOk ? f.face : null, gesture: cam ? f.gesture ?? null : null,
      handVel: cam ? f.handVel ?? null : null, motion: cam ? f.motion : null,
    });
  }
  // Roll is measured from this recording's resting roll: the median over its first second of face frames.
  // A camera mounted at an angle then reads as level; a tilt held later still counts (a whole-recording median would hide it).
  const faces = out.filter((f) => f.face);
  const rest = faces.filter((f) => f.t < faces[0]?.t + 1000).map((f) => f.face!.headPose.roll);
  const level = rest.length ? quantile(rest, 0.5) : 0;
  return level ? out.map((f) => (f.face ? { ...f, face: { ...f.face, headPose: { ...f.face.headPose, roll: f.face.headPose.roll - level } } } : f)) : out;
}

/** When a held span of `ok` frames (gaps up to bridgeMs bridged) first lasted minMs. */
function firstHeldAt(ts: number[], ok: boolean[], bridgeMs: number, minMs: number): number {
  let start = 0, last = -Infinity;
  for (let i = 0; i < ts.length; i++) {
    if (!ok[i]) continue;
    if (ts[i] - last > bridgeMs) start = ts[i];
    last = ts[i];
    if (last - start >= minMs) return last;
  }
  return Infinity;
}

function aggregate(a: AggDef, ts: number[], xs: number[]): Agg | null {
  if (a.kind === "quantile") return { raw: quantile(xs, a.p), tStart: ts[0], tEnd: ts[ts.length - 1] };
  if (a.kind === "sustainedPeak") return sustainedPeak(ts, xs, a.holdMs, a.q);
  if (a.kind === "nod") return nodAmplitude(ts, xs, a);
  return longestPause(ts, xs, a.bridgeMs);
}

export function explain(r: Rules, timeline: SignalTimeline, config: EngineConfig): Trace {
  const s = Number.isFinite(config?.sensitivity) ? Math.min(1, Math.max(0, config.sensitivity)) : r.defaultSensitivity;
  const k = 1.5 - s; // thresholds are stated at k = 1; k runs 1.5 (s = 0) to 0.5 (s = 1)
  const frames = sanitize(timeline, r);
  const disabled = new Set<string>(config?.disabled ?? []);
  const none: ModeDecision = { mode: "none", confidence: 0, evidence: [], sensitivity: s };

  // Stage 2: signals. Only the u() bounds see k, so every score is monotone in sensitivity.
  const signals: Evidence[] = [];
  const bySignal = new Map<string, Evidence>();
  for (const [id, def] of Object.entries(r.signals)) {
    const ts: number[] = [], xs: number[] = [];
    for (const f of frames) {
      let v = def.from(f);
      if (v === null || !Number.isFinite(v)) continue;
      if (def.speechDiscount !== undefined && f.speaking) v *= def.speechDiscount;
      ts.push(f.t);
      xs.push(v);
    }
    const a = ts.length >= def.minFrames ? aggregate(def.agg, ts, xs) : null;
    if (!a) continue;
    const lo = Math.max(def.lo * k, def.floor), hi = Math.max(def.hi * k, lo + 1e-6);
    const e = { signal: id, value: a.raw, u: Math.min(1, Math.max(0, (a.raw - lo) / (hi - lo))), tStart: a.tStart, tEnd: a.tEnd };
    signals.push(e);
    bySignal.set(id, e);
  }

  // Stage 3: per-mode score and candidates.
  const scores: Record<string, number> = {};
  const evidence: Record<string, Evidence[]> = {};
  const candidates: ModeId[] = [];
  for (const [mode, rule] of Object.entries(r.modes)) {
    if (mode === "none" || disabled.has(mode) || !rule.evidence.length) continue;
    let sum = 0, strong = false;
    const used: { e: Evidence; c: number }[] = [];
    for (const { signal, weight } of rule.evidence) {
      const e = bySignal.get(signal);
      if (!e || weight <= 0 || e.u <= 0) continue;
      sum += weight * e.u;
      strong ||= e.u >= r.strongAt;
      used.push({ e, c: weight * e.u });
    }
    scores[mode] = Math.min(1, sum);
    evidence[mode] = used.sort((a, b) => b.c - a.c || (a.e.signal < b.e.signal ? -1 : 1)).map((x) => x.e);
    if (config?.cues !== false && (scores[mode] >= r.fireAt * k || strong)) candidates.push(mode);
  }

  // Stage 1 (checked last, wins first): every mapped, enabled gesture held long enough, each target once,
  // in the order its hold was first reached. The first is the decision; the rest go in `also`.
  const map = config?.gestureMap ?? {};
  const minMs = Math.max(r.gesture.minHoldMs, r.gesture.holdMs * k);
  const ts = frames.map((f) => f.t);
  const held: (Agg & { id: string; target: string; at: number })[] = [];
  for (const id of new Set(frames.map((f) => f.gesture?.id))) {
    if (typeof id !== "string" || !Object.hasOwn(map, id)) continue;
    const target = map[id];
    if (typeof target !== "string" || target === "none" || disabled.has(target)) continue;
    const ok = frames.map((f) => f.gesture?.id === id && f.gesture.score >= r.gesture.minScore);
    const h = heldSpan(ts, ok, r.gesture.bridgeMs);
    if (!h || h.raw < minMs) continue;
    held.push({ ...h, id, target, at: firstHeldAt(ts, ok, r.gesture.bridgeMs, minMs) });
  }
  held.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const gs = held.filter((g, i) => held.findIndex((x) => x.target === g.target) === i);
  if (gs.length) {
    const evidence = gs.map((g): Evidence => ({ signal: `gesture:${g.id.replace(/^gesture:/, "")}`, value: g.raw, u: 1, tStart: g.tStart, tEnd: g.tEnd }));
    const first = gs[0].target;
    // A library snippet or the user's own skill is added text, not a mode.
    const decision: ModeDecision = SNIPPETS.includes(first) || first.startsWith("skill:")
      ? { mode: "none", confidence: 1, evidence, sensitivity: s, snippet: first as SnippetId | SkillId }
      : { mode: first, confidence: 1, evidence, sensitivity: s };
    if (gs.length > 1) decision.also = gs.slice(1).map((g) => g.target);
    return { decision, scores, candidates, signals };
  }

  if (!candidates.length) return { decision: none, scores, candidates, signals };
  const top = Math.max(...candidates.map((m) => scores[m]));
  const contenders = candidates.filter((m) => scores[m] >= top - r.margin);
  const order = [...(config?.priority ?? []), ...[...contenders].sort()];
  const mode = order.find((m) => contenders.includes(m))!;
  return { decision: { mode, confidence: scores[mode], evidence: evidence[mode], sensitivity: s }, scores, candidates, signals };
}

export const createDecide = (rules: Rules): DecideMode => (timeline, config) => {
  try {
    return explain(rules, timeline, config).decision;
  } catch {
    return { mode: "none", confidence: 0, evidence: [], sensitivity: rules.defaultSensitivity };
  }
};

export const decide: DecideMode = createDecide(DEFAULT_RULES);
