const test = require("node:test");
const assert = require("node:assert/strict");
const { initial, reduce, createHoldDriver } = require("../../../src/promptengine/hotkeys/reducer");

// Feed events in order; return every effect emitted and the final state.
function run(events, state = initial()) {
  const effects = [];
  for (const event of events) {
    const [next, out] = reduce(state, event);
    state = next;
    effects.push(...out);
  }
  return { state, effects };
}

test("hold past 150 ms then release records and stops", () => {
  const { state, effects } = run([
    { type: "holdDown", key: "RightOption", t: 1000 },
    { type: "holdTimer", t: 1150 },
    { type: "holdUp", key: "RightOption", t: 3000 },
  ]);
  assert.deepEqual(effects, ["prepare", "start", "stop"]);
  assert.deepEqual(state, { phase: "idle", key: null, downAt: 0, stoppedAt: 3000 });
});

test("release before the 150 ms timer cancels the prepare", () => {
  const { effects } = run([
    { type: "holdDown", key: "RightOption", t: 1000 },
    { type: "holdUp", key: "RightOption", t: 1100 },
    { type: "holdTimer", t: 1150 },
  ]);
  assert.deepEqual(effects, ["prepare", "cancelPrepare"]);
});

test("a press within 300 ms of the last stop is ignored, and so is its release", () => {
  const { effects } = run([
    { type: "holdDown", key: "RightOption", t: 1000 },
    { type: "holdTimer", t: 1150 },
    { type: "holdUp", key: "RightOption", t: 2000 },
    { type: "holdDown", key: "RightOption", t: 2299 },
    { type: "holdUp", key: "RightOption", t: 2400 },
    { type: "holdDown", key: "RightOption", t: 2700 },
  ]);
  assert.deepEqual(effects, ["prepare", "start", "stop", "prepare"]);
});

test("a press while dictation is processing is ignored", () => {
  const { state, effects } = run([
    { type: "holdDown", key: "RightOption", t: 1000, processing: true },
    { type: "holdUp", key: "RightOption", t: 2000 },
  ]);
  assert.deepEqual(effects, []);
  assert.equal(state.phase, "idle");
});

test("a second hold key is ignored while one is held, and its release does not stop", () => {
  const { effects, state } = run([
    { type: "holdDown", key: "RightOption", t: 1000 },
    { type: "holdTimer", t: 1150 },
    { type: "holdDown", key: "RightCommand", t: 1200 },
    { type: "holdUp", key: "RightCommand", t: 1300 },
  ]);
  assert.deepEqual(effects, ["prepare", "start"]);
  assert.equal(state.phase, "recording");
});

test("toggle fires only when no hold is in progress", () => {
  assert.deepEqual(run([{ type: "toggle", t: 1 }]).effects, ["toggle"]);
  assert.deepEqual(run([{ type: "toggle", t: 1, busy: true }]).effects, []);
  assert.deepEqual(
    run([
      { type: "holdDown", key: "RightOption", t: 1000 },
      { type: "toggle", t: 1050 },
      { type: "holdTimer", t: 1150 },
      { type: "toggle", t: 1500 },
      { type: "holdUp", key: "RightOption", t: 2000 },
      { type: "toggle", t: 2100 },
    ]).effects,
    ["prepare", "start", "stop", "toggle"]
  );
});

test("another key before recording starts cancels; the key stays held, so toggle is still ignored", () => {
  const { state, effects } = run([
    { type: "holdDown", key: "RightOption", t: 1000 },
    { type: "holdInterrupt", t: 1050 },
    { type: "holdTimer", t: 1150 },
    { type: "toggle", t: 1200 },
    { type: "holdUp", key: "RightOption", t: 1400 },
  ]);
  assert.deepEqual(effects, ["prepare", "cancelPrepare"]);
  assert.deepEqual(state, { phase: "idle", key: null, downAt: 0, stoppedAt: 1400 });
});

test("another key after recording started does not cancel", () => {
  const { state, effects } = run([
    { type: "holdDown", key: "RightOption", t: 1000 },
    { type: "holdTimer", t: 1150 },
    { type: "holdInterrupt", t: 1300 },
  ]);
  assert.deepEqual(effects, ["prepare", "start"]);
  assert.equal(state.phase, "recording");
});

test("a forced stop reports the force before stopping or cancelling", () => {
  assert.deepEqual(
    run([
      { type: "holdDown", key: "RightOption", t: 1000 },
      { type: "holdTimer", t: 1150 },
      { type: "holdForce", reason: "timeout", t: 301000 },
    ]).effects,
    ["prepare", "start", "forced", "stop"]
  );
  assert.deepEqual(
    run([
      { type: "holdDown", key: "RightOption", t: 1000 },
      { type: "holdForce", reason: "reset", t: 1100 },
    ]).effects,
    ["prepare", "forced", "cancelPrepare"]
  );
  assert.deepEqual(run([{ type: "holdForce", reason: "reset", t: 1 }]).effects, []);
});

test("driver: a stuck key is force-stopped after 5 minutes", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const calls = [];
  const hold = createHoldDriver({ run: (effect, event) => calls.push([effect, event.reason]) });
  hold.down("RightOption");
  t.mock.timers.tick(149);
  assert.deepEqual(calls, [["prepare", undefined]]);
  t.mock.timers.tick(1);
  assert.deepEqual(calls.at(-1), ["start", undefined]);
  t.mock.timers.tick(299850);
  assert.deepEqual(calls, [
    ["prepare", undefined],
    ["start", undefined],
    ["forced", "timeout"],
    ["stop", "timeout"],
  ]);
  assert.equal(hold.phase, "idle");
  hold.up("RightOption");
  assert.equal(calls.length, 4, "the late release does nothing");
});

test("driver: a release before 150 ms clears both timers", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const calls = [];
  const hold = createHoldDriver({ run: (effect) => calls.push(effect) });
  hold.down("RightOption");
  t.mock.timers.tick(100);
  hold.up("RightOption");
  t.mock.timers.tick(400000);
  assert.deepEqual(calls, ["prepare", "cancelPrepare"]);
});

test("driver: processing and busy flags block hold and toggle", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const calls = [];
  let processing = true;
  const hold = createHoldDriver({
    run: (effect) => calls.push(effect),
    isProcessing: () => processing,
  });
  hold.down("RightOption");
  hold.toggle(false);
  processing = false;
  hold.toggle(true);
  hold.toggle(false);
  assert.deepEqual(calls, ["toggle"]);
});
