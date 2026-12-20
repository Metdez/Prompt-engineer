const test = require("node:test");
const assert = require("node:assert/strict");
const { installBrowserGlobals } = require("../lib/rendererTestHarness");

const loadRuntime = () => import("../../src/utils/snippetRuntimeContext.ts");
const loadProfile = () => import("../../src/lib/offlineAccountProfile.ts");
const loadPolicy = () => import("../../src/stores/policyStore.ts");

test("expandSnippetsWithRuntimeContext skips clipboard IPC when unmatched or unused", async (t) => {
  let clipboardReads = 0;
  installBrowserGlobals(t, {
    window: {
      electronAPI: {
        readClipboard: async () => {
          clipboardReads += 1;
          return "https://example.com";
        },
      },
    },
  });

  const { expandSnippetsWithRuntimeContext } = await loadRuntime();
  const snippets = [
    { trigger: "share link", replacement: "Check this out: {{clipboard}}" },
    { trigger: "stamp", replacement: "Date: {{date_iso}}" },
  ];

  assert.equal(
    await expandSnippetsWithRuntimeContext("hello world", snippets, "en-US"),
    "hello world"
  );
  assert.match(
    await expandSnippetsWithRuntimeContext("stamp", snippets, "en-US"),
    /^Date: \d{4}-\d{2}-\d{2}$/
  );
  assert.equal(clipboardReads, 0, "readClipboard is only called when a matched snippet needs it");
});

test("expandSnippetsWithRuntimeContext fills the clipboard variable", async (t) => {
  installBrowserGlobals(t, {
    window: {
      electronAPI: {
        readClipboard: async () => "https://example.com/pull/1",
      },
    },
  });

  const { expandSnippetsWithRuntimeContext } = await loadRuntime();
  const snippets = [{ trigger: "share pr", replacement: "PR: {{clipboard}}" }];

  assert.equal(
    await expandSnippetsWithRuntimeContext("share pr", snippets, "en-US"),
    "PR: https://example.com/pull/1"
  );
});

test("expandSnippetsWithRuntimeContext does not expose cached profile in localOnly mode", async (t) => {
  installBrowserGlobals(t, {
    window: {
      electronAPI: {
        getActiveAccountScope: async () => ({ accountId: "user-1", authGeneration: 1 }),
      },
    },
  });

  const { writeOfflineAccountProfile, clearOfflineAccountProfile } = await loadProfile();
  const { usePolicyStore } = await loadPolicy();
  const prevLocalOnly = usePolicyStore.getState().localOnly;
  usePolicyStore.setState({ localOnly: true });
  writeOfflineAccountProfile({
    id: "user-1",
    name: "Chad Piha",
    email: "chad@openwhispr.com",
    image: null,
    emailVerified: true,
  });
  t.after(() => {
    usePolicyStore.setState({ localOnly: prevLocalOnly });
    clearOfflineAccountProfile();
  });

  const { expandSnippetsWithRuntimeContext } = await loadRuntime();
  const snippets = [{ trigger: "sig", replacement: "Best, {{first_name}}" }];
  assert.equal(
    await expandSnippetsWithRuntimeContext("sig", snippets, "en-US"),
    "Best, {{first_name}}"
  );
});
