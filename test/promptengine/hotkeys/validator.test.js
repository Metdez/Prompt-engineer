const test = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../../../src/utils/hotkeyValidator.ts");

// Alt+Space is reserved only on Linux (LINUX_RESERVED_SHORTCUTS); the product
// default toggle must stay valid on macOS and Windows.
test("Alt+Space and the Control+Alt+Space alternative are valid on macOS and Windows", async () => {
  const { validateHotkey } = await load();
  for (const platform of ["darwin", "win32"]) {
    assert.equal(validateHotkey("Alt+Space", platform).valid, true, platform);
    assert.equal(validateHotkey("Control+Alt+Space", platform).valid, true, platform);
  }
  assert.equal(validateHotkey("Alt+Space", "linux").errorCode, "RESERVED");
});

test("the default hold keys are valid on their platform", async () => {
  const { validateHotkey } = await load();
  assert.equal(validateHotkey("RightOption", "darwin").valid, true);
  assert.equal(validateHotkey("RightAlt", "win32").valid, true);
});
