import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { SignalTimeline } from "../../../src/promptengine/contracts.ts";
import { decide } from "../../../src/promptengine/engine/index.ts";
import { SPECS, cfg } from "./helpers.ts";

const dir = join(process.cwd(), "test/promptengine/engine/fixtures");
const load = (name: string): SignalTimeline => JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8"));

// fixture -> expected mode at the default sensitivity (0.6)
const EXPECT: Record<string, string> = {
  "swarm-victory": "swarm",
  "swarm-loud-shout": "swarm",
  "swarm-hand-fast": "swarm",
  "swarm-frame-motion": "swarm",
  "swarm-brow-down": "swarm",
  "swarm-voice-only": "swarm",
  "research-L": "research_first",
  "research-brow-inner-up": "research_first",
  "research-roll-tilt": "research_first",
  "research-long-pause": "research_first",
  "research-voice-only": "research_first",
  "keep-thumb-up": "keep_going",
  "keep-ok": "keep_going",
  "keep-smile-silent": "keep_going",
  "keep-nod": "keep_going",
  "plan-open-palm": "plan_first",
  "grill-call-me": "grill_me",
  "review-thumb-down": "review_it",
  "gestureonly-loud-frown-no-gesture": "swarm",
  "talking-neutral": "none",
  "talking-mouth-movement": "none",
  "keyboard-hand-fist": "none",
  "palm-200ms": "none",
  "flicker-around-threshold": "none",
  "near-tie-swarm-research": "research_first",
  "clear-swarm-over-research": "swarm",
  "gesture-beats-loud-frown": "review_it",
  "warmup-only": "none",
  empty: "none",
  "single-frame": "none",
};

for (const [name, mode] of Object.entries(EXPECT)) {
  test(`${name} -> ${mode}`, () => {
    assert.equal(decide(load(name), cfg()).mode, mode);
  });
}

test("every fixture has an expectation, and the committed JSON matches the generator", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
  assert.deepEqual(files, Object.keys(EXPECT).sort());
  for (const name of files) assert.deepEqual(load(name), JSON.parse(JSON.stringify(SPECS[name]({}))), name);
});

test("fixtures hold K1 timelines of numbers only", () => {
  for (const name of Object.keys(EXPECT)) {
    const tl = load(name);
    assert.ok(["live", "off", "unavailable"].includes(tl.camera), name);
    assert.equal(typeof tl.durationMs, "number");
    for (const f of tl.frames) {
      assert.equal(typeof f.t, "number");
      assert.equal(typeof f.loudnessZ, "number");
      assert.equal(typeof f.speaking, "boolean");
      assert.equal(typeof f.motion, "number");
      if (f.face) for (const v of Object.values(f.face.blendshapes)) assert.ok(v >= 0 && v <= 1, name);
    }
  }
});

test("a gesture mapped to a library snippet carries the snippet and no mode", () => {
  const d = decide(load("swarm-victory"), cfg({ gestureMap: { Victory: "prove_it" } }));
  assert.equal(d.mode, "none");
  assert.equal(d.snippet, "prove_it");
  assert.equal(d.evidence[0].signal, "gesture:Victory");
});

test("a winning decision names its contributing signals with neutral names", () => {
  const d = decide(load("clear-swarm-over-research"), cfg());
  assert.deepEqual(d.evidence.map((e) => e.signal), ["loudness_p90", "brow_down", "hand_speed", "loudness_burst"]);
  assert.equal(d.confidence, 1);
});

test("a gesture mapped to a custom skill carries the skill as the snippet and no mode", () => {
  const d = decide(load("swarm-victory"), cfg({ gestureMap: { Victory: "skill:ship_it" } }));
  assert.equal(d.mode, "none");
  assert.equal(d.snippet, "skill:ship_it");
});

test("a gesture mapped to a user-created mode picks that mode; disabling it turns it off", () => {
  const d = decide(load("swarm-victory"), cfg({ gestureMap: { Victory: "mode:deep_dive" } }));
  assert.equal(d.mode, "mode:deep_dive");
  assert.equal(d.snippet, undefined);
  const off = decide(load("swarm-victory"), cfg({ gestureMap: { Victory: "mode:deep_dive" }, disabled: ["mode:deep_dive"] }));
  assert.notEqual(off.mode, "mode:deep_dive");
});
