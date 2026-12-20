// The mounted camera onboarding step (PE-SEAM UI5) and the onboarding session it joins.
const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { setup, mount, text, click, flush } = require("./dom");

async function step(t, { status = "not-determined", granted = true } = {}) {
  const env = await setup(t, "camera-onboarding", [
    "/promptengine/ui/CameraStep.tsx",
    "/promptengine/ui/useSettings.ts",
  ]);
  const asked = [];
  env.win.electronAPI = {
    checkCameraAccess: async () => ({ granted: status === "granted", status }),
    peRequestCameraAccess: async () => (asked.push(1), granted),
    openCameraSettings: async () => ({ success: true }),
  };
  let done = 0;
  await mount(env, React.createElement(env.CameraOnboardingStep, { onDone: () => done++ }));
  await flush();
  const stored = () => JSON.parse(env.win.localStorage.getItem("pe.settings.v1"));
  return { env, asked, done: () => done, stored };
}

test("Allow camera asks the OS, records that it asked, keeps the camera on and moves on", async (t) => {
  const s = await step(t);
  await click(s.env.win, "Allow camera");
  await flush();
  assert.equal(s.asked.length, 1);
  assert.equal(s.stored().cameraEnabled, true);
  assert.equal(s.stored().cameraAsked, true);
  assert.equal(s.done(), 1);
});

test("a refused prompt shows the blocked state and stays on the step", async (t) => {
  const s = await step(t, { granted: false });
  await click(s.env.win, "Allow camera");
  await flush();
  assert.equal(s.done(), 0);
  assert.equal(s.stored().cameraAsked, true);
  assert.match(text(s.env.win), /Camera access is off in system settings\./);
  await click(s.env.win, "Continue without camera");
  assert.equal(s.stored().cameraEnabled, false);
  assert.equal(s.done(), 1);
});

test("Continue without camera turns the camera off and asks nothing", async (t) => {
  const s = await step(t);
  await click(s.env.win, "Continue without camera");
  assert.equal(s.asked.length, 0);
  assert.equal(s.stored().cameraEnabled, false);
  assert.equal(s.stored().cameraAsked, undefined);
  assert.equal(s.done(), 1);
});

test("an already granted camera reads Continue", async (t) => {
  const s = await step(t, { status: "granted" });
  assert.match(text(s.env.win), /Continue/);
  await click(s.env.win, "Continue");
  await flush();
  assert.equal(s.done(), 1);
});

const flow = () => import("../../../src/components/onboarding/flow.ts");

test("the camera step follows the dictation hotkey on both routes", async () => {
  const { getOnboardingRoute } = await flow();
  const guest = getOnboardingRoute({ authPath: "guest", setupMode: null, agentAllowed: true });
  assert.deepEqual(guest, ["auth", "permissions", "dictation-hotkey", "camera", "setup-choice"]);
  const account = getOnboardingRoute({ authPath: "account", setupMode: null, agentAllowed: true });
  assert.deepEqual(account.slice(4, 7), ["dictation-hotkey", "camera", "dictation-demo"]);
});

test("sessions saved before the camera step resume where they were", async () => {
  const {
    parseOnboardingSession,
    getOnboardingRoute,
    reconcileStepWithRoute,
    getNextOnboardingStep,
  } = await flow();
  const route = getOnboardingRoute({ authPath: "guest", setupMode: null, agentAllowed: true });
  // Shape written by the build before this change: no camera step, no resume block.
  const old = (currentStepId, history) =>
    JSON.stringify({
      version: 2,
      currentStepId,
      history,
      authPath: "guest",
      setupMode: null,
      selfHostedRequested: false,
      screenContextRequested: false,
      permissionGuide: null,
    });

  const onHotkey = parseOnboardingSession(old("dictation-hotkey", ["auth", "permissions"]));
  assert.equal(onHotkey.currentStepId, "dictation-hotkey");
  assert.deepEqual(onHotkey.history, ["auth", "permissions"]);
  assert.equal(onHotkey.resume.dictationHotkeyConfirmed, false);
  assert.equal(getNextOnboardingStep("dictation-hotkey", route), "camera", "the new step is next");

  const pastIt = parseOnboardingSession(
    old("setup-choice", ["auth", "permissions", "dictation-hotkey"])
  );
  assert.equal(reconcileStepWithRoute(pastIt.currentStepId, route), "setup-choice");
  assert.equal(pastIt.resume.dictationHotkeyConfirmed, true, "inferred as before");

  const legacy = parseOnboardingSession(old("activation-mode", ["auth", "permissions"]));
  assert.equal(reconcileStepWithRoute(legacy.currentStepId, route), "dictation-hotkey");

  const onCamera = parseOnboardingSession(
    old("camera", ["auth", "permissions", "dictation-hotkey"])
  );
  assert.equal(onCamera.currentStepId, "camera");
});
