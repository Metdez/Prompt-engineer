const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, text, click, setValue, buttonByText, flush } = require("./dom");
// Synthetic hand model from the gesture tests: landmark numbers only, never camera data.
const { makeHand, mulberry32, observe, POSES, OWNER } = require("../gestures/synth.ts");
const { createGestureRecognizer } = require("../../../src/promptengine/gestures/index.ts");

// A fake K6 GestureTeacher: records calls; each capture plays the next pose as landmark frames.
function fakeTeacher({
  camera = "live",
  poses = [POSES.fist, POSES.three],
  hands = [],
  emit = true,
} = {}) {
  const calls = [];
  let listener = null;
  let take = 0;
  return {
    calls,
    count: (name) => calls.filter((c) => c[0] === name).length,
    start: async (opts) => (calls.push(["start", opts]), { camera }),
    attachPreview: (el) => calls.push(["attachPreview", el.tagName]),
    onFrame: (cb) => {
      listener = cb;
      calls.push(["onFrame"]);
      return () => (listener = null);
    },
    captureSamples: async (n, onProgress) => {
      calls.push(["captureSamples", n]);
      const pose = poses[take++];
      const rnd = mulberry32(take);
      const got = [];
      for (let i = 0; i < n; i++) {
        const lm = makeHand(pose, { ...OWNER, roll: (i / n - 0.5) * 10 }, rnd, 0.004);
        const frame = {
          t: i * 66,
          face: null,
          gesture: null,
          handVel: null,
          motion: 1,
          loudnessZ: 0,
          speaking: false,
          landmarks: lm.flatMap((p) => [p.x, p.y]),
          recognized: null,
          ...(hands[i] ? { handedness: hands[i] } : {}),
        };
        if (emit) listener?.(frame);
        got.push(frame);
        onProgress?.(i + 1, n);
      }
      return got;
    },
    fromImage: async () => null,
    stop: () => calls.push(["stop"]),
  };
}

async function open(t, teacher, storage) {
  const env = await setup(
    t,
    "teach",
    ["/promptengine/ui/TeachGesture.tsx", "/promptengine/ui/useSettings.ts"],
    storage
  );
  let closed = 0;
  const view = await mount(
    env,
    React.createElement(env.TeachGestureDialog, { teacher, onClose: () => closed++ })
  );
  return { ...env, view, closed: () => closed };
}

test("the camera starts only from the explicit button and shows Camera on", async (t) => {
  const teacher = fakeTeacher();
  const d = await open(t, teacher);
  assert.equal(teacher.count("start"), 0, "opening the dialog does not start the camera");
  assert.match(text(d.win), /Step 1 of 3/);
  assert.doesNotMatch(text(d.win), /Camera on/);
  await click(d.win, "Start camera");
  assert.equal(teacher.count("start"), 1);
  assert.deepEqual(
    teacher.calls.find((c) => c[0] === "attachPreview"),
    ["attachPreview", "VIDEO"]
  );
  assert.match(text(d.win), /Camera on/);
  assert.match(text(d.win), /Rest your hand in view/);
  assert.match(d.win.document.querySelector('[role="dialog"] .-scale-x-100').innerHTML, /<video/);
});

test("stop() runs on cancel, on unmount and on page hide", async (t) => {
  const teacher = fakeTeacher();
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  d.win.dispatchEvent(new d.win.Event("pagehide"));
  assert.equal(teacher.count("stop"), 1, "page hide");
  await click(d.win, "Cancel");
  assert.equal(d.closed(), 1, "cancel asks the owner to close");
  await d.view.unmount();
  assert.equal(teacher.count("stop"), 2, "unmount (the dialog closing) stops the camera");
});

test("a camera that is unavailable is stopped and explained", async (t) => {
  const teacher = fakeTeacher({ camera: "unavailable" });
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  assert.equal(teacher.count("stop"), 1);
  assert.match(text(d.win), /The camera isn't available/);
  assert.doesNotMatch(text(d.win), /Camera on/);
});

test("resting hand, then the sign, then name and save: numbers only, mapped in settings", async (t) => {
  const teacher = fakeTeacher();
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  assert.match(text(d.win), /0 \/ 24/);
  await click(d.win, "Record");
  await flush();
  assert.match(text(d.win), /Make your hand sign/, "resting sample accepted");
  await click(d.win, "Record");
  await flush();
  assert.deepEqual(
    teacher.calls.filter((c) => c[0] === "captureSamples"),
    [
      ["captureSamples", 24],
      ["captureSamples", 24],
    ]
  );
  assert.match(text(d.win), /Step 3 of 3/);
  assert.ok(teacher.count("stop") >= 1, "the camera stops when capture is done");
  assert.doesNotMatch(text(d.win), /Camera on/);

  assert.equal(buttonByText(d.win, "Save").disabled, true, "a name is required");
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] input'), "Three fingers");
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] select'), "prove_it");
  await click(d.win, "Save");
  assert.equal(d.closed(), 1);

  const library = JSON.parse(d.win.localStorage.getItem("pe.gestures.v1"));
  assert.deepEqual(
    library.templates.map((g) => [g.id, g.target]),
    [
      ["gesture:_none", undefined],
      ["gesture:three_fingers", "prove_it"],
    ]
  );
  for (const g of library.templates) {
    assert.deepEqual(
      Object.keys(g).sort(),
      g.target ? ["id", "label", "target", "vectors"] : ["id", "label", "vectors"]
    );
    assert.ok(g.vectors.every((v) => v.length === 42 && v.every((x) => typeof x === "number")));
  }
  const settings = JSON.parse(d.win.localStorage.getItem("pe.settings.v1"));
  assert.equal(settings.gestureMap["gesture:three_fingers"], "prove_it");
  assert.equal(settings.gestureMap.Victory, "swarm", "defaults kept");
});

test("a capture with problems shows neutral hints and stays on the step", async (t) => {
  // The resting hand recorded as the sign is too close to the resting sample.
  const teacher = fakeTeacher({ poses: [POSES.fist, POSES.fist] });
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  assert.match(text(d.win), /Too close to .*Try a more distinct sign\./);
  assert.match(text(d.win), /Step 2 of 3/);
});

test("hintFor maps every captureTemplate reason to a hint key", async (t) => {
  const { hintFor, gestureId } = await setup(t, "teach-pure", [
    "/promptengine/ui/TeachGesture.tsx",
  ]);
  assert.deepEqual(hintFor("need at least 20 frames with a hand"), { key: "frames" });
  assert.deepEqual(hintFor("hold the hand still"), { key: "still" });
  assert.deepEqual(hintFor("use the same hand throughout"), { key: "sameHand" });
  assert.deepEqual(hintFor("keep all fingers inside the frame"), { key: "inFrame" });
  assert.deepEqual(hintFor("move the hand closer"), { key: "closer" });
  assert.deepEqual(hintFor("samples are identical; move the hand slightly"), { key: "identical" });
  assert.deepEqual(hintFor("samples vary too much; hold one pose"), { key: "vary" });
  assert.deepEqual(hintFor("looks like gesture:ok"), { key: "similar", name: "gesture:ok" });
  assert.deepEqual(hintFor("something new"), { key: "retry" });
  assert.equal(gestureId("  My Sign! "), "gesture:my_sign");
  assert.equal(gestureId("_hidden"), "gesture:hidden", "never a negative-class id");
  assert.equal(gestureId("手", 35), "gesture:gz");
});

async function teachThree(d) {
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] input'), "Three fingers");
  await click(d.win, "Save");
}

test("templates come from the frames captureSamples returns, not from the preview listener", async (t) => {
  const d = await open(t, fakeTeacher({ emit: false }));
  await teachThree(d);
  assert.equal(d.closed(), 1, "saved");
  const ids = JSON.parse(d.win.localStorage.getItem("pe.gestures.v1")).templates.map((g) => g.id);
  assert.deepEqual(ids, ["gesture:_none", "gesture:three_fingers"]);
});

test("handedness is carried through: a capture that switches hands is refused", async (t) => {
  const hands = Array.from({ length: 24 }, (_, i) => (i < 12 ? "Left" : "Right"));
  const d = await open(t, fakeTeacher({ hands }));
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  assert.match(text(d.win), /Use the same hand throughout\./);
  assert.match(text(d.win), /Rest your hand in view/, "stays on the resting step");
});

test("new resting samples merge into the saved ones instead of replacing them", async (t) => {
  const old = Array.from({ length: 42 }, (_, i) => (i % 2 ? -0.5 : 0.25));
  const seeded = { version: 1, templates: [{ id: "gesture:_none", label: "Resting hand", vectors: [old] }] };
  const d = await open(t, fakeTeacher(), { "pe.gestures.v1": JSON.stringify(seeded) });
  await teachThree(d);
  const none = JSON.parse(d.win.localStorage.getItem("pe.gestures.v1")).templates.find(
    (g) => g.id === "gesture:_none"
  );
  assert.equal(none.vectors.length, 25, "1 saved + 24 new");
  assert.deepEqual(none.vectors[0], old, "the saved sample is kept");
});

test("mergeRest keeps at most 200 resting samples, newest last", async (t) => {
  const { mergeRest, REST_CAP } = await setup(t, "teach-merge", ["/promptengine/ui/TeachGesture.tsx"]);
  assert.equal(REST_CAP, 200);
  const v = (n) => Array.from({ length: 42 }, () => n / 1000);
  const saved = { id: "gesture:_none", label: "Resting hand", vectors: Array.from({ length: 190 }, (_, i) => v(i)) };
  const fresh = { id: "gesture:_none", label: "Resting hand", vectors: Array.from({ length: 24 }, (_, i) => v(500 + i)) };
  const merged = mergeRest(saved, fresh);
  assert.equal(merged.vectors.length, 200);
  assert.deepEqual(merged.vectors[0], v(14), "the oldest 14 drop");
  assert.deepEqual(merged.vectors[199], v(523));
  assert.equal(mergeRest(undefined, fresh).vectors.length, 24);
});

test("a taught gesture round-trips storage to the recogniser and fires on a synthetic session", async (t) => {
  const d = await open(t, fakeTeacher());
  await teachThree(d);
  const library = d.loadTaughtGestures();
  assert.deepEqual(library.map((g) => g.id), ["gesture:_none", "gesture:three_fingers"]);
  const run = (pose) => {
    const step = createGestureRecognizer({ library });
    const ids = new Set();
    for (let ms = 0; ms <= 900; ms += 66) {
      const out = step(ms, [observe(makeHand(pose, OWNER))]);
      if (out) ids.add(out.id);
    }
    return [...ids];
  };
  assert.deepEqual(run(POSES.three), ["gesture:three_fingers"]);
  assert.deepEqual(run(POSES.fist), [], "the resting hand fires nothing");
});

test("loadTaughtGestures returns [] for missing or unreadable storage", async (t) => {
  const d = await open(t, fakeTeacher(), { "pe.gestures.v1": "{not json" });
  assert.deepEqual(d.loadTaughtGestures(), []);
  d.win.localStorage.removeItem("pe.gestures.v1");
  assert.deepEqual(d.loadTaughtGestures(), []);
});
