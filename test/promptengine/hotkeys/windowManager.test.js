const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

// Load the real WindowManager with only what its hotkey paths touch stubbed
// (harness pattern from test/helpers/pushToTalkForceStop.test.js).
const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === "electron") {
    return {
      app: { on: () => undefined, getPath: () => "/tmp" },
      screen: { on: () => undefined, getPrimaryDisplay: () => ({}) },
      BrowserWindow: class {
        static getAllWindows() {
          return [];
        }
      },
      globalShortcut: {
        register: () => true,
        unregister: () => undefined,
        isRegistered: () => false,
      },
      Menu: {},
      shell: {},
      dialog: {},
      ipcMain: { on: () => undefined, handle: () => undefined },
    };
  }
  if (request === "./debugLogger") {
    return { warn() {}, debug() {}, log() {}, error() {}, info() {} };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const WindowManager = require("../../../src/helpers/windowManager");
Module._load = originalLoad;

async function withPlatform(platform, run) {
  const original = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
  try {
    return await run();
  } finally {
    Object.defineProperty(process, "platform", original);
  }
}

function makeManager() {
  const sent = [];
  const manager = new WindowManager();
  manager.hotkeyManager = {
    isInListeningMode: () => false,
    logHotkeyEvent: () => undefined,
    getCurrentHotkey: () => "RightOption",
  };
  manager.setOnboardingActive(false);
  manager.mainWindow = {
    isDestroyed: () => false,
    webContents: { send: (channel) => sent.push(channel) },
  };
  manager._cachedActivationMode = "push";
  manager.showDictationPanel = () => undefined;
  manager.hideDictationPanel = () => undefined;
  manager.isDictationProcessing = () => false;
  return { manager, sent };
}

test("macOS: Alt+Space toggles, but not while Right Option is held", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  await withPlatform("darwin", async () => {
    const { manager, sent } = makeManager();
    const callback = manager.createHotkeyCallback();

    manager.hold.down("RightOption");
    await callback("Alt+Space");
    t.mock.timers.tick(150);
    await callback("Alt+Space");
    manager.hold.up("RightOption");
    assert.deepEqual(sent, ["prepare-dictation", "start-dictation", "stop-dictation"]);
    assert.equal(manager.hold.phase, "idle");

    t.mock.timers.tick(1000);
    sent.length = 0;
    await callback("Alt+Space");
    assert.ok(sent.includes("toggle-dictation"), `toggle sent: ${sent.join(",")}`);
  });
});

test("Windows: Alt+Space is ignored during a Right Alt hold, even after an interrupt cancels it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  await withPlatform("win32", async () => {
    const { manager, sent } = makeManager();
    const callback = manager.createHotkeyCallback();

    manager.startWindowsPushToTalk("RightAlt");
    manager.interruptWindowsPush("RightAlt");
    await callback("Alt+Space");
    t.mock.timers.tick(150);
    manager.handleWindowsPushKeyUp("RightAlt");

    assert.deepEqual(sent, ["prepare-dictation", "cancel-dictation-preparation"]);
    assert.equal(manager.winPushState, null);
  });
});

// A dictation key saved before Prompt Engine (e.g. a lone F8 used for push-to-talk)
// still starts dictation on Windows: it now toggles instead of doing nothing.
test("Windows: a saved lone regular key such as F8 toggles dictation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  await withPlatform("win32", async () => {
    const { manager, sent } = makeManager();
    await manager.createHotkeyCallback()("F8");
    assert.deepEqual(sent, ["prepare-dictation", "toggle-dictation"]);
  });
});
