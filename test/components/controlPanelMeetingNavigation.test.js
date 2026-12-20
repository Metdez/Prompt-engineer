const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { createRoot } = require("react-dom/client");
const {
  createRendererServer,
  installBrowserGlobals,
  installHostDom,
} = require("../lib/rendererTestHarness");

// The real ControlPanel, so its wiring (main's pending navigation to the recording
// request, the New chat menu) is what's under test; everything it renders around that is a stub.
const NULL_COMPONENT = "export default () => null;";
const MOCKS = {
  "/hooks/useCreateNote": `
    export const useCreateNote = (canAutoStart) => {
      globalThis.__createNoteCheck = canAutoStart;
      return { createNote() {}, createNoteIn() {} };
    };
    export const startRecordingForNote = async (note, _recorderName, startSource, canAutoStart) => {
      if (canAutoStart && !canAutoStart()) return false;
      globalThis.__starts.push([note.id, startSource]);
      return true;
    };`,
  "/ui/useToast": `
    const toast = () => "1";
    export const useToast = () => ({ toast, dismiss() {} });
  `,
  "/useAuth": `
    export const useAuth = () => ({ isLoaded: true, isSignedIn: true, user: null });`,
  "/hooks/useSignOut": "export const useSignOut = () => ({ signOut() {} });",
  "/hooks/useHotkey": `export const useHotkey = () => ({ hotkey: "F8" });`,
  "/hooks/useUpdater": `
    export const useUpdater = () => ({
      status: {},
      info: null,
      downloadProgress: 0,
      isChecking: false,
      isDownloading: false,
      isInstalling: false,
      check() {},
      download() {},
      install() {},
    });`,
  "/hooks/useUsage": "export const useUsage = () => null;",
  "/hooks/useJoinableWorkspaces":
    "export const useJoinableWorkspaces = () => ({ joinable: [], allJoinable: [], actionableCount: 0, pending: false, dismiss() {}, closePrompt() {}, markRequested() {}, removeEntry() {}, reload() {} });",
  "/hooks/useSignInCloudNudge": "export const useSignInCloudNudge = () => {};",
  "/services/SyncService.js":
    "export const syncService = { setNoteOpen() {}, start() {}, stop() {} };",
  "./UpgradePrompt": NULL_COMPONENT,
  "./PostMigrationOnboarding": NULL_COMPONENT,
  "./RequiredModelsBanner": "export const RequiredModelsBanner = () => null;",
  "./GpuAccelerationBanner": "export const GpuAccelerationBanner = () => null;",
  "./ControlPanelSidebar": NULL_COMPONENT,
  "./ControlPanelTopBar": "export default (props) => props.actions ?? null;",
  "./HistoryView": NULL_COMPONENT,
  "./MeetingRecordingMount": NULL_COMPONENT,
  "./notes/MeetingRecordingPill": NULL_COMPONENT,
  "./chat/ChatView": NULL_COMPONENT,
  "./ProfileMenu": NULL_COMPONENT,
  "./notes/AssistantNoteUndoListener": NULL_COMPONENT,
  "./notes/SpaceSyncToastListener": NULL_COMPONENT,
  "./SharedDictionaryArrivalToastListener": NULL_COMPONENT,
  "./AcceptInvitationModal": NULL_COMPONENT,
  "./JoinYourTeamModal": NULL_COMPONENT,
};

const NOTE = { id: 9, space_id: 1, folder_id: null, title: "Standup", note_type: "meeting" };

function electronApi(navigation, calls) {
  const known = {
    getPlatform: () => "darwin",
    getPendingMeetingNoteNavigation: async () => navigation,
    confirmMeetingNoteNavigation: async () => ({ success: true, value: NOTE }),
    meetingNoteOpenedWithoutRecording: async (id) => calls.noteOnly.push(id),
    meetingNoteClosed: async (id) => calls.closed.push(id),
    restoreFromMeetingMode: async () => calls.restore.push(true),
    getSpaces: async () => [{ id: 1, kind: "private" }],
    getFolders: async () => [],
    getFolderNoteCounts: async () => [],
    getNotes: async () => [],
    getContainerNotes: async () => [],
    getNote: async () => NOTE,
    getTranscriptions: async () => [],
  };
  return new Proxy(known, {
    get: (target, name) =>
      target[name] ?? (String(name).startsWith("on") ? () => () => {} : async () => undefined),
  });
}

async function mount(
  t,
  navigation,
  transcriptionStart,
  features = {},
  apiOverrides = {},
  mockModules = {}
) {
  let root;
  const unmount = async () => {
    const mounted = root;
    root = null;
    await React.act(async () => mounted.unmount());
  };
  t.after(async () => {
    if (root) await unmount();
    delete globalThis.__starts;
    delete globalThis.__createNoteCheck;
  });
  const calls = { noteOnly: [], restore: [], closed: [], unmount, vite: null };
  globalThis.__starts = [];
  installBrowserGlobals(t, {
    window: {
      electronAPI: Object.assign(electronApi(navigation, calls), apiOverrides),
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id),
    },
  });
  const container = installHostDom(t);
  const vite = await createRendererServer(t, {
    cachePrefix: "control-panel-meeting-navigation-",
    mockModules: { ...MOCKS, ...mockModules },
  });
  calls.vite = vite;
  const { usePolicyStore } = await vite.ssrLoadModule("/stores/policyStore.ts");
  usePolicyStore.setState({
    status: "managed",
    appVersion: "1.11.1",
    policy: {
      version: 1,
      transcription: { allowedModes: ["openwhispr", "local"], allowedByokProviders: [] },
      llm: { allowedModes: ["openwhispr"], allowedByokProviders: [] },
      features,
      meetings: { transcriptionStart },
      sharing: { externalLinkSharing: "allowed" },
      dataRetention: {
        audioRetentionMaxDays: null,
        localHistoryMode: "user_choice",
        cloudBackupAllowed: true,
      },
      minAppVersion: null,
    },
  });
  const { SettingsHost } = await vite.ssrLoadModule("/components/SettingsHost.tsx");
  const { default: ControlPanel } = await vite.ssrLoadModule("/components/ControlPanel.tsx");
  let settingsNavigation = null;
  root = createRoot(container);
  await React.act(async () =>
    root.render(
      React.createElement(SettingsHost, null, (navigation) => {
        settingsNavigation = navigation;
        return React.createElement(ControlPanel, { settingsNavigation: navigation });
      })
    )
  );
  calls.settingsNavigation = settingsNavigation;
  return calls;
}

// The drain loads the lazy editor and confirms the note over IPC before it settles.
async function until(condition) {
  for (let attempt = 0; attempt < 500 && !condition(); attempt += 1) {
    await React.act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  }
  assert.ok(condition(), "timed out waiting for the meeting navigation to settle");
}

test("a navigation the panel unmounted before reading closes its session", async (t) => {
  const pending = Promise.withResolvers();
  const calls = await mount(t, pending.promise, "manual");
  await calls.unmount();
  pending.resolve({
    noteId: 9,
    folderId: null,
    event: null,
    trigger: "calendar-join",
    noteSessionId: "session",
  });
  await new Promise(setImmediate);
  assert.deepEqual(calls.closed, ["session"], "main already gave this navigation away");
});

test("History retry cleans Sarvam's English output and translates it back to a Hindi target", async (t) => {
  let provider = "sarvam";
  let routeKind = null;
  let duringRetry = () => {};
  const calls = [];
  const updates = [];
  let rawText = "Good morning.";
  globalThis.__retryReason = async (text, model, _agent, config) => {
    calls.push([model, config.language]);
    if (model !== "translation-model") return text;
    return config.language === "ja" ? "会議の資料です。" : "सुप्रभात।";
  };
  t.after(() => {
    delete globalThis.__historyRetry;
    delete globalThis.__retryReason;
  });
  const { vite } = await mount(
    t,
    null,
    "automatic",
    {},
    {
      getDatabaseAccountScope: async () => ({ visibleAccountId: null }),
      retryTranscription: async (_id, settings) => {
        duringRetry(settings);
        return {
          success: true,
          transcription: { id: 1, text: rawText, provider, route_kind: routeKind },
        };
      },
      updateTranscriptionText: async (id, text) => {
        updates.push(text);
        return { success: true, transcription: { id, text, provider, route_kind: routeKind } };
      },
    },
    {
      "./HistoryView":
        "export default (props) => { globalThis.__historyRetry = props.onRetryTranscription; return null; };",
      "/services/ReasoningService":
        "export default { processText: (...args) => globalThis.__retryReason(...args) };",
    }
  );
  globalThis.window.location = { search: "" };
  const { usePolicyStore } = await vite.ssrLoadModule("/stores/policyStore.ts");
  const { useSettingsStore } = await vite.ssrLoadModule("/stores/settingsStore.ts");
  await React.act(async () => {
    usePolicyStore.setState({ status: "unmanaged", policy: null });
    useSettingsStore.setState({
      transcriptionMode: "providers",
      cloudTranscriptionMode: "byok",
      useLocalWhisper: false,
      cloudTranscriptionProvider: "sarvam",
      sarvamMode: "translate",
      preferredLanguage: "ja",
      useCleanupModel: true,
      cleanupMode: "providers",
      cleanupProvider: "openai",
      cleanupModel: "cleanup-model",
      useDictationTranslation: true,
      translationMode: "providers",
      translationProvider: "openai",
      translationModel: "translation-model",
      translationTargetLanguage: "hi",
      translationSourceLanguage: "hi",
    });
  });
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(calls.splice(0), [["cleanup-model", "en"]]);
  routeKind = "translation";
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(calls.splice(0), [
    ["cleanup-model", "en"],
    ["translation-model", "hi"],
  ]);
  provider = "local";
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(calls.splice(0), [["cleanup-model", "hi"]]);
  await React.act(async () => {
    useSettingsStore.setState({
      useDictationTranslation: false,
      translationSourceLanguage: "auto",
    });
  });
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(calls.splice(0), [["cleanup-model", "auto"]]);
  routeKind = null;
  duringRetry = (settings) => {
    assert.equal(settings.preferredLanguage, "ja");
    useSettingsStore.setState({ preferredLanguage: "fr" });
  };
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(calls.splice(0), [["cleanup-model", "ja"]]);
  duringRetry = () => {};
  provider = "sarvam";
  rawText = "मेरा नाम राज है।";
  routeKind = "translation";
  await React.act(async () => {
    useSettingsStore.setState({
      sarvamMode: "transcribe",
      useDictationTranslation: true,
      translationSourceLanguage: "ja",
      translationTargetLanguage: "ja",
    });
  });
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(calls.splice(0), [
    ["cleanup-model", "auto"],
    ["translation-model", "ja"],
  ]);
  await React.act(async () => useSettingsStore.setState({ translationTargetLanguage: "zh-CN" }));
  duringRetry = () => useSettingsStore.setState({ translationTargetLanguage: "ja" });
  updates.length = 0;
  await React.act(async () => globalThis.__historyRetry(1));
  assert.deepEqual(updates, ["会議の資料です。"]);
});

test("the switcher's Join a workspace dialog closes for good when an invitation link takes over", async (t) => {
  const join = {
    sidebar: null,
    modal: null,
    invitation: null,
    pushToken: null,
    reloads: 0,
    dismissals: 0,
    promptEntries: [],
  };
  globalThis.__joinTest = join;
  t.after(() => delete globalThis.__joinTest);
  await mount(
    t,
    null,
    "automatic",
    {},
    {
      onWorkspaceInvitationToken: (callback) => {
        globalThis.__joinTest.pushToken = callback;
        return () => {};
      },
    },
    {
      "/useAuth": `
        export const useAuth = () => ({
          isLoaded: true,
          isSignedIn: true,
          isOfflineAccount: false,
          user: { id: "u1", email: "ada@acme.com", emailVerified: true },
        });`,
      // The real hook empties its list while it is disabled (an invitation link is open).
      "/hooks/useJoinableWorkspaces": `
        const ENTRY = {
          source: "domain", mode: "request", request_state: "none", invitation_id: null,
          workspace_id: "w-eng", workspace_name: "Engineering", workspace_slug: "eng",
          role: "member", member_count: 3, members: [], inviter_name: null, inviter_email: null,
        };
        export const useJoinableWorkspaces = (_userId, enabled) => ({
          joinable: enabled ? globalThis.__joinTest.promptEntries : [],
          allJoinable: enabled ? [ENTRY] : [],
          actionableCount: enabled ? 1 : 0,
          pending: false,
          dismiss() {
            globalThis.__joinTest.dismissals += 1;
            globalThis.__joinTest.promptEntries = [];
          },
          closePrompt() {},
          markRequested() {},
          removeEntry() {},
          reload() { globalThis.__joinTest.reloads += 1; },
        });`,
      "./ControlPanelSidebar": `
        export default function Sidebar(props) {
          globalThis.__joinTest.sidebar = props;
          return null;
        }`,
      "./JoinYourTeamModal": `
        export default function Modal(props) {
          globalThis.__joinTest.modal = props;
          return null;
        }`,
      "./AcceptInvitationModal": `
        export default function Invitation(props) {
          globalThis.__joinTest.invitation = props;
          return null;
        }`,
    }
  );
  await until(() => join.sidebar?.joinableCount === 1 && join.pushToken !== null);

  await React.act(async () => join.sidebar.onOpenJoinWorkspaces());
  assert.equal(join.modal.manual, true);
  assert.equal(join.modal.joinable.length, 1);
  assert.equal(join.reloads, 1, "opening from the switcher reads the list again");

  await React.act(async () => join.pushToken("invite-token"));
  assert.equal(join.invitation.token, "invite-token");
  assert.equal(join.modal.manual, false);

  // The invitation closes and the list comes back: the dialog must not reopen by itself.
  await React.act(async () => join.invitation.onClose());
  assert.equal(join.sidebar.joinableCount, 1);
  assert.equal(join.modal.manual, false);
  assert.deepEqual(join.modal.joinable, []);

  // Close from the dialog itself ends the manual session too, and dismisses any promptable
  // entry that loaded while browsing so the dialog doesn't snap back into auto-prompt mode.
  join.promptEntries = [
    {
      source: "invitation",
      mode: "join",
      request_state: "none",
      invitation_id: "inv-1",
      workspace_id: "w-inv",
      workspace_name: "Invited",
      workspace_slug: "invited",
      role: "member",
      member_count: 2,
      members: [],
      inviter_name: "Grace",
      inviter_email: "grace@acme.com",
    },
  ];
  await React.act(async () => join.sidebar.onOpenJoinWorkspaces());
  assert.equal(join.modal.manual, true);
  await React.act(async () => join.modal.onDismiss());
  assert.equal(join.modal.manual, false);
  assert.equal(join.dismissals, 1);
  assert.deepEqual(join.modal.joinable, []);
});
