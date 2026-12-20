const test = require("node:test");
const assert = require("node:assert/strict");
const { createRendererServer, installBrowserGlobals } = require("../lib/rendererTestHarness");

// Prompt Engine (FORK-04): a fresh install transcribes and cleans up locally.
test("a fresh install defaults to local transcription and local cleanup", async (t) => {
  installBrowserGlobals(t, { initialStorage: {}, window: { electronAPI: {} } });
  const vite = await createRendererServer(t, { cachePrefix: "pe-local-defaults-" });
  const { useSettingsStore } = await vite.ssrLoadModule("/stores/settingsStore.ts");
  const state = useSettingsStore.getState();
  assert.equal(state.transcriptionMode, "local");
  assert.equal(state.cleanupMode, "local");
  assert.equal(state.useLocalWhisper, true);
});
