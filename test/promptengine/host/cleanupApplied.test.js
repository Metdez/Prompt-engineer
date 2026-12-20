// PE-SEAM S4: the result says whether cleanup produced its text, so finalize gets llmText: null otherwise.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createRendererServer, installBrowserGlobals } = require("../../lib/rendererTestHarness");

test("a successful dictation cleanup marks exactly one result as cleaned", async (t) => {
  installBrowserGlobals(t, { window: { dispatchEvent() {} } });
  const vite = await createRendererServer(t, {
    cachePrefix: "pe-cleanup-applied-",
    mockModules: {
      "/utils/logger":
        "export default { debug() {}, info() {}, warn() {}, error() {}, logReasoning() {} };",
    },
  });
  const AudioManager = (await vite.ssrLoadModule("/helpers/audioManager.js")).default;
  const service = (await vite.ssrLoadModule("/services/ReasoningService.ts")).default;
  t.after(() => service.destroy());
  let reply = "Cleaned.";
  service.processText = async () => reply;
  const manager = Object.create(AudioManager.prototype);

  await manager.processWithReasoningModel("raw", "m", "a", { inferenceScope: "dictationCleanup" });
  assert.equal(manager._takePendingResultExtras().cleanupApplied, true);
  assert.equal(manager._takePendingResultExtras().cleanupApplied, undefined);

  await manager.processWithReasoningModel("raw", "m", "a", { inferenceScope: "dictationAgent" });
  assert.equal(manager._takePendingResultExtras().cleanupApplied, undefined);

  reply = "  ";
  await manager.processWithReasoningModel("raw", "m", "a", { inferenceScope: "dictationCleanup" });
  assert.equal(manager._takePendingResultExtras().cleanupApplied, undefined);

  reply = "Cleaned.";
  await manager.processWithReasoningModel("raw", "m", "a", { inferenceScope: "dictationCleanup" });
  manager._requestStreamingCancellation();
  assert.equal(manager._takePendingResultExtras().cleanupApplied, undefined);
});
