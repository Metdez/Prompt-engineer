const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, text, click, setValue, buttonByText, flush } = require("./dom");

async function page(t, storage, props = {}) {
  const env = await setup(t, "settings", ["/promptengine/ui/PromptEngineSettings.tsx"], storage);
  await mount(env, React.createElement(env.PromptEngineSettings, props));
  const stored = () => JSON.parse(env.win.localStorage.getItem("pe.settings.v1"));
  return { ...env, stored };
}

test("lists the six modes in order, each with icon, colour chip, name and description", async (t) => {
  const p = await page(t);
  const rows = [...p.win.document.querySelectorAll("[data-mode]")];
  assert.deepEqual(
    rows.map((r) => r.getAttribute("data-mode")),
    ["swarm", "research_first", "keep_going", "plan_first", "grill_me", "review_it"]
  );
  assert.equal(rows[0].querySelector("svg").getAttribute("data-icon"), "zap");
  assert.match(rows[0].querySelector("span").className, /text-mode-swarm bg-mode-swarm-surface/);
  assert.match(rows[3].textContent, /Plan first/);
  assert.match(rows[3].textContent, /Write a plan and wait for a go-ahead/);
  assert.match(text(p.win), /Camera is on only while you record\. Nothing visual is saved\./);
});

test("switches and the mode toggles are stored in pe.settings.v1", async (t) => {
  const p = await page(t);
  await click(p.win, "Prompt Engine on");
  assert.equal(p.stored().enabled, false);
  await click(p.win, "Prompt Engine on");
  await click(p.win, "Rewrite with local model");
  assert.equal(p.stored().llmRewrite, false);
  assert.equal(p.stored().cues, undefined); // off by default: only a hand sign adds to the prompt
  await click(p.win, "Modes from voice and movement");
  assert.equal(p.stored().cues, true);
  await click(p.win, "Grill me on or off");
  assert.deepEqual(p.stored().disabled, ["grill_me"]);
  await click(p.win, "Grill me on or off");
  assert.deepEqual(p.stored().disabled, []);
});

test("the camera switch reads off until the OS permission was asked; turning it on asks first", async (t) => {
  const p = await page(t);
  const asked = [];
  p.win.electronAPI = { peRequestCameraAccess: async () => (asked.push(1), true) };
  const sw = () => buttonByText(p.win, "Use camera");
  assert.equal(sw().getAttribute("aria-checked"), "false", "on by default, but never asked");
  assert.equal(buttonByText(p.win, "Teach a gesture").disabled, true);
  await click(p.win, "Use camera");
  await flush();
  assert.equal(asked.length, 1, "the OS was asked");
  assert.equal(p.stored().cameraEnabled, true);
  assert.equal(p.stored().cameraAsked, true);
  assert.equal(sw().getAttribute("aria-checked"), "true");
  assert.equal(buttonByText(p.win, "Teach a gesture").disabled, false, "real teacher, camera on");
  await click(p.win, "Use camera");
  await flush();
  assert.equal(p.stored().cameraEnabled, false);
  assert.equal(asked.length, 1, "turning off asks nothing");
  assert.equal(buttonByText(p.win, "Teach a gesture").disabled, true);
});

test("one native slider: plain-language value and a hint that changes with it", async (t) => {
  const p = await page(t);
  const range = p.win.document.querySelector('input[type="range"]');
  assert.equal(range.getAttribute("aria-valuetext"), "Balanced");
  assert.match(text(p.win), /Modes fire on most clear cues\./);
  await setValue(p.win, range, 0.9);
  assert.equal(p.stored().sensitivity, 0.9);
  assert.equal(range.getAttribute("aria-valuetext"), "More often");
  assert.match(text(p.win), /Modes fire often; small cues count\./);
  await setValue(p.win, range, 0.1);
  assert.equal(range.getAttribute("aria-valuetext"), "Fewer");
  assert.match(text(p.win), /Fewer modes.*More modes/);
});

test("edit a snippet, see it marked Edited, then reset it to the default", async (t) => {
  const p = await page(t);
  await click(p.win, "Edit Swarm");
  const area = () => p.win.document.querySelector('[role="dialog"] textarea');
  assert.match(area().value, /^<skill name="dispatching-parallel-agents" source="https:\/\/github\.com\/obra\/superpowers\//);
  await setValue(p.win, area(), "Go wide and fast.");
  assert.match(text(p.win), /17 characters/);
  await click(p.win, "Save");
  assert.deepEqual(p.stored().snippets, { swarm: "Go wide and fast." });
  const swarmRow = p.win.document.querySelector('[data-mode="swarm"]');
  assert.match(swarmRow.textContent, /Edited/);

  await click(p.win, "Edit Swarm");
  assert.equal(area().value, "Go wide and fast.");
  await click(p.win, "Reset to default");
  assert.match(area().value, /^<skill name="dispatching-parallel-agents" source="https:\/\/github\.com\/obra\/superpowers\//);
  assert.equal(buttonByText(p.win, "Reset to default").disabled, true);
  await click(p.win, "Save");
  assert.deepEqual(p.stored().snippets, {});
});

test("no character limit: a long multiline text is counted, never capped or flagged, and saved whole", async (t) => {
  const p = await page(t);
  await click(p.win, "Edit Grill me");
  const area = p.win.document.querySelector('[role="dialog"] textarea');
  assert.equal(area.hasAttribute("maxlength"), false);
  assert.doesNotMatch(text(p.win), /\/ 700/, "the preset is not measured against 700");
  const long = "Ask me first.\n\n1. Scope?\n2. Risks?\n" + "z".repeat(2500);
  await setValue(p.win, area, long);
  const count = [...p.win.document.querySelectorAll('[role="dialog"] span')].find((s) =>
    new RegExp(`^${long.length} characters$`).test(s.textContent)
  );
  assert.ok(count, "plain count, no maximum");
  assert.doesNotMatch(count.className, /text-amber/);
  await click(p.win, "Save");
  assert.equal(p.stored().snippets.grill_me, long, "stored whole, lines kept");
});

test("stored settings from another version fall back to defaults", async (t) => {
  const p = await page(t, { "pe.settings.v1": JSON.stringify({ version: 2, enabled: false }) });
  assert.equal(p.win.document.querySelector('input[type="range"]').value, "0.6");
  assert.equal(buttonByText(p.win, "Prompt Engine on").getAttribute("aria-checked"), "true");
});

test("Teach a gesture needs a teacher; without one the button is disabled", async (t) => {
  const asked = JSON.stringify({ version: 1, cameraEnabled: true, cameraAsked: true });
  const p = await page(t, { "pe.settings.v1": asked }, { teacher: null });
  assert.equal(buttonByText(p.win, "Teach a gesture").disabled, true);
});

test("Add a mode: name and text become a new mode row that can be edited and switched off", async (t) => {
  const stored = { "pe.settings.v1": JSON.stringify({ version: 1, enabled: true, snippets: { swarm: "Mine." } }) };
  const p = await page(t, stored);
  await click(p.win, "Add a mode");
  assert.match(text(p.win), /New mode/);
  assert.equal(buttonByText(p.win, "Save").disabled, true, "needs a name and text");
  await setValue(p.win, p.win.document.querySelector('[role="dialog"] input'), "Deep dive");
  assert.equal(buttonByText(p.win, "Save").disabled, true, "and text");
  await setValue(p.win, p.win.document.querySelector('[role="dialog"] textarea'), "Go deep.\nCite sources.");
  assert.equal(buttonByText(p.win, "Reset to default"), undefined, "an own mode has no default");
  await click(p.win, "Save");
  const s = p.stored();
  assert.deepEqual(s.modes, { "mode:deep_dive": "Deep dive" });
  assert.equal(s.snippets["mode:deep_dive"], "Go deep.\nCite sources.");
  assert.equal(s.snippets.swarm, "Mine.", "existing edits kept");
  const row = p.win.document.querySelector('[data-mode="mode:deep_dive"]');
  assert.match(row.textContent, /Deep dive/);
  assert.doesNotMatch(row.textContent, /Edited/);

  await click(p.win, "Edit Deep dive");
  const area = p.win.document.querySelector('[role="dialog"] textarea');
  assert.equal(area.value, "Go deep.\nCite sources.");
  await setValue(p.win, area, " ");
  assert.equal(buttonByText(p.win, "Save").disabled, true, "an own mode can't be saved blank");
  await setValue(p.win, area, "Go deeper.");
  await click(p.win, "Save");
  assert.equal(p.stored().snippets["mode:deep_dive"], "Go deeper.");

  await click(p.win, "Deep dive on or off");
  assert.deepEqual(p.stored().disabled, ["mode:deep_dive"]);
});

// ── Editing a taught gesture: name and action change; the recorded template never does. ──
// Synthetic hand model (landmark numbers only, never camera data), as in the Teach tests.
const { makeHand, mulberry32, POSES, OWNER } = require("../gestures/synth.ts");
const { toVector } = require("../../../src/promptengine/gestures/geometry.ts");
const { composeParts } = require("../../../src/promptengine/compose.ts");
const { createHost } = require("../../../src/promptengine/host.ts");
const { fakeWorld } = require("../signals/helpers/fakeMedia.ts");

const vectors = (pose, seed) => {
  const rnd = mulberry32(seed);
  return Array.from({ length: 24 }, (_, i) =>
    toVector(makeHand(pose, { ...OWNER, roll: (i / 24 - 0.5) * 10 }, rnd, 0.004), 4 / 3).map(
      (v) => Math.round(v * 1e4) / 1e4 + 0 // + 0: JSON stores -0 as 0
    )
  );
};
// "Go off" was saved before this feature, left on the default action (Swarm).
const REST = { id: "gesture:_none", label: "Resting hand", vectors: vectors(POSES.fist, 1) };
const GO_OFF = { id: "gesture:go_off", label: "Go off", vectors: vectors(POSES.three, 2), target: "swarm" };
const OTHER = { id: "gesture:wave", label: "Wave", vectors: vectors(POSES.fist, 3), target: "plan_first" };
const saved = (settings = {}) => ({
  "pe.settings.v1": JSON.stringify({
    version: 1,
    enabled: true,
    cameraEnabled: false, // editing needs no camera
    gestureMap: { Victory: "swarm", "gesture:go_off": "swarm", "gesture:wave": "plan_first" },
    ...settings,
  }),
  "pe.gestures.v1": JSON.stringify({ version: 1, templates: [REST, GO_OFF, OTHER] }),
});
const library = (p) => JSON.parse(p.win.localStorage.getItem("pe.gestures.v1")).templates;
const dialog = (p) => p.win.document.querySelector('[role="dialog"]');

test("a saved gesture's name and action change in Settings without the camera; its recorded template is kept", async (t) => {
  const teacher = { start: () => assert.fail("the camera must not open to edit"), stop() {} };
  const p = await page(t, saved(), { teacher });
  await click(p.win, "Edit Go off");
  assert.match(text(p.win), /Edit gesture/);
  const name = dialog(p).querySelector("input");
  const select = dialog(p).querySelector("select");
  assert.equal(name.value, "Go off");
  assert.equal(select.value, "swarm", "shows the current action");
  await setValue(p.win, name, " ");
  assert.equal(buttonByText(p.win, "Save").disabled, true, "a name is required");
  await setValue(p.win, name, "Dig in");
  await setValue(p.win, select, "research_first");
  await click(p.win, "Save");

  assert.equal(dialog(p), null, "closed");
  const lib = library(p);
  assert.deepEqual(lib.map((g) => g.id), ["gesture:_none", "gesture:go_off", "gesture:wave"], "same ids, same order");
  assert.deepEqual(lib[0], REST, "resting samples untouched");
  assert.deepEqual(lib[1], { ...GO_OFF, label: "Dig in", target: "research_first" }, "vectors kept");
  assert.deepEqual(lib[2], OTHER);
  const s = p.stored();
  assert.equal(s.gestureMap["gesture:go_off"], "research_first");
  assert.equal(s.gestureMap.Victory, "swarm", "other mappings kept");
  assert.equal(s.gestureMap["gesture:wave"], "plan_first");
  const row = [...p.win.document.querySelectorAll("[data-gesture]")].find((r) => r.getAttribute("data-gesture") === "gesture:go_off");
  assert.match(row.textContent, /Dig in/);
  assert.match(row.textContent, /Research first/);
});

test("cancel leaves both stores exactly as they were", async (t) => {
  const storage = saved();
  const p = await page(t, storage);
  await click(p.win, "Edit Go off");
  await setValue(p.win, dialog(p).querySelector("input"), "Changed");
  await setValue(p.win, dialog(p).querySelector("select"), "review_it");
  await click(p.win, "Cancel");
  assert.equal(p.win.localStorage.getItem("pe.gestures.v1"), storage["pe.gestures.v1"]);
  assert.equal(p.win.localStorage.getItem("pe.settings.v1"), storage["pe.settings.v1"]);
});

test("an older gesture with no stored action or mapping can be pointed at a new skill of the user's own", async (t) => {
  const old = { id: "gesture:go_off", label: "Go off", vectors: GO_OFF.vectors };
  const storage = {
    "pe.settings.v1": JSON.stringify({ version: 1, skills: { "skill:ship_it": "Ship it" }, snippets: { "skill:ship_it": "Ship." } }),
    "pe.gestures.v1": JSON.stringify({ version: 1, templates: [REST, old] }),
  };
  const p = await page(t, storage);
  await click(p.win, "Edit Go off");
  const select = dialog(p).querySelector("select");
  assert.equal(select.value, "swarm", "the default action is preselected");
  const values = [...select.querySelectorAll("option")].map((o) => o.value);
  assert.ok(values.includes("skill:ship_it") && values.includes("__new_skill"), "skills and New skill offered");
  await setValue(p.win, select, "__new_skill");
  assert.equal(buttonByText(p.win, "Save").disabled, true, "a new skill needs a name and text");
  const [, skillName] = dialog(p).querySelectorAll("input");
  await setValue(p.win, skillName, "Go wide");
  await setValue(p.win, dialog(p).querySelector("textarea"), "Try three approaches.\nCompare them.");
  await click(p.win, "Save");
  const s = p.stored();
  assert.deepEqual(s.skills, { "skill:ship_it": "Ship it", "skill:go_wide": "Go wide" });
  assert.equal(s.snippets["skill:go_wide"], "Try three approaches.\nCompare them.");
  assert.equal(s.gestureMap["gesture:go_off"], "skill:go_wide");
  assert.deepEqual(library(p)[1], { ...old, target: "skill:go_wide" });
});

test("after an edit, a synthetic recording with the gesture picks the new action", async (t) => {
  const p = await page(t, saved({ cameraEnabled: true, cameraAsked: true }));
  await click(p.win, "Edit Go off");
  await setValue(p.win, dialog(p).querySelector("select"), "review_it");
  await click(p.win, "Save");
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
    storage: p.win.localStorage,
  });
  const host = createHost(parts);
  host.begin({ source: "pushToTalk" });
  await flush();
  w.tick(60);
  host.end();
  const out = await host.finalize({ rawTranscript: "look at the parser", llmText: null });
  assert.equal(out.decision.mode, "review_it");
});
