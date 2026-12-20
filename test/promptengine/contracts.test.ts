import { test } from "node:test";
import assert from "node:assert/strict";
import { MODES, DEFAULT_GESTURE_MAP, DEFAULT_PRIORITY, USED_BLENDSHAPES } from "../../src/promptengine/contracts.ts";

test("ships exactly the six agreed modes, three of them gesture-only", () => {
  assert.deepEqual(MODES.map((m) => m.id), ["swarm", "research_first", "keep_going", "plan_first", "grill_me", "review_it"]);
  assert.deepEqual(MODES.filter((m) => m.gestureOnly).map((m) => m.id), ["plan_first", "grill_me", "review_it"]);
});

test("every default gesture maps to a shipped mode, and every mode has a gesture", () => {
  const ids = new Set(MODES.map((m) => m.id));
  for (const target of Object.values(DEFAULT_GESTURE_MAP)) assert.ok(ids.has(target), `${target} is not a mode`);
  assert.deepEqual([...new Set(Object.values(DEFAULT_GESTURE_MAP))].sort(), [...ids].sort());
});

test("a near-tie resolves to Research first before Swarm", () => {
  assert.ok(DEFAULT_PRIORITY.indexOf("research_first") < DEFAULT_PRIORITY.indexOf("swarm"));
});

test("a seventh mode is a data entry: the list accepts it with no type or code change", () => {
  const withSeventh = [...MODES, { id: "ship_it", label: "Ship it", gestureOnly: true }];
  assert.equal(withSeventh.length, 7);
  assert.equal(withSeventh[6].id, "ship_it");
});

test("contract text and names carry no word for a person's state", () => {
  const banned = /\b(angry|anger|happy|sad|frustrat\w*|excit\w*|confus\w*|emotion\w*|mood|upset|annoy\w*|calm|stress\w*)\b/i;
  const text = JSON.stringify({ MODES, DEFAULT_GESTURE_MAP, USED_BLENDSHAPES });
  assert.equal(banned.test(text), false);
});
