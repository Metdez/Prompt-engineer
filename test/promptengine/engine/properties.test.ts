import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { CameraState, SignalTimeline } from "../../../src/promptengine/contracts.ts";
import { DEFAULT_GESTURE_MAP, MODES } from "../../../src/promptengine/contracts.ts";
import { DEFAULT_RULES, createDecide, decide, explain } from "../../../src/promptengine/engine/index.ts";
import { SPECS, build, cfg, forAll, mulberry32, normal, talking } from "./helpers.ts";

const S = [0, 0.3, 0.6, 0.8, 1];
const GESTURE_ONLY = ["plan_first", "grill_me", "review_it"];

/** Any mix of loudness, brows, smile, tilt, nod, hand speed, motion and pauses. */
function anyTimeline(r: () => number, camera: CameraState = (["live", "off", "unavailable"] as const)[Math.floor(r() * 3)]): SignalTimeline {
  const L = r() * 5 - 1, bd = r() * 0.8, bi = r() * 0.8, sm = r() * 0.8, roll = r() * 30, hv = r() * 4, mo = 1 + r() * 6, nodA = r() * 8;
  const p = 1500 + r() * 1000, pl = r() * 3500;
  return build({ camera, ms: 7000, segs: [
    { loudnessZ: () => L + normal(r) * 0.5, speaking: (t) => !(t >= p && t < p + pl) },
    { from: 500, to: 2000, bs: { browDownLeft: bd, browDownRight: bd * r(), browInnerUp: bi, mouthSmileLeft: sm, mouthSmileRight: sm } },
    { from: 2000, to: 3500, roll, handVel: hv, motion: mo, pitch: (t) => nodA * Math.sin((2 * Math.PI * t) / 600) },
  ] });
}

test("P1 a held, mapped gesture always wins, at every sensitivity", () => {
  const ids = Object.keys(DEFAULT_GESTURE_MAP);
  forAll(200, 11, (r) => {
    const id = ids[Math.floor(r() * ids.length)];
    const tl = anyTimeline(r, "live");
    for (const f of tl.frames) if (f.t >= 4000 && f.t < 4600) f.gesture = { id, score: 0.9 };
    return { id, tl };
  }, ({ id, tl }) => {
    for (const s of S) assert.equal(decide(tl, cfg({ sensitivity: s })).mode, DEFAULT_GESTURE_MAP[id]);
  });
});

test("P2 camera off or unavailable is normal input: voice still decides, only swarm or research_first", () => {
  forAll(200, 22, (r) => anyTimeline(r, r() < 0.5 ? "off" : "unavailable"), (tl) => {
    for (const s of S) assert.ok(["swarm", "research_first", "none"].includes(decide(tl, cfg({ sensitivity: s })).mode));
  });
});

test("P2 malformed input never throws and decides none", () => {
  const bad: unknown[] = [
    null, {}, { camera: "live" }, { camera: "live", frames: null }, { camera: "live", frames: [null, 1, "x"] },
    { camera: "live", durationMs: 1, frames: [{ t: NaN }, { t: 5 }, { t: 3 }, { t: Infinity, speaking: true, loudnessZ: NaN }] },
    { camera: "live", frames: [{ t: 0, face: { blendshapes: null, headPose: null }, gesture: { id: "__proto__", score: 1 }, speaking: "yes" }] },
  ];
  for (const tl of bad) assert.equal(decide(tl as SignalTimeline, cfg()).mode, "none");
  assert.equal(decide(SPECS["swarm-loud-shout"]({}), null as never).mode, "swarm");
  assert.equal(decide(SPECS["research-L"]({}), cfg({ gestureMap: { "gesture:l": 7 as never } })).mode, "none");
});

test("P3 deterministic and pure: same input same output, frozen input accepted, JSON round-trip equal", () => {
  const freeze = <T>(o: T): T => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  forAll(100, 33, (r) => anyTimeline(r), (tl) => {
    const a = explain(DEFAULT_RULES, tl, cfg());
    assert.deepEqual(explain(DEFAULT_RULES, JSON.parse(JSON.stringify(tl)), cfg()), a);
    assert.deepEqual(explain(DEFAULT_RULES, freeze(tl), cfg()), a);
  });
});

test("P3 engine source uses no clock and no randomness", () => {
  const dir = join(process.cwd(), "src/promptengine/engine");
  for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /\bDate\b|Math\.random|performance\./, f);
});

test("P4 raising sensitivity never lowers a score, never drops a candidate, never turns a decision into none", () => {
  // The winner itself may change (a higher-priority mode can become eligible), so it is deliberately not compared.
  forAll(300, 44, (r) => anyTimeline(r), (tl) => {
    const tr = S.map((s) => explain(DEFAULT_RULES, tl, cfg({ sensitivity: s })));
    for (let i = 1; i < S.length; i++) {
      for (const m of Object.keys(tr[i - 1].scores)) assert.ok(tr[i].scores[m] >= tr[i - 1].scores[m], `${m} score fell`);
      for (const m of tr[i - 1].candidates) assert.ok(tr[i].candidates.includes(m), `${m} dropped`);
      if (tr[i - 1].decision.mode !== "none") assert.notEqual(tr[i].decision.mode, "none");
    }
  });
});

test("P5 exactly one known mode, confidence in 0..1, evidence present iff a mode fired", () => {
  const known = new Set(["none", ...MODES.map((m) => m.id)]);
  forAll(300, 55, (r) => anyTimeline(r), (tl) => {
    for (const s of S) {
      const d = decide(tl, cfg({ sensitivity: s }));
      assert.ok(known.has(d.mode), d.mode);
      assert.ok(d.confidence >= 0 && d.confidence <= 1);
      assert.equal(d.evidence.length > 0, d.mode !== "none");
      assert.equal(d.sensitivity, s);
    }
  });
});

test("P6 gesture-only modes have no evidence rule and never fire without their gesture", () => {
  assert.deepEqual(MODES.filter((m) => m.gestureOnly).map((m) => m.id), GESTURE_ONLY);
  for (const m of MODES) assert.equal(Object.hasOwn(DEFAULT_RULES.modes, m.id), !m.gestureOnly, m.id);
  forAll(300, 66, (r) => anyTimeline(r), (tl) => {
    for (const s of S) assert.ok(!GESTURE_ONLY.includes(decide(tl, cfg({ sensitivity: s })).mode));
  });
});

test("P7 ordinary talking rarely fires: 300 recordings, at most 5% at the default sensitivity, rate rising with sensitivity", () => {
  const corpus = Array.from({ length: 300 }, (_, i) => talking(mulberry32(1000 + i)));
  const rates = S.map((s) => corpus.filter((tl) => decide(tl, cfg({ sensitivity: s })).mode !== "none").length / 300);
  assert.ok(rates[2] <= 0.05, `rate at 0.6 = ${rates[2]}`);
  for (let i = 1; i < S.length; i++) assert.ok(rates[i] >= rates[i - 1], rates.join(","));
});

test("P8 a disabled mode never wins; its gesture falls through to evidence", () => {
  assert.equal(decide(SPECS["swarm-victory"]({}), cfg({ disabled: ["swarm"] })).mode, "none");
  assert.equal(decide(SPECS["gesture-beats-loud-frown"]({}), cfg({ disabled: ["review_it"] })).mode, "swarm");
  assert.equal(decide(SPECS["near-tie-swarm-research"]({}), cfg({ disabled: ["research_first"] })).mode, "swarm");
  forAll(200, 88, (r) => ({ tl: anyTimeline(r), off: MODES[Math.floor(r() * 3)].id }), ({ tl, off }) => {
    assert.notEqual(decide(tl, cfg({ disabled: [off] })).mode, off);
  });
});

test("P9 the same recording at 15 Hz with timestamp jitter decides the same as at 10 Hz", () => {
  const r = mulberry32(99);
  for (const [name, spec] of Object.entries(SPECS)) {
    const at15 = spec({ hz: 15, jitter: () => (r() - 0.5) * 20 });
    assert.equal(decide(at15, cfg()).mode, decide(spec({}), cfg()).mode, name);
  }
});

test("P10 every name in the engine's output is neutral", () => {
  const lexicon = /\b(angry|anger|annoy\w*|anxious|bored|calm|confus\w*|curious|emotion\w*|excit\w*|feeling\w*|frustrat\w*|happy|joy\w*|mood|nervous|pleased|puzzled|sad|stress\w*|upset)\b/i;
  const dir = join(process.cwd(), "test/promptengine/engine/fixtures");
  assert.doesNotMatch(readdirSync(dir).join(" "), lexicon);
  assert.doesNotMatch(Object.keys(DEFAULT_RULES.signals).join(" "), lexicon);
  for (const spec of Object.values(SPECS)) assert.doesNotMatch(JSON.stringify(explain(DEFAULT_RULES, spec({}), cfg())), lexicon);
});

test("a seventh gesture mode is data only: one gesture-map entry", () => {
  const tl = build({ ms: 3000, segs: [{ from: 1000, to: 2000, gesture: "gesture:fist_up" }] });
  assert.equal(decide(tl, cfg({ gestureMap: { ...DEFAULT_GESTURE_MAP, "gesture:fist_up": "ship_it" } })).mode, "ship_it");
});

test("a seventh evidence mode is data only: one rules entry over existing signals", () => {
  const withSeventh = createDecide({ ...DEFAULT_RULES, modes: { ...DEFAULT_RULES.modes, steady_tilt: { evidence: [{ signal: "head_roll", weight: 0.5 }] } } });
  const tl = SPECS["research-roll-tilt"]({});
  assert.equal(withSeventh(tl, cfg({ disabled: ["research_first"] })).mode, "steady_tilt");
  assert.equal(withSeventh(tl, cfg({ priority: ["steady_tilt", "research_first", "swarm", "keep_going"] })).mode, "steady_tilt");
  assert.equal(withSeventh(tl, cfg()).mode, "research_first");
});

test("cues off: voice, face and movement never pick a mode; a held hand sign still does", () => {
  const ids = Object.keys(DEFAULT_GESTURE_MAP);
  forAll(200, 77, (r) => {
    const id = ids[Math.floor(r() * ids.length)];
    const tl = anyTimeline(r, "live");
    const signed = structuredClone(tl);
    for (const f of signed.frames) if (f.t >= 4000 && f.t < 4600) f.gesture = { id, score: 0.9 };
    return { id, tl, signed };
  }, ({ id, tl, signed }) => {
    for (const s of S) {
      assert.equal(decide(tl, cfg({ sensitivity: s, cues: false })).mode, "none");
      assert.equal(decide(signed, cfg({ sensitivity: s, cues: false })).mode, DEFAULT_GESTURE_MAP[id]);
    }
  });
});
