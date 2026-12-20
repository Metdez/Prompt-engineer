const test = require("node:test");
const assert = require("node:assert/strict");

// Fake globalShortcut: an accelerator another app already owns fails to
// register, which is how Electron reports a conflict.
const registered = new Map();
const takenByOtherApp = new Set();
require.cache[require.resolve("electron")] = {
  exports: {
    globalShortcut: {
      register(accelerator, callback) {
        if (registered.has(accelerator) || takenByOtherApp.has(accelerator)) return false;
        registered.set(accelerator, callback);
        return true;
      },
      unregister: (accelerator) => registered.delete(accelerator),
      isRegistered: (accelerator) => registered.has(accelerator),
      unregisterAll: () => registered.clear(),
    },
    BrowserWindow: class {
      static getAllWindows() {
        return [];
      }
    },
  },
};

const HotkeyManager = require("../../../src/helpers/hotkeyManager");
const { modeOf } = HotkeyManager;

async function withPlatform(platform, run) {
  const original = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: platform, configurable: true });
  registered.clear();
  takenByOtherApp.clear();
  try {
    return await run();
  } finally {
    Object.defineProperty(process, "platform", original);
  }
}

function windowsManager() {
  const manager = new HotkeyManager();
  manager.isInitialized = true;
  manager.nativeListenerProbe = () => ({ available: true });
  return manager;
}

test("a key with no regular key holds; a chord with a regular key toggles", () => {
  assert.equal(modeOf("RightOption"), "hold");
  assert.equal(modeOf("RightAlt"), "hold");
  assert.equal(modeOf("GLOBE"), "hold");
  assert.equal(modeOf("Control+Alt"), "hold");
  assert.equal(modeOf("MouseButton4"), "hold");
  assert.equal(modeOf("Alt+Space"), "toggle");
  assert.equal(modeOf("Control+Alt+Space"), "toggle");
  assert.equal(modeOf("F8"), "toggle");
});

test("defaults: hold key first, then the Alt+Space toggle", async () => {
  await withPlatform("darwin", () => {
    assert.equal(new HotkeyManager().getEffectiveDefaultHotkey(), "RightOption,Alt+Space");
  });
  await withPlatform("win32", () => {
    assert.equal(windowsManager().getEffectiveDefaultHotkey(), "RightAlt,Alt+Space");
  });
});

test("Windows: both bindings register; only the hold key goes to the native listener", async () => {
  await withPlatform("win32", () => {
    const manager = windowsManager();
    const result = manager.setupShortcuts("RightAlt,Alt+Space", () => undefined);
    assert.equal(result.success, true);
    assert.deepEqual(result.hotkeys, ["RightAlt", "Alt+Space"]);
    assert.deepEqual([...registered.keys()], ["Alt+Space"]);
    assert.deepEqual(manager.getNativeListenerKeys("push"), ["RightAlt"]);
  });
});

for (const platform of ["darwin", "win32"]) {
  test(`${platform}: Alt+Space owned by another app keeps the hold key and offers Control+Alt+Space`, async () => {
    await withPlatform(platform, () => {
      takenByOtherApp.add("Alt+Space");
      const manager = windowsManager();
      const hold = platform === "darwin" ? "RightOption" : "RightAlt";
      const result = manager.setupShortcuts(`${hold},Alt+Space`, () => undefined);

      assert.equal(result.success, true);
      assert.deepEqual(result.hotkeys, [hold]);
      assert.equal(result.failures.length, 1);
      const [failure] = result.failures;
      assert.equal(failure.hotkey, "Alt+Space");
      assert.equal(failure.reason, "registration_failed");
      assert.equal(failure.suggestions[0], "Control+Alt+Space");
      assert.equal(
        failure.error,
        'Could not register "Alt+Space". It may be in use by another application. Try: Control+Alt+Space, Control+Shift+Space'
      );
    });
  });
}

test("a rebind that fails rolls back to the previous bindings", async () => {
  await withPlatform("darwin", () => {
    const manager = new HotkeyManager();
    const callback = () => undefined;
    assert.equal(manager.setupShortcuts("RightOption,Alt+Space", callback).success, true);
    takenByOtherApp.add("Control+Shift+Space");
    const result = manager.setupShortcuts(
      "RightOption,Control+Shift+Space",
      callback,
      "dictation",
      {
        atomic: true,
      }
    );
    assert.equal(result.success, false);
    assert.equal(result.suggestions[0], "Control+Alt+Space");
    assert.deepEqual(manager.getSlotHotkeys("dictation"), ["RightOption", "Alt+Space"]);
    assert.deepEqual([...registered.keys()], ["Alt+Space"]);
  });
});

test("first launch: a taken Alt+Space reaches the user with the alternative", async () => {
  await withPlatform("darwin", async () => {
    takenByOtherApp.add("Alt+Space");
    const manager = new HotkeyManager();
    const sent = [];
    manager.mainWindow = {
      isDestroyed: () => false,
      webContents: {
        executeJavaScript: async () => "",
        send: (channel, data) => sent.push([channel, data]),
      },
    };
    manager._persistHotkeyToEnvFile = async () => undefined;
    const saved = process.env.DICTATION_KEY;
    delete process.env.DICTATION_KEY;
    try {
      await manager.loadSavedHotkeyOrDefault(manager.mainWindow, () => undefined);
    } finally {
      if (saved !== undefined) process.env.DICTATION_KEY = saved;
    }
    assert.deepEqual(manager.getSlotHotkeys("dictation"), ["RightOption"]);
    const failure = sent.find(([channel]) => channel === "hotkey-registration-failed");
    assert.ok(failure, "the failure is sent to the renderer");
    assert.equal(failure[1].hotkey, "Alt+Space");
    assert.deepEqual(failure[1].suggestions, ["Control+Alt+Space", "Control+Shift+Space"]);
  });
});

test("the Windows helper's KEY_INTERRUPTED line reaches main as key-interrupted for that key", () => {
  const WindowsKeyManager = require("../../../src/helpers/windowsKeyManager");
  const manager = new WindowsKeyManager();
  const seen = [];
  manager.on("key-interrupted", (key) => seen.push(key));
  manager.handleOutputLine("KEY_INTERRUPTED", "RightAlt");
  assert.deepEqual(seen, ["RightAlt"]);
});
