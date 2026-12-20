// Clicking a mode in Settings shows the hand signs that currently fire it: built-in pictures for the
// default map, the user's own samples for taught gestures. Synthetic landmark numbers only, never camera data.
const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, click } = require("./dom");
const { makeHand, mulberry32, POSES, OWNER } = require("../gestures/synth.ts");
const { toVector } = require("../../../src/promptengine/gestures/geometry.ts");

async function page(t, storage) {
  const env = await setup(t, "handsigns", ["/promptengine/ui/PromptEngineSettings.tsx"], storage);
  await mount(env, React.createElement(env.PromptEngineSettings, { teacher: null }));
  return env;
}
const dialog = (p) => p.win.document.querySelector('[role="dialog"]');
const signs = (p) =>
  [...dialog(p).querySelectorAll('[data-testid="pe-mode-gestures"] li')].map((li) => [
    li.querySelector("svg")?.getAttribute("data-gesture"),
    li.textContent.trim(),
  ]);

test("clicking a mode's name shows its default hand signs, drawn, with their names", async (t) => {
  const p = await page(t);
  await click(p.win, "Swarm");
  assert.deepEqual(signs(p), [["Victory", "Two fingers up"]]);
  assert.ok(dialog(p).querySelectorAll("svg[data-gesture] line").length === 21, "a hand skeleton");
  await click(p.win, "Cancel");
  await click(p.win, "Keep going");
  assert.deepEqual(signs(p), [
    ["gesture:ok", "OK sign"],
    ["Thumb_Up", "Thumbs up"],
  ]);
});

test("the Edit button shows the same; a taught or remapped sign follows the saved map, and nothing is stored", async (t) => {
  const rnd = mulberry32(7);
  const vectors = Array.from({ length: 3 }, () => toVector(makeHand(POSES.three, OWNER, rnd, 0.004), 4 / 3));
  const lib = JSON.stringify({ version: 1, templates: [{ id: "gesture:dig", label: "Dig in", vectors }] });
  const settings = JSON.stringify({
    version: 1,
    gestureMap: { Victory: "plan_first", "gesture:dig": "research_first", "gesture:gone": "research_first" },
  });
  const p = await page(t, { "pe.settings.v1": settings, "pe.gestures.v1": lib });
  await click(p.win, "Edit Research first");
  assert.deepEqual(signs(p), [["gesture:dig", "Dig in"]], "taught sign shown; a deleted one is not");
  await click(p.win, "Cancel");
  await click(p.win, "Edit Swarm");
  assert.equal(dialog(p).querySelector('[data-testid="pe-mode-gestures"]'), null, "Victory now fires Plan first");
  await click(p.win, "Cancel");
  assert.equal(p.win.localStorage.getItem("pe.settings.v1"), settings, "opening the editor writes nothing");
  assert.equal(p.win.localStorage.getItem("pe.gestures.v1"), lib);
});
