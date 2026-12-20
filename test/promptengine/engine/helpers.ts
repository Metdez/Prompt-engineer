// Synthetic timeline builder, seeded RNG and the fixture specs. Numbers only; no image data anywhere.
import type { CameraState, EngineConfig, FrameFeatures, SignalTimeline } from "../../../src/promptengine/contracts.ts";
import { DEFAULT_GESTURE_MAP, DEFAULT_PRIORITY } from "../../../src/promptengine/contracts.ts";

export const cfg = (over: Partial<EngineConfig> = {}): EngineConfig => ({
  sensitivity: 0.6, gestureMap: { ...DEFAULT_GESTURE_MAP }, disabled: [], priority: [...DEFAULT_PRIORITY], ...over,
});

export const mulberry32 = (a: number) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const normal = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export function forAll<T>(n: number, seed: number, gen: (r: () => number) => T, prop: (x: T) => void) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = gen(r);
    try { prop(x); } catch (e) { throw new Error(`seed=${seed} case=${i}: ${(e as Error).message}`); }
  }
}

type V<T> = T | ((t: number) => T);
const at = <T>(v: V<T>, t: number): T => (typeof v === "function" ? (v as (t: number) => T)(t) : v);
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** A stretch of the recording, [from, to) in ms. Later segments override earlier ones. */
export interface Seg {
  from?: number;
  to?: number;
  speaking?: V<boolean>;
  loudnessZ?: V<number>;
  handVel?: V<number | null>;
  motion?: V<number>;
  gesture?: string; // a held gesture id at score 0.9
  bs?: Record<string, V<number>>;
  yaw?: V<number>;
  pitch?: V<number>;
  roll?: V<number>;
  warmup?: boolean;
}

export interface BuildOpts { camera?: CameraState; hz?: number; jitter?: () => number }

export function build(o: BuildOpts & { ms: number; segs?: Seg[] }): SignalTimeline {
  const { camera = "live", hz = 10, ms, segs = [] } = o;
  const frames: FrameFeatures[] = [];
  for (let i = 0; (i * 1000) / hz < ms; i++) {
    const t = Math.round((i * 1000) / hz + (o.jitter ? o.jitter() : 0));
    const on = segs.filter((g) => t >= (g.from ?? 0) && t < (g.to ?? Infinity));
    const s: Seg = Object.assign({}, ...on);
    const live = camera === "live" && !s.warmup;
    const bs: Record<string, number> = { browDownLeft: 0.05, browDownRight: 0.05, browInnerUp: 0.05, mouthSmileLeft: 0.05, mouthSmileRight: 0.05 };
    for (const g of on) for (const [k, v] of Object.entries(g.bs ?? {})) bs[k] = r3(at(v, t));
    const hv = at(s.handVel ?? null, t);
    frames.push({
      t,
      ...(s.warmup ? { warmup: true } : {}),
      face: live ? { blendshapes: bs, headPose: { yaw: r3(at(s.yaw ?? 0, t)), pitch: r3(at(s.pitch ?? 0, t)), roll: r3(at(s.roll ?? 0, t)) } } : null,
      gesture: live && s.gesture ? { id: s.gesture, score: 0.9 } : null,
      handVel: live && hv !== null ? r3(hv) : null,
      motion: live ? r3(at(s.motion ?? 1, t)) : 0,
      loudnessZ: r3(at(s.loudnessZ ?? 0, t)),
      speaking: at(s.speaking ?? true, t),
    });
  }
  return { camera, durationMs: ms, frames };
}

/** Ordinary talking: loudness z ~ N(0,1), small brow and mouth movement, a pitch bob, two short pauses. */
export function talking(r: () => number, o: BuildOpts = {}, ms = 6000): SignalTimeline {
  const p1 = 1000 + r() * 1500, d1 = 300 + r() * 500, p2 = 3500 + r() * 1500, d2 = 300 + r() * 500, ph = r() * 6;
  return build({ ...o, ms, segs: [{
    speaking: (t) => !((t >= p1 && t < p1 + d1) || (t >= p2 && t < p2 + d2)),
    loudnessZ: () => normal(r),
    bs: {
      browDownLeft: () => 0.05 + 0.1 * r(), browDownRight: () => 0.05 + 0.1 * r(), browInnerUp: () => 0.05 + 0.15 * r(),
      mouthSmileLeft: () => 0.1 + 0.2 * r(), mouthSmileRight: () => 0.1 + 0.2 * r(),
    },
    pitch: (t) => 2 * Math.sin((t / 1000) * 2 * Math.PI * 3 + ph) + r() - 0.5,
    roll: () => (r() - 0.5) * 6,
    motion: () => 1 + r() * 0.5,
    handVel: () => (r() < 0.5 ? null : r() * 0.6),
  }] });
}

const LOUD = { from: 500, to: 2500, loudnessZ: 3.5 };
const BROW_DOWN = { from: 1000, to: 2500, bs: { browDownLeft: 0.6, browDownRight: 0.6 } };
const held = (gesture: string): Seg => ({ from: 1000, to: 2000, gesture });
const nod = (t: number) => 6 * Math.sin((2 * Math.PI * t) / 600);

/** name -> timeline at the given rate. gen-fixtures.ts writes these at 10 Hz into fixtures/. */
export const SPECS: Record<string, (o: BuildOpts) => SignalTimeline> = {
  "swarm-victory": (o) => build({ ...o, ms: 3000, segs: [held("Victory")] }),
  "swarm-loud-shout": (o) => build({ ...o, ms: 3000, segs: [LOUD] }),
  "swarm-hand-fast": (o) => build({ ...o, ms: 3000, segs: [{ from: 1000, to: 2000, handVel: 3 }] }),
  "swarm-frame-motion": (o) => build({ ...o, ms: 3000, segs: [{ from: 500, to: 2500, motion: 6 }] }),
  "swarm-brow-down": (o) => build({ ...o, ms: 3000, segs: [BROW_DOWN] }),
  "swarm-voice-only": (o) => build({ ...o, camera: "off", ms: 3000, segs: [LOUD] }),
  "research-L": (o) => build({ ...o, ms: 3000, segs: [held("gesture:l")] }),
  "research-brow-inner-up": (o) => build({ ...o, ms: 3000, segs: [{ from: 1000, to: 2500, bs: { browInnerUp: 0.6 } }] }),
  "research-roll-tilt": (o) => build({ ...o, ms: 3000, segs: [{ from: 1000, to: 2500, roll: 24 }] }),
  "research-long-pause": (o) => build({ ...o, ms: 5000, segs: [{ from: 1000, to: 4000, speaking: false }] }),
  "research-voice-only": (o) => build({ ...o, camera: "unavailable", ms: 5000, segs: [{ from: 1000, to: 4000, speaking: false }] }),
  "keep-thumb-up": (o) => build({ ...o, ms: 3000, segs: [held("Thumb_Up")] }),
  "keep-ok": (o) => build({ ...o, ms: 3000, segs: [held("gesture:ok")] }),
  "keep-smile-silent": (o) => build({ ...o, ms: 3000, segs: [{ speaking: false }, { from: 1000, to: 2500, bs: { mouthSmileLeft: 0.6, mouthSmileRight: 0.6 } }] }),
  "keep-nod": (o) => build({ ...o, ms: 3000, segs: [{ from: 1000, to: 2800, pitch: nod }] }),
  "plan-open-palm": (o) => build({ ...o, ms: 3000, segs: [held("Open_Palm")] }),
  "grill-call-me": (o) => build({ ...o, ms: 3000, segs: [held("gesture:call_me")] }),
  "review-thumb-down": (o) => build({ ...o, ms: 3000, segs: [held("Thumb_Down")] }),
  "gestureonly-loud-frown-no-gesture": (o) => build({ ...o, ms: 3000, segs: [LOUD, BROW_DOWN] }),
  "talking-neutral": (o) => talking(mulberry32(1), o),
  "talking-mouth-movement": (o) => build({ ...o, ms: 3000, segs: [{ bs: { mouthSmileLeft: 0.4, mouthSmileRight: 0.4 } }] }),
  "keyboard-hand-fist": (o) => build({ ...o, ms: 3000, segs: [{ gesture: "Closed_Fist" }] }),
  "palm-200ms": (o) => build({ ...o, ms: 3000, segs: [{ from: 1000, to: 1250, gesture: "Open_Palm" }] }),
  "flicker-around-threshold": (o) => build({ ...o, ms: 3000, segs: [{ bs: { browDownLeft: (t) => (Math.round(t / 100) % 2 ? 0.7 : 0.1), browDownRight: (t) => (Math.round(t / 100) % 2 ? 0.7 : 0.1) } }] }),
  "near-tie-swarm-research": (o) => build({ ...o, ms: 3000, segs: [{ from: 1000, to: 2500, bs: { browDownLeft: 0.6, browDownRight: 0.6, browInnerUp: 0.6 } }] }),
  "clear-swarm-over-research": (o) => build({ ...o, ms: 3000, segs: [LOUD, { from: 1000, to: 2000, handVel: 3 }, { from: 1000, to: 2500, bs: { browDownLeft: 0.6, browDownRight: 0.6, browInnerUp: 0.6 } }] }),
  "gesture-beats-loud-frown": (o) => build({ ...o, ms: 3000, segs: [LOUD, BROW_DOWN, held("Thumb_Down")] }),
  "warmup-only": (o) => build({ ...o, ms: 3000, segs: [{ warmup: true, speaking: false }] }),
  empty: (o) => build({ ...o, ms: 0 }),
  "single-frame": (o) => build({ ...o, ms: 100, segs: [LOUD] }),
};
