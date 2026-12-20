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

test("the chip names what was detected: a built-in sign, a taught sign, or voice and movement", async (t) => {
  const o = await overlay(t);
  const shown = async (detected) => {
    await React.act(async () => o.setLive({ camera: "live", armed: "swarm", detected }));
    return o.win.document.querySelector("[data-detected]")?.textContent;
  };
  assert.equal(await shown("gesture:Victory"), "Two fingers up");
  assert.match(text(o.win), /Swarm/);
  assert.equal(await shown("gesture:my_sign"), "Hand sign");
  assert.equal(await shown("loudness_p90"), "Voice and movement");
  await React.act(async () => o.setLive({ camera: "live", armed: "none", detected: "gesture:Victory" }));
  assert.equal(o.win.document.querySelector("[data-detected]"), null, "nothing leads: nothing named");
});

test("the camera preview is on screen only while a recording's stream exists", async (t) => {
  const env = await setup(t, "preview", [
    "/promptengine/ui/overlay.tsx",
    "/promptengine/signals/capture/camera.ts",
  ]);
  await mount(env, React.createElement(env.PEOverlay, {}));
  const video = () => env.win.document.querySelector("video");
  assert.equal(video(), null);
  const stream = new env.win.MediaStream();
  await React.act(async () => env.setPreview(stream));
  assert.equal(video().srcObject, stream);
  assert.equal(video().getAttribute("aria-label"), "Camera preview");
  assert.equal(video().muted, true);
  await React.act(async () => env.setPreview(null));
  assert.equal(video(), null);
});

// A stand-in 2D context that records the strokes, so line placement can be checked without a real canvas.
function fakeCtx() {
  const ops = [];
  let path = null;
  return {
    ops,
    strokes: () => ops.filter((o) => o[0] === "stroke").map((o) => o[1]),
    clearRect: (...a) => ops.push(["clear", a]),
    beginPath: () => (path = []),
    moveTo: (x, y) => path.push([x, y]),
    lineTo: (x, y) => path.push([x, y]),
    stroke: () => ops.push(["stroke", path]),
  };
}
const HAND = Array.from({ length: 21 }, (_, i) => [0.25 + i / 80, 0.75 - i / 80]).flat();

test("hand lines: Teach's white lines, mapped like object-cover, nothing drawn without a hand", async (t) => {
  const env = await setup(t, "handlines", ["/promptengine/ui/overlay.tsx"]);
  const draw = (vw, vh, hand) => {
    const ctx = fakeCtx();
    env.drawHandLines({ width: 352, height: 264, getContext: () => ctx }, vw, vh, hand);
    return ctx;
  };
  const same = draw(320, 240, HAND); // 4:3 frame in the 4:3 box: points map straight across
  assert.equal(same.ops[0][0], "clear");
  assert.equal(same.strokes().length, 6, "thumb, four fingers, palm");
  const [wx, wy] = same.strokes()[0][0]; // wrist
  assert.ok(Math.abs(wx - 0.25 * 352) < 1e-9 && Math.abs(wy - 0.75 * 264) < 1e-9);
  const wide = draw(320, 180, HAND); // 16:9 frame: scaled to the box height, sides cropped evenly
  const s = 264 / 180;
  const [x, y] = wide.strokes()[0][0];
  assert.ok(Math.abs(x - ((352 - 320 * s) / 2 + 0.25 * 320 * s)) < 1e-9);
  assert.ok(Math.abs(y - 0.75 * 264) < 1e-9);
  const gone = draw(320, 240, null);
  assert.deepEqual(gone.ops.map((o) => o[0]), ["clear"], "hand gone: cleared, nothing drawn");
});

test("the preview draws the tracked hand under the same mirror as the video, and clears when it is gone", async (t) => {
  const env = await setup(t, "previewhand", [
    "/promptengine/ui/overlay.tsx",
    "/promptengine/signals/capture/camera.ts",
  ]);
  await mount(env, React.createElement(env.PEOverlay, {}));
  await React.act(async () => env.setPreview(new env.win.MediaStream()));
  const video = env.win.document.querySelector("video");
  const canvas = env.win.document.querySelector("canvas");
  assert.ok(canvas, "a lines canvas sits on the preview");
  assert.equal(canvas.parentElement, video.parentElement);
  assert.match(video.parentElement.className, /scaleX\(-1\)/);
  assert.doesNotMatch(video.className, /scaleX/, "mirrored once, by the shared wrapper");
  const ctx = fakeCtx();
  canvas.getContext = () => ctx;
  Object.defineProperty(video, "videoWidth", { value: 320 });
  Object.defineProperty(video, "videoHeight", { value: 240 });
  await React.act(async () => env.setPreviewHand(HAND));
  assert.equal(ctx.strokes().length, 6);
  await React.act(async () => env.setPreviewHand(null));
  assert.deepEqual(ctx.ops.at(-1)[0], "clear");
  assert.equal(ctx.strokes().length, 6, "nothing new drawn once the hand is gone");
  await React.act(async () => env.setPreview(null));
  assert.equal(env.win.document.querySelector("canvas"), null);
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

test("several hand signs: the chip lists each action in order, and the toast and announcement name them all", async (t) => {
  const o = await overlay(t);
  await React.act(async () =>
    o.setLive({ camera: "live", armed: "research_first", also: ["plan_first"], detected: "gesture:Open_Palm" })
  );
  const modes = [...o.win.document.querySelectorAll("[data-mode]")].map((n) => n.getAttribute("data-mode"));
  assert.deepEqual(modes, ["research_first", "plan_first"]);
  assert.match(text(o.win), /Research first.*Plan first/);

  await React.act(async () =>
    o.setResult(result({ mode: "research_first", also: ["plan_first", "prove_it"] }, "snippet"))
  );
  assert.match(text(o.win), /Research first.*Plan first.*Prove it/);
  assert.equal(o.status().textContent, "Research first, Plan first, Prove it. Snippet added");
});

test("a snippet sign then a mode sign: the toast names both", async (t) => {
  const o = await overlay(t);
  await React.act(async () => o.setResult(result({ mode: "none", snippet: "prove_it", also: ["plan_first"] }, "snippet")));
  assert.match(text(o.win), /Prove it.*Plan first/);
});
