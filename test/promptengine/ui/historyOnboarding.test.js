const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, text, click, buttonByText } = require("./dom");

const result = (decision, via, text = "Sent text.") => ({
  text,
  rawTranscript: "spoken words",
  decision: { confidence: 1, evidence: [], sensitivity: 0.6, ...decision },
  via,
  at: 1,
});

test("a history row shows the mode tag, the path and Copy original for the spoken words", async (t) => {
  const env = await setup(t, "history", ["/promptengine/ui/HistoryMode.tsx"]);
  const copies = [];
  env.win.electronAPI = { writeClipboard: async (s) => (copies.push(s), { success: true }) };
  await mount(
    env,
    React.createElement(env.HistoryModeRow, { result: result({ mode: "grill_me" }, "llm") })
  );
  const tag = env.win.document.querySelector('[data-mode="grill_me"]');
  assert.match(tag.textContent, /Grill me/);
  assert.equal(tag.querySelector("svg").getAttribute("data-icon"), "message-circle-question");
  assert.match(text(env.win), /Rewritten/);
  await click(env.win, "Copy original");
  assert.deepEqual(copies, ["spoken words"]);
});

test("a row where nothing fired and nothing changed has no tag and no copy action", async (t) => {
  const env = await setup(t, "history", ["/promptengine/ui/HistoryMode.tsx"]);
  await mount(
    env,
    React.createElement(env.HistoryModeRow, {
      result: result({ mode: "none" }, "passthrough", "spoken words"),
    })
  );
  assert.equal(env.win.document.querySelector("[data-mode]"), null);
  assert.equal(buttonByText(env.win, "Copy original"), undefined);
});

test("the camera step primes, offers an equal way out, and handles a blocked camera", async (t) => {
  const env = await setup(t, "onboarding", ["/promptengine/ui/CameraStep.tsx"]);
  const calls = [];
  const props = (status) => ({
    status,
    onAllow: () => calls.push("allow"),
    onSkip: () => calls.push("skip"),
    onOpenSystemSettings: () => calls.push("settings"),
  });
  const view = await mount(env, React.createElement(env.CameraStep, props("not-determined")));
  assert.match(text(env.win), /Use the camera too\?/);
  assert.match(text(env.win), /Nothing visual is saved\./);
  await click(env.win, "Allow camera");
  await click(env.win, "Continue without camera");
  assert.deepEqual(calls, ["allow", "skip"]);

  await view.render(React.createElement(env.CameraStep, props("denied")));
  assert.match(
    text(env.win),
    /Camera access is off in system settings\. Dictation still works without it\./
  );
  assert.equal(buttonByText(env.win, "Allow camera"), undefined);
  await click(env.win, "Open System Settings");
  assert.deepEqual(calls, ["allow", "skip", "settings"]);
});
