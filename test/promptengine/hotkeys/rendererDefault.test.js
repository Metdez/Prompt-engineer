// With no hotkey stored, the renderer shows the defaults main registers (one shared constant).
const test = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../../../src/utils/hotkeys.ts");

async function onPlatform(platform, run) {
  const had = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    value: { electronAPI: { getPlatform: () => platform } },
    configurable: true,
    writable: true,
  });
  try {
    return await run(await load());
  } finally {
    if (had) Object.defineProperty(globalThis, "window", had);
    else delete globalThis.window;
  }
}

test("macOS: the empty-key fallback is Right Option (hold) and Option+Space (toggle)", () =>
  onPlatform("darwin", ({ getDefaultHotkey, formatHotkeyLabel, formatHotkeyListLabel }) => {
    assert.equal(getDefaultHotkey(), "RightOption,Alt+Space");
    assert.equal(formatHotkeyListLabel(""), formatHotkeyListLabel("RightOption,Alt+Space"));
    assert.equal(formatHotkeyLabel(null), formatHotkeyListLabel("RightOption,Alt+Space"));
    assert.doesNotMatch(formatHotkeyLabel(null), /Globe|Fn/);
  }));

test("Windows: the empty-key fallback is Right Alt (hold) and Alt+Space (toggle)", () =>
  onPlatform("win32", ({ getDefaultHotkey, formatHotkeyLabel }) => {
    assert.equal(getDefaultHotkey(), "RightAlt,Alt+Space");
    assert.doesNotMatch(formatHotkeyLabel(""), /Ctrl|Win/);
  }));

test("the renderer and main read one shared table", async () => {
  const { PLATFORM_DEFAULT_HOTKEYS } = await import("../../../src/helpers/defaultHotkeys.js");
  assert.deepEqual(PLATFORM_DEFAULT_HOTKEYS, { darwin: "RightOption,Alt+Space", win32: "RightAlt,Alt+Space" });
  const main = require("fs").readFileSync(require.resolve("../../../src/helpers/hotkeyManager.js"), "utf8");
  assert.match(main, /require\("\.\/defaultHotkeys(\.js)?"\)/);
});
