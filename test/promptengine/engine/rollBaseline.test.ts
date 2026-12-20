// Head tilt is measured against the recording's own resting roll (median of its first second of face frames),
// so a camera mounted at an angle does not read as a tilt, while a tilt held later in the recording still does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { explain } from "../../../src/promptengine/engine/decide.ts";
import { DEFAULT_RULES } from "../../../src/promptengine/engine/defaults.ts";
import { build, cfg } from "./helpers.ts";

const roll = (segs: { from?: number; to?: number; roll: number }[]) => explain(DEFAULT_RULES, build({ ms: 4000, segs }), cfg());
const headRoll = (t: ReturnType<typeof roll>) => t.signals.find((s) => s.signal === "head_roll")?.value;

test("a camera mounted 24 degrees off level reads as no tilt and decides none", () => {
  const t = roll([{ roll: 24 }]);
  assert.equal(headRoll(t), 0);
  assert.equal(t.decision.mode, "none");
});

test("a tilt held for the last 2.5 s of a 4 s recording still counts (a whole-recording median would hide it)", () => {
  const t = roll([{ roll: 0 }, { from: 1500, roll: 24 }]);
  assert.equal(headRoll(t), 24);
  assert.equal(t.decision.mode, "research_first");
});

test("on an angled camera, a held tilt counts from the camera's angle, not from level", () => {
  const t = roll([{ roll: 15 }, { from: 1500, roll: 39 }]);
  assert.equal(headRoll(t), 24);
  assert.equal(t.decision.mode, "research_first");
});
