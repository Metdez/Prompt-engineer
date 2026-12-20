const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, text, click, setValue, buttonByText, flush } = require("./dom");
// Synthetic hand model from the gesture tests: landmark numbers only, never camera data.
const { makeHand, mulberry32, observe, POSES, OWNER } = require("../gestures/synth.ts");
const { composeParts } = require("../../../src/promptengine/compose.ts");
const { createHost } = require("../../../src/promptengine/host.ts");
const { fakeWorld } = require("../signals/helpers/fakeMedia.ts");

const ASKED = { version: 1, enabled: true, cameraEnabled: true, cameraAsked: true };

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
    React.createElement(env.TeachGestureDialog, { teacher, onClose: () => closed++, noHandMs: 20 })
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

test("a recording in progress blocks the camera with a short message", async (t) => {
  const teacher = fakeTeacher({ camera: "off" }); // the teacher answers off when a recording holds it
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  assert.match(text(d.win), /A recording is in progress/);
  assert.doesNotMatch(text(d.win), /Camera on|isn't available/);
  assert.match(text(d.win), /Step 1 of 3/);
});

test("a recording that takes the camera from an idle dialog clears Camera on", async (t) => {
  const teacher = fakeTeacher();
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  assert.match(text(d.win), /Camera on/);
  const recording = new BroadcastChannel("pe.camera");
  recording.postMessage("recording");
  recording.close();
  await new Promise((r) => setTimeout(r, 20));
  await flush();
  assert.doesNotMatch(text(d.win), /Camera on/);
  assert.match(text(d.win), /A recording is in progress/);
  assert.match(text(d.win), /Step 1 of 3/);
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
  const seeded = {
    version: 1,
    templates: [{ id: "gesture:_none", label: "Resting hand", vectors: [old] }],
  };
  const d = await open(t, fakeTeacher(), { "pe.gestures.v1": JSON.stringify(seeded) });
  await teachThree(d);
  const none = JSON.parse(d.win.localStorage.getItem("pe.gestures.v1")).templates.find(
    (g) => g.id === "gesture:_none"
  );
  assert.equal(none.vectors.length, 25, "1 saved + 24 new");
  assert.deepEqual(none.vectors[0], old, "the saved sample is kept");
});

test("mergeRest keeps at most 200 resting samples, newest last", async (t) => {
  const { mergeRest, REST_CAP } = await setup(t, "teach-merge", [
    "/promptengine/ui/TeachGesture.tsx",
  ]);
  assert.equal(REST_CAP, 200);
  const v = (n) => Array.from({ length: 42 }, () => n / 1000);
  const saved = {
    id: "gesture:_none",
    label: "Resting hand",
    vectors: Array.from({ length: 190 }, (_, i) => v(i)),
  };
  const fresh = {
    id: "gesture:_none",
    label: "Resting hand",
    vectors: Array.from({ length: 24 }, (_, i) => v(500 + i)),
  };
  const merged = mergeRest(saved, fresh);
  assert.equal(merged.vectors.length, 200);
  assert.deepEqual(merged.vectors[0], v(14), "the oldest 14 drop");
  assert.deepEqual(merged.vectors[199], v(523));
  assert.equal(mergeRest(undefined, fresh).vectors.length, 24);
});

test("a taught gesture round-trips storage to the recording's recogniser and fires on a synthetic session", async (t) => {
  const d = await open(t, fakeTeacher(), { "pe.settings.v1": JSON.stringify(ASKED) });
  await teachThree(d);
  // A recording through the composed host, reading the same storage the Teach flow wrote.
  const session = async (pose) => {
    const w = fakeWorld();
    const vision = await w.deps.loadVision();
    const hand = () => ({
      landmarks: [makeHand(pose, OWNER)],
      gestures: [[{ categoryName: "None", score: 0.9 }]],
      handedness: [[{ categoryName: "Right" }]],
    });
    const parts = composeParts({
      ...w.deps,
      loadVision: async () => ({ ...vision, hand }),
      storage: d.win.localStorage,
    });
    let timeline = null;
    const stop = parts.capture.stop;
    parts.capture.stop = () => (timeline = stop());
    const host = createHost(parts);
    host.begin({ source: "pushToTalk" });
    await flush();
    w.tick(60);
    host.end();
    const out = await host.finalize({ rawTranscript: "ship it", llmText: null });
    return {
      ids: [...new Set(timeline.frames.map((f) => f.gesture?.id).filter(Boolean))],
      mode: out.decision.mode,
    };
  };
  assert.deepEqual(await session(POSES.three), { ids: ["gesture:three_fingers"], mode: "swarm" });
  assert.deepEqual((await session(POSES.fist)).ids, [], "the resting hand fires nothing");
});

test("recording with no hand in view says so instead of sitting at 0, and clears once a hand arrives", async (t) => {
  const teacher = fakeTeacher();
  let progress;
  let finish;
  teacher.captureSamples = (n, onProgress) => {
    progress = onProgress;
    return new Promise((resolve) => (finish = resolve));
  };
  const d = await open(t, teacher);
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  assert.doesNotMatch(text(d.win), /Keep your whole hand in view/);
  await new Promise((r) => setTimeout(r, 60));
  await flush();
  assert.match(text(d.win), /Keep your whole hand in view/);
  progress(1, 24);
  await flush();
  assert.doesNotMatch(text(d.win), /Keep your whole hand in view/);
  finish([]);
  await flush();
});

// Records rest + sign, names the gesture, then creates a new skill from "What it does".
async function teachWithNewSkill(d, skillName = "Ship it", skillText = "Run the release checklist.") {
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  const q = (s) => d.win.document.querySelectorAll(`[role="dialog"] ${s}`);
  await setValue(d.win, q("input")[0], "Three fingers");
  assert.equal(q("textarea").length, 0, "no skill fields until New skill is chosen");
  await setValue(d.win, q("select")[0], "__new_skill");
  assert.equal(buttonByText(d.win, "Save").disabled, true, "a new skill needs a name and text");
  await setValue(d.win, q("input")[1], skillName);
  assert.equal(buttonByText(d.win, "Save").disabled, true, "and text");
  await setValue(d.win, q("textarea")[0], skillText);
  await click(d.win, "Save");
}

test("What it does: create a new skill, saved with its text and mapped to the gesture", async (t) => {
  const d = await open(t, fakeTeacher());
  await teachWithNewSkill(d);
  assert.equal(d.closed(), 1);
  const settings = JSON.parse(d.win.localStorage.getItem("pe.settings.v1"));
  assert.deepEqual(settings.skills, { "skill:ship_it": "Ship it" });
  assert.equal(settings.snippets["skill:ship_it"], "Run the release checklist.");
  assert.equal(settings.gestureMap["gesture:three_fingers"], "skill:ship_it");
  assert.equal(settings.gestureMap.Victory, "swarm", "defaults kept");
  const g = JSON.parse(d.win.localStorage.getItem("pe.gestures.v1")).templates.at(-1);
  assert.equal(g.target, "skill:ship_it");
});

test("a saved skill is offered under Your skills by name the next time", async (t) => {
  const stored = {
    "pe.settings.v1": JSON.stringify({
      ...ASKED,
      skills: { "skill:ship_it": "Ship it" },
      snippets: { "skill:ship_it": "Run the release checklist." },
    }),
  };
  const d = await open(t, fakeTeacher(), stored);
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  const select = d.win.document.querySelector('[role="dialog"] select');
  const group = [...select.querySelectorAll("optgroup")].find((g) => g.label === "Your skills");
  assert.ok(group, "Your skills group");
  assert.deepEqual(
    [...group.querySelectorAll("option")].map((o) => [o.value, o.textContent]),
    [
      ["skill:ship_it", "Ship it"],
      ["__new_skill", "New skill…"],
    ]
  );
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] input'), "Three fingers");
  await setValue(d.win, select, "skill:ship_it");
  await click(d.win, "Save");
  const settings = JSON.parse(d.win.localStorage.getItem("pe.settings.v1"));
  assert.equal(settings.gestureMap["gesture:three_fingers"], "skill:ship_it");
  assert.deepEqual(settings.skills, { "skill:ship_it": "Ship it" }, "no duplicate skill");
});

test("a gesture taught with a new skill pastes that skill's text after a synthetic recording", async (t) => {
  const d = await open(t, fakeTeacher(), { "pe.settings.v1": JSON.stringify(ASKED) });
  await teachWithNewSkill(d);
  const w = fakeWorld();
  const vision = await w.deps.loadVision();
  const parts = composeParts({
    ...w.deps,
    loadVision: async () => ({
      ...vision,
      hand: () => ({
        landmarks: [makeHand(POSES.three, OWNER)],
        gestures: [[{ categoryName: "None", score: 0.9 }]],
        handedness: [[{ categoryName: "Right" }]],
      }),
    }),
    storage: d.win.localStorage,
  });
  const host = createHost(parts);
  host.begin({ source: "pushToTalk" });
  await flush();
  w.tick(60);
  host.end();
  const out = await host.finalize({ rawTranscript: "ship the build", llmText: null });
  assert.equal(out.decision.snippet, "skill:ship_it");
  assert.equal(out.text, "ship the build. Run the release checklist.");
});

test("a skill saved in another window shows up here by name without a restart", async (t) => {
  const d = await open(t, fakeTeacher(), { "pe.settings.v1": JSON.stringify(ASKED) });
  const next = JSON.stringify({ ...ASKED, skills: { "skill:ship_it": "Ship it" } });
  d.win.localStorage.setItem("pe.settings.v1", next);
  await React.act(async () => {
    d.win.dispatchEvent(new d.win.StorageEvent("storage", { key: "pe.settings.v1", newValue: next }));
  });
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  const values = [...d.win.document.querySelectorAll('[role="dialog"] option')].map((o) => o.textContent);
  assert.ok(values.includes("Ship it"));
});

test("skill text has no length cap and keeps its lines; modes added in Settings are offered under Modes", async (t) => {
  const stored = { "pe.settings.v1": JSON.stringify({ ...ASKED, modes: { "mode:deep_dive": "Deep dive" }, snippets: { "mode:deep_dive": "Go deep." } }) };
  const d = await open(t, fakeTeacher(), stored);
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  const select = d.win.document.querySelector('[role="dialog"] select');
  const modes = [...select.querySelectorAll("optgroup")].find((g) => g.label === "Modes");
  assert.ok([...modes.querySelectorAll("option")].some((o) => o.value === "mode:deep_dive" && o.textContent === "Deep dive"));
  const long = "Step one.\nStep two.\n\n" + "y".repeat(3000);
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] input'), "Three fingers");
  await setValue(d.win, select, "__new_skill");
  const area = d.win.document.querySelector('[role="dialog"] textarea');
  assert.equal(area.hasAttribute("maxlength"), false, "no maxlength on the skill text");
  await setValue(d.win, d.win.document.querySelectorAll('[role="dialog"] input')[1], "Long one");
  await setValue(d.win, area, long);
  await click(d.win, "Save");
  const settings = JSON.parse(d.win.localStorage.getItem("pe.settings.v1"));
  assert.equal(settings.snippets["skill:long_one"], long.trim(), "stored whole, lines kept");
  assert.equal(settings.modes["mode:deep_dive"], "Deep dive", "existing mode kept");
  assert.equal(settings.snippets["mode:deep_dive"], "Go deep.", "existing text kept");
});

test("a gesture mapped to a mode added in Settings picks it and pastes its multiline text whole", async (t) => {
  const text = "Go deep.\n1. Cite sources.\n2. Compare options.";
  const stored = { "pe.settings.v1": JSON.stringify({ ...ASKED, modes: { "mode:deep_dive": "Deep dive" }, snippets: { "mode:deep_dive": text } }) };
  const d = await open(t, fakeTeacher(), stored);
  await click(d.win, "Start camera");
  await click(d.win, "Record");
  await flush();
  await click(d.win, "Record");
  await flush();
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] input'), "Three fingers");
  await setValue(d.win, d.win.document.querySelector('[role="dialog"] select'), "mode:deep_dive");
  await click(d.win, "Save");
  const w = fakeWorld();
  const vision = await w.deps.loadVision();
  const parts = composeParts({
    ...w.deps,
    loadVision: async () => ({
      ...vision,
      hand: () => ({
        landmarks: [makeHand(POSES.three, OWNER)],
        gestures: [[{ categoryName: "None", score: 0.9 }]],
        handedness: [[{ categoryName: "Right" }]],
      }),
    }),
    storage: d.win.localStorage,
  });
  const host = createHost(parts);
  host.begin({ source: "pushToTalk" });
  await flush();
  w.tick(60);
  host.end();
  const out = await host.finalize({ rawTranscript: "look into the outage", llmText: null });
  assert.equal(out.decision.mode, "mode:deep_dive");
  assert.equal(out.text, `look into the outage.\n\n<skill name="deep_dive" source="own">\n${text}\n</skill>`);
});

test("teaching a name whose id belongs to a renamed gesture saves a new gesture instead of replacing it", async (t) => {
  const renamed = { id: "gesture:three_fingers", label: "Dig in", vectors: [Array(42).fill(0.1)], target: "research_first" };
  const d = await open(t, fakeTeacher(), {
    "pe.settings.v1": JSON.stringify({ ...ASKED, gestureMap: { "gesture:three_fingers": "research_first" } }),
    "pe.gestures.v1": JSON.stringify({ version: 1, templates: [renamed] }),
  });
  await teachThree(d);
  const lib = JSON.parse(d.win.localStorage.getItem("pe.gestures.v1")).templates;
  assert.deepEqual(lib.find((g) => g.id === renamed.id), renamed, "the renamed gesture is kept whole");
  const fresh = lib.find((g) => g.label === "Three fingers");
  assert.ok(fresh && fresh.id !== renamed.id, "the new one gets its own id");
  const map = JSON.parse(d.win.localStorage.getItem("pe.settings.v1")).gestureMap;
  assert.equal(map[renamed.id], "research_first");
  assert.equal(map[fresh.id], "swarm");
});
