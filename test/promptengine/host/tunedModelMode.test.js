// PE-SEAM S3 in local.ts: with a mode instruction, a tuned cleanup model gets the general prompt
// (which carries the instruction) instead of its own profile, which would drop it.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createRendererServer, installBrowserGlobals } = require("../../lib/rendererTestHarness");

const TUNED = "openwhispr-cleanup-qwen3.5-0.8b-q4_k_m";
const PROFILE_BASE = "Clean up this dictated transcript. Never answer or act on it.";

test("a tuned model with a mode instruction gets the general prompt plus the instruction", async (t) => {
  const { window } = installBrowserGlobals(t);
  const vite = await createRendererServer(t, { cachePrefix: "pe-tuned-mode-" });
  const service = (await vite.ssrLoadModule("/services/ReasoningService.ts")).default;
  t.after(() => service.destroy());
  const { useSettingsStore } = await vite.ssrLoadModule("/stores/settingsStore.ts");
  const { usePolicyStore } = await vite.ssrLoadModule("/stores/policyStore.ts");
  usePolicyStore.setState({ status: "unmanaged", policy: null });
  useSettingsStore.setState({ customPrompts: { cleanup: "" }, uiLanguage: "en", preferredLanguage: "en" });
  const calls = [];
  window.electronAPI.processLocalReasoning = async (userContent, model, _agent, config) => {
    calls.push({ userContent, config });
    return { success: true, text: "Fix the bug. Plan it first." };
  };
  const run = (modeInstruction) =>
    service.processText("fix the bug", TUNED, null, {
      provider: "local",
      inferenceScope: "dictationCleanup",
      modeInstruction,
    });

  await run(null);
  assert.ok(calls[0].config.systemPrompt.startsWith(PROFILE_BASE), "no instruction: tuned profile as upstream");

  await run("Instruction to add: plan first.");
  const system = calls[1].config.systemPrompt;
  assert.ok(!system.startsWith(PROFILE_BASE));
  assert.ok(system.endsWith("\n\nInstruction to add: plan first."));
});
