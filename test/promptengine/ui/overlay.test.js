const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, text, click, flush } = require("./dom");

const result = (decision, via = "llm") => ({
  text: "Fix the login bug. Plan first and wait.",
  rawTranscript: "fix the login bug",
  decision: { confidence: 1, evidence: [], sensitivity: 0.6, ...decision },
  via,
  at: 1,
});
const wait = (ms) => React.act(async () => new Promise((r) => setTimeout(r, ms)));

async function overlay(t, props = {}) {
  const env = await setup(t, "overlay", ["/promptengine/ui/overlay.tsx"]);
  const copies = [];
  env.win.electronAPI = { writeClipboard: async (s) => (copies.push(s), { success: true }) };
  const interactive = [];
  const view = await mount(
    env,
    React.createElement(env.PEOverlay, {
      onInteractiveChange: (on) => interactive.push(on),
      ...props,
    })
  );
  const status = () => env.win.document.querySelector('[role="status"]');
  return { ...env, view, copies, interactive, status };
}

test("while recording, the chip shows the camera is on and the leading mode, icon and label", async (t) => {
  const o = await overlay(t);
  assert.equal(text(o.win), "", "nothing before a recording");
  await React.act(async () => o.setLive({ camera: "live", armed: "research_first" }));
  assert.match(text(o.win), /Camera on/);
  assert.match(text(o.win), /Research first/);
  const chip = o.win.document.querySelector('[data-mode="research_first"]');
  assert.equal(chip.querySelector("svg").getAttribute("data-icon"), "search");

  await React.act(async () => o.setLive({ camera: "off", armed: "none" }));
  assert.equal(o.win.document.querySelector("[data-mode]"), null, "no camera, no mode: no chip");
});

test("after paste the toast names the mode and the path, and the live region announces it", async (t) => {
  const o = await overlay(t);
  const region = o.status();
  assert.equal(region.getAttribute("aria-live"), "polite");
  assert.equal(region.textContent, "");

  await React.act(async () => o.setResult(result({ mode: "swarm" })));
  assert.equal(o.status(), region, "the live region is the same node, mounted before the text");
  assert.equal(region.textContent, "Swarm. Rewritten");
  const toast = o.win.document.querySelector('[data-mode="swarm"]');
  assert.match(toast.textContent, /Swarm/);
  assert.match(toast.textContent, /Rewritten/);
  assert.equal(toast.querySelector("svg").getAttribute("data-icon"), "zap");

  await click(o.win, "Copy original");
  assert.deepEqual(o.copies, ["fix the login bug"]);
  assert.match(text(o.win), /Copied/);
});

test("each path has its own quiet line", async (t) => {
  const o = await overlay(t);
  await React.act(async () => o.setResult(result({ mode: "plan_first" }, "snippet")));
  assert.match(text(o.win), /Plan first.*Snippet added/);
  await React.act(async () => o.setResult(result({ mode: "review_it" }, "passthrough")));
  assert.match(text(o.win), /Review it.*Unchanged/);
});

test("a gesture mapped to a library snippet names the snippet", async (t) => {
  const o = await overlay(t);
  await React.act(async () =>
    o.setResult(result({ mode: "none", snippet: "prove_it" }, "snippet"))
  );
  assert.match(text(o.win), /Prove it/);
});

test("when no mode fired there is no toast and nothing is announced", async (t) => {
  const o = await overlay(t);
  await React.act(async () => o.setResult(result({ mode: "none" }, "passthrough")));
  assert.equal(o.win.document.querySelector("[data-mode]"), null);
  assert.equal(o.status().textContent, "");
});

test("an unknown seventh mode renders with the neutral icon and its data label", async (t) => {
  const o = await overlay(t);
  await React.act(async () => o.setResult(result({ mode: "focus_mode" })));
  const toast = o.win.document.querySelector('[data-mode="focus_mode"]');
  assert.equal(toast.querySelector("svg").getAttribute("data-icon"), "sparkles");
  assert.match(toast.textContent, /focus_mode/);
});

test("the toast dismisses itself, and hovering holds it and captures the pointer", async (t) => {
  const o = await overlay(t, { durationMs: 40 });
  await React.act(async () => o.setResult(result({ mode: "keep_going" })));
  const toast = () => o.win.document.querySelector('[data-mode="keep_going"]');
  const host = toast().parentElement;
  await React.act(async () =>
    host.dispatchEvent(new o.win.MouseEvent("mouseover", { bubbles: true }))
  );
  assert.deepEqual(o.interactive, [true]);
  await wait(80);
  assert.ok(toast(), "held while hovered");
  await React.act(async () =>
    host.dispatchEvent(
      new o.win.MouseEvent("mouseout", { bubbles: true, relatedTarget: o.win.document.body })
    )
  );
  assert.deepEqual(o.interactive, [true, false]);
  await wait(80);
  await flush();
  assert.equal(toast(), null, "gone after the delay");
});
