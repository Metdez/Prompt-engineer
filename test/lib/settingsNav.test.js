const assert = require("node:assert/strict");
const test = require("node:test");

const load = () => import("../../src/lib/settingsNav.ts");

const ids = (nav, group) => nav.filter((entry) => !group || entry.group === group).map((e) => e.id);

test("every settings page is listed once, in order, with no account or workspace pages", async () => {
  const { SETTINGS_NAV } = await load();

  assert.deepEqual(ids(SETTINGS_NAV, "account"), [
    "general",
    "toneStyle",
    "hotkeys",
    "promptEngine",
  ]);
  assert.deepEqual(ids(SETTINGS_NAV, "aiModels"), ["speechToText", "llms"]);
  assert.deepEqual(ids(SETTINGS_NAV, "system"), ["privacyData", "system"]);
});

test("legacy AI aliases still resolve, and removed or unknown pages open General", async () => {
  const { resolveSettingsSection, LEGACY_SUB_TAB } = await load();

  assert.equal(resolveSettingsSection("agentMode"), "llms");
  assert.equal(resolveSettingsSection("transcription"), "speechToText");
  assert.equal(resolveSettingsSection("permissions"), "privacyData");
  assert.equal(resolveSettingsSection("promptEngine"), "promptEngine");
  for (const gone of [
    "account",
    "plansBilling",
    "workspaceGeneral",
    "help",
    "support",
    undefined,
  ]) {
    assert.equal(resolveSettingsSection(gone), "general");
  }
  assert.equal(LEGACY_SUB_TAB.agentMode, "chatIntelligence");
});

test("a meeting's refusal opens Speech-to-Text on its Note Recording tab", async () => {
  const nav = await load();
  const { isProviderSettingsTarget } = await import("../../src/helpers/providerHttpErrors.js");

  assert.equal(isProviderSettingsTarget("noteRecording"), true);
  assert.equal(nav.SECTION_ALIASES.noteRecording, "speechToText");
  assert.equal(nav.LEGACY_SUB_TAB.noteRecording, "noteRecording");
});

test("dictationCleanup opens LLMs on its Dictation Cleanup tab", async () => {
  const nav = await load();
  const { isProviderSettingsTarget } = await import("../../src/helpers/providerHttpErrors.js");

  assert.equal(isProviderSettingsTarget("dictationCleanup"), true);
  assert.equal(nav.SECTION_ALIASES.dictationCleanup, "llms");
  assert.equal(nav.LEGACY_SUB_TAB.dictationCleanup, "dictationCleanup");
});
