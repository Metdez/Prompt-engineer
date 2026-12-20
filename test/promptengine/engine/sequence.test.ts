// Several distinct hand signs in one recording: every one counts, once, in the order shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GESTURE_MAP } from "../../../src/promptengine/contracts.ts";
import { decide } from "../../../src/promptengine/engine/index.ts";
import { build, cfg } from "./helpers.ts";

const seq = (...signs: [string, number, number][]) =>
  build({ ms: 7000, segs: signs.map(([gesture, from, to]) => ({ gesture, from, to })) });

test("sequential signs: each adds its action, in the order shown", () => {
  const d = decide(seq(["gesture:l", 1000, 2000], ["Open_Palm", 2500, 3500], ["Thumb_Down", 4000, 5000]), cfg());
  assert.equal(d.mode, "research_first");
  assert.deepEqual(d.also, ["plan_first", "review_it"]);
  assert.deepEqual(d.evidence.map((e) => e.signal), ["gesture:l", "gesture:Open_Palm", "gesture:Thumb_Down"]);
  assert.equal(d.confidence, 1);
});

test("order follows when each sign was shown, not how long it was held", () => {
  const d = decide(seq(["Open_Palm", 500, 1200], ["gesture:l", 2000, 6000]), cfg());
  assert.equal(d.mode, "plan_first");
  assert.deepEqual(d.also, ["research_first"]);
});

test("a held sign adds its action once", () => {
  const d = decide(seq(["gesture:l", 500, 6500]), cfg());
  assert.equal(d.mode, "research_first");
  assert.equal(d.also, undefined);
});

test("a sign shown again, or two signs for the same action, add it once", () => {
  const again = decide(seq(["gesture:l", 500, 1500], ["Open_Palm", 2000, 3000], ["gesture:l", 3500, 4500]), cfg());
  assert.equal(again.mode, "research_first");
  assert.deepEqual(again.also, ["plan_first"]);
  const same = decide(seq(["Thumb_Up", 500, 1500], ["gesture:ok", 2000, 3000]), cfg());
  assert.equal(same.mode, "keep_going");
  assert.equal(same.also, undefined);
});

test("no sign: nothing is added", () => {
  const d = decide(build({ ms: 5000 }), cfg({ cues: false }));
  assert.equal(d.mode, "none");
  assert.equal(d.also, undefined);
  assert.equal(d.snippet, undefined);
});

test("a one-frame flicker of another sign is not added", () => {
  const d = decide(seq(["gesture:l", 500, 3000], ["Open_Palm", 3000, 3100], ["gesture:l", 3100, 5000]), cfg());
  assert.equal(d.also, undefined);
});

test("library snippets, own skills and disabled modes mix in the same list", () => {
  const map = { ...DEFAULT_GESTURE_MAP, Victory: "prove_it", "gesture:fist": "skill:ship" };
  const d = decide(
    seq(["Victory", 500, 1500], ["gesture:fist", 2000, 3000], ["Thumb_Down", 3500, 4500], ["Open_Palm", 5000, 6000]),
    cfg({ gestureMap: map, disabled: ["review_it"] }),
  );
  assert.equal(d.mode, "none");
  assert.equal(d.snippet, "prove_it");
  assert.deepEqual(d.also, ["skill:ship", "plan_first"]);
});

test("a sign still beats voice and face cues when several are shown", () => {
  const tl = seq(["gesture:l", 1000, 2000], ["Open_Palm", 3000, 4000]);
  for (const f of tl.frames) f.loudnessZ = 4;
  const d = decide(tl, cfg());
  assert.equal(d.mode, "research_first");
  assert.deepEqual(d.also, ["plan_first"]);
});
