const test = require("node:test");
const assert = require("node:assert/strict");
const { createRendererServer, installBrowserGlobals } = require("../lib/rendererTestHarness");

async function startSettings(
  t,
  { initialStorage = {}, syncNotificationPreferences = async () => {}, storageListeners = [] }
) {
  const { storage } = installBrowserGlobals(t, {
    initialStorage: { customDictionary: '["OpenWhispr"]', ...initialStorage },
    window: {
      addEventListener(type, listener) {
        if (type === "storage") storageListeners.push(listener);
      },
      electronAPI: {
        getOpenAIKey: async () => "",
        setDictionary: async () => {},
        syncNotificationPreferences,
      },
    },
  });
  const vite = await createRendererServer(t, {
    cachePrefix: "openwhispr-notification-preferences-test-",
  });
  const { initializeSettings, useSettingsStore } = await vite.ssrLoadModule(
    "/stores/settingsStore.ts"
  );
  try {
    await initializeSettings();
  } finally {
    const { default: i18n } = await vite.ssrLoadModule("/i18n.ts");
    await i18n.changeLanguage("en");
  }
  return { storage, useSettingsStore };
}

test("startup syncs the full saved notification snapshot once", async (t) => {
  const snapshots = [];
  await startSettings(t, {
    initialStorage: {
      notificationsEnabled: "false",
    },
    syncNotificationPreferences: async (prefs) => {
      snapshots.push(prefs);
    },
  });
  assert.deepEqual(snapshots, [{ notificationsEnabled: false }]);
});

test("a changed preference is sent by the window that changed it, not by one mirroring it", async (t) => {
  const storageListeners = [];
  const sent = [];
  const { storage, useSettingsStore } = await startSettings(t, {
    storageListeners,
    syncNotificationPreferences: async (prefs) => {
      sent.push(prefs);
    },
  });
  sent.length = 0;
  const state = useSettingsStore.getState();
  state.setNotificationsEnabled(false);
  assert.deepEqual(sent, [{ notificationsEnabled: false }]);

  storageListeners.forEach((listener) =>
    listener({ key: "notificationsEnabled", newValue: "true", storageArea: storage })
  );
  assert.equal(useSettingsStore.getState().notificationsEnabled, true);
  assert.equal(sent.length, 1);
});
