import type { FrameFeatures } from '../contracts.ts';
import type { SignalDef } from './defaults.ts';
import { quantileUnsorted, sustainedPeak, nodAmplitude, longestPause } from './aggregate.ts';

export interface SignalResult {
  raw: number;
  skipped?: string;
}

export function extractSignal(
  def: SignalDef,
  frames: FrameFeatures[],
): SignalResult {
  if (def.needs === 'face' && !hasFaceData(frames)) {
    return { raw: 0, skipped: 'no_face' };
  }
  if (def.needs === 'hand' && !hasHandData(frames)) {
    return { raw: 0, skipped: 'no_hand' };
  }
  if (def.needs === 'motion' && !hasCamera(frames)) {
    return { raw: 0, skipped: 'no_camera' };
  }

  switch (def.agg.kind) {
    case 'quantile':
      return extractQuantile(def as SignalDef & { agg: { kind: 'quantile'; p: number } }, frames);
    case 'sustainedPeak':
      return extractSustainedPeak(def as SignalDef & { agg: { kind: 'sustainedPeak'; holdMs: number; q: number } }, frames);
    case 'nod':
      return extractNod(frames);
    case 'pause':
      return extractPause(frames);
  }
}

function extractQuantile(def: SignalDef & { agg: { kind: 'quantile'; p: number } }, frames: FrameFeatures[]): SignalResult {
  const values = buildSeries(def, frames);
  if (values.length < minFrames(def)) return { raw: 0, skipped: 'insufficient_data' };
  const raw = quantileUnsorted(values, def.agg.p);
  return { raw: raw ?? 0 };
}

function extractSustainedPeak(
  def: SignalDef & { agg: { kind: 'sustainedPeak'; holdMs: number; q: number } },
  frames: FrameFeatures[],
): SignalResult {
  const { ts, values } = buildTimedSeries(def, frames);
  if (values.length < minFrames(def)) return { raw: 0, skipped: 'insufficient_data' };
  const result = sustainedPeak(ts, values, def.agg.holdMs, def.agg.q);
  return { raw: result.raw };
}

function extractNod(frames: FrameFeatures[]): SignalResult {
  const faceFrames = frames.filter((f) => isFaceValid(f));
  if (faceFrames.length < 8) return { raw: 0, skipped: 'insufficient_data' };
  const ts = faceFrames.map((f) => f.t);
  const pitch = faceFrames.map((f) => f.head.pitch);
  const result = nodAmplitude(ts, pitch);
  return { raw: result.amplitude };
}

function extractPause(frames: FrameFeatures[]): SignalResult {
  const speakingFrames = frames.filter((f) => f.pauseMs >= 0);
  if (speakingFrames.length < 6) return { raw: 0, skipped: 'insufficient_data' };
  const ts = speakingFrames.map((f) => f.t);
  const speaking = speakingFrames.map((f) => f.pauseMs === 0);
  const pauseMs = longestPause(ts, speaking);
  return { raw: pauseMs / 1000 };
}

function buildSeries(def: SignalDef, frames: FrameFeatures[]): number[] {
  const { values } = buildTimedSeries(def, frames);
  return values;
}

function buildTimedSeries(
  def: SignalDef,
  frames: FrameFeatures[],
): { ts: number[]; values: number[] } {
  const ts: number[] = [];
  const values: number[] = [];
  const speaking = isSpeakingSignal(def);
  const discount = def.speechDiscount;

  for (const f of frames) {
    const val = signalValue(def, f);
    if (val === null) continue;
    if (speaking && f.pauseMs === 0 && discount !== undefined) {
      ts.push(f.t);
      values.push(val * discount);
    } else {
      ts.push(f.t);
      values.push(val);
    }
  }
  return { ts, values };
}

function signalValue(def: SignalDef, f: FrameFeatures): number | null {
  switch (def.needs) {
    case 'audio':
      return audioValue(def, f);
    case 'face':
      if (!isFaceValid(f)) return null;
      return faceValue(def, f);
    case 'hand':
      if (!f.hand.detected) return null;
      return f.handMotion;
    case 'motion':
      return f.frameMotion;
  }
}

function audioValue(def: SignalDef, f: FrameFeatures): number | null {
  if (f.pauseMs > 0) return null;
  return f.loudnessRelative;
}

function faceValue(def: SignalDef, f: FrameFeatures): number | null {
  const bs = f.blendshapes;
  switch (true) {
    case def === undefined:
      return null;
    default:
      return faceSignalByName(def, bs, f);
  }
}

function faceSignalByName(
  def: SignalDef,
  bs: FrameFeatures['blendshapes'],
  f: FrameFeatures,
): number | null {
  if ('browDownLeft' in bs) {
    const signalId = getSignalId(def);
    switch (signalId) {
      case 'brow_down':
        return (bs.browDownLeft + bs.browDownRight) / 2;
      case 'brow_inner_up':
        return bs.browInnerUp;
      case 'brow_asym':
        return Math.abs(bs.browDownLeft - bs.browDownRight);
      case 'mouth_corner_up':
        return (bs.mouthSmileLeft + bs.mouthSmileRight) / 2;
      case 'head_roll':
        return Math.abs(f.head.roll);
    }
  }
  return null;
}

let signalIdMap: Map<SignalDef, string> | null = null;

export function buildSignalIdMap(signals: Record<string, SignalDef>): void {
  signalIdMap = new Map();
  for (const [id, def] of Object.entries(signals)) {
    signalIdMap.set(def, id);
  }
}

function getSignalId(def: SignalDef): string {
  return signalIdMap?.get(def) ?? '';
}

function isSpeakingSignal(def: SignalDef): boolean {
  const id = getSignalId(def);
  return id === 'mouth_corner_up';
}

function isFaceValid(f: FrameFeatures): boolean {
  if (Math.abs(f.head.yaw) > 35) return false;
  if (Math.abs(f.head.pitch) > 25) return false;
  return true;
}

function hasFaceData(frames: FrameFeatures[]): boolean {
  return frames.some((f) => isFaceValid(f));
}

function hasHandData(frames: FrameFeatures[]): boolean {
  return frames.some((f) => f.hand.detected);
}

function hasCamera(frames: FrameFeatures[]): boolean {
  return frames.some((f) => f.frameMotion > 0 || f.hand.detected || Object.keys(f.blendshapes).length > 0);
}

function minFrames(def: SignalDef): number {
  if (def.needs === 'audio') return 6;
  if (def.needs === 'face') return 8;
  return 4;
}
