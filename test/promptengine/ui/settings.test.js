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
  await click(p.win, "Grill me on or off");
  assert.deepEqual(p.stored().disabled, ["grill_me"]);
  await click(p.win, "Grill me on or off");
  assert.deepEqual(p.stored().disabled, []);
});

test("the camera switch reads off until the OS permission was asked; turning it on asks first", async (t) => {
  const p = await page(t);
  const asked = [];
  p.win.electronAPI = { requestCameraAccess: async () => (asked.push(1), { granted: true }) };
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
  assert.match(area().value, /^Don't stop to ask me questions/);
  await setValue(p.win, area(), "Go wide and fast.");
  assert.match(text(p.win), /17 \/ 700 characters/);
  await click(p.win, "Save");
  assert.deepEqual(p.stored().snippets, { swarm: "Go wide and fast." });
  const swarmRow = p.win.document.querySelector('[data-mode="swarm"]');
  assert.match(swarmRow.textContent, /Edited/);

  await click(p.win, "Edit Swarm");
  assert.equal(area().value, "Go wide and fast.");
  await click(p.win, "Reset to default");
  assert.match(area().value, /^Don't stop to ask me questions/);
  assert.equal(buttonByText(p.win, "Reset to default").disabled, true);
  await click(p.win, "Save");
  assert.deepEqual(p.stored().snippets, {});
});

test("the counter flags a snippet past the paste budget", async (t) => {
  const p = await page(t);
  await click(p.win, "Edit Review it");
  await setValue(p.win, p.win.document.querySelector('[role="dialog"] textarea'), "x".repeat(701));
  const count = [...p.win.document.querySelectorAll('[role="dialog"] span')].find((s) =>
    /701 \/ 700/.test(s.textContent)
  );
  assert.match(count.className, /text-amber/);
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
