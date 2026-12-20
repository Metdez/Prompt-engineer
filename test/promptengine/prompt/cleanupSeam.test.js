// Seam S3: the mode block reaches the local cleanup model through config.modeInstruction,
// and without one the request is byte-identical to upstream.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createRendererServer, installBrowserGlobals } = require("../../lib/rendererTestHarness");

test("modeInstruction is appended last to the cleanup system prompt and switches the footer", async (t) => {
  const { window } = installBrowserGlobals(t);
  const vite = await createRendererServer(t, { cachePrefix: "promptengine-cleanup-seam-" });
  const service = (await vite.ssrLoadModule("/services/ReasoningService.ts")).default;
  t.after(() => service.destroy());
  const { useSettingsStore } = await vite.ssrLoadModule("/stores/settingsStore.ts");
  const { usePolicyStore } = await vite.ssrLoadModule("/stores/policyStore.ts");
  const { getCleanupSystemPrompt } = await vite.ssrLoadModule("/config/prompts.ts");
  usePolicyStore.setState({ status: "unmanaged", policy: null });
  useSettingsStore.setState({
    preferredLanguage: "en",
    uiLanguage: "en",
    customPrompts: { cleanup: "" },
  });

  const block = "ADDITION FOR THIS DICTATION: test block";
  const base = getCleanupSystemPrompt("Agent", [], "en", "en");
  assert.equal(
    getCleanupSystemPrompt(
      "Agent",
      [],
      "en",
      "en",
      null,
      undefined,
      undefined,
      undefined,
      undefined
    ),
    base
  );
  assert.equal(
    getCleanupSystemPrompt("Agent", [], "en", "en", null, undefined, undefined, undefined, block),
    `${base}\n\n${block}`
  );
  // A custom prompt gets the block too.
  const custom = getCleanupSystemPrompt("Agent", [], "en", "en", null, undefined, "Mine");
  assert.equal(
    getCleanupSystemPrompt("Agent", [], "en", "en", null, undefined, "Mine", undefined, block),
    `${custom}\n\n${block}`
  );

  const calls = [];
  window.electronAPI.processLocalReasoning = async (...args) => {
    calls.push(args);
    return { success: true, text: "Fix the build." };
  };
  const text = "fix the build";
  await service.processText(text, "qwen3.5-2b-q4_k_m", "Agent", {
    provider: "local",
    inferenceScope: "dictationCleanup",
  });
  await service.processText(text, "qwen3.5-2b-q4_k_m", "Agent", {
    provider: "local",
    inferenceScope: "dictationCleanup",
    modeInstruction: block,
  });

  const [plain, withMode] = calls;
  assert.equal(
    plain[0],
    "<transcript>\nfix the build\n</transcript>\n\nOutput only the cleaned transcript."
  );
  assert.doesNotMatch(plain[3].systemPrompt, /ADDITION FOR THIS DICTATION/);
  assert.equal(
    withMode[0],
    "<transcript>\nfix the build\n</transcript>\n\nOutput the cleaned transcript followed by the added instruction, as one paragraph."
  );
  assert.equal(withMode[3].systemPrompt, `${plain[3].systemPrompt}\n\n${block}`);
});
