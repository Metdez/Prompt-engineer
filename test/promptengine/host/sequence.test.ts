// One recording, several hand signs, through the host: the pill lists each action as it is added, and the paste carries all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../../../src/promptengine/prompt/normalize.ts";
import { createHost, type LiveUpdate } from "../../../src/promptengine/host.ts";
import { decide } from "../../../src/promptengine/engine/index.ts";
import { promptLayer, SNIPPET_DEFAULTS } from "../../../src/promptengine/prompt/index.ts";
import type { LiveState, SignalTimeline } from "../../../src/promptengine/contracts.ts";
import { build } from "../engine/helpers.ts";

function run(timeline: SignalTimeline) {
  let live: (u: LiveUpdate) => void = () => {};
  const host = createHost({
    settings: () => ({ enabled: true }),
    capture: { start: (_s, cb) => void (live = cb), stop: () => timeline },
    decide,
    prompt: promptLayer,
  });
  const states: LiveState[] = [];
  host.subscribe((s) => states.push(s));
  host.begin({ source: "pushToTalk" });
  live({ camera: "live" });
  for (const frame of timeline.frames) live({ frame });
  const during = states.filter((s) => s.armed !== "none");
  host.end();
  return { host, during };
}

test("sequential signs: the pill adds each action and names the newest sign; the paste carries all, in order", async () => {
  const { host, during } = run(build({ ms: 5000, segs: [{ from: 500, to: 1500, gesture: "gesture:l" }, { from: 2500, to: 3500, gesture: "Open_Palm" }] }));
  assert.deepEqual(during.at(-1), { camera: "live", armed: "research_first", also: ["plan_first"], detected: "gesture:Open_Palm" });
  assert.ok(during.some((s) => s.armed === "research_first" && !s.also && s.detected === "gesture:l"), "the first sign shows alone first");
  const out = await host.finalize({ rawTranscript: "add a theme toggle", llmText: null });
  assert.equal(out.text, normalize(`add a theme toggle. ${SNIPPET_DEFAULTS.research_first.text} ${SNIPPET_DEFAULTS.plan_first.text}`));
  assert.deepEqual(out.decision.also, ["plan_first"]);
});

test("a held sign: one action, announced once, appended once", async () => {
  const { host, during } = run(build({ ms: 5000, segs: [{ from: 500, to: 4500, gesture: "gesture:l" }] }));
  assert.equal(new Set(during.map((s) => JSON.stringify(s))).size, 1);
  assert.equal(during[0].also, undefined);
  const out = await host.finalize({ rawTranscript: "add a theme toggle", llmText: null });
  assert.equal(out.text, normalize(`add a theme toggle. ${SNIPPET_DEFAULTS.research_first.text}`));
});

test("no sign: nothing armed, the transcript is pasted as is", async () => {
  const { host, during } = run(build({ ms: 3000 }));
  assert.equal(during.length, 0);
  const out = await host.finalize({ rawTranscript: "add a theme toggle", llmText: null });
  assert.equal(out.text, "add a theme toggle");
  assert.equal(out.via, "passthrough");
});
