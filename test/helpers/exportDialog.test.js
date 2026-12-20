const { withDevicePolicy } = require("./harness/devicePolicy");
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const handlersModulePath = require.resolve("../../src/helpers/ipcHandlers");
const originalLoad = Module._load;
const handlers = new Map();
let saveDialogOptions;
let saveDialogResult;
let note;

const electronStub = {
  app: {
    getPath: () => "/tmp",
    getName: () => "test",
    getVersion: () => "0.0.0",
    isPackaged: false,
    on: () => {},
    requestSingleInstanceLock: () => true,
  },
  ipcMain: {
    handle: (channel, handler) => handlers.set(channel, handler),
    on: () => {},
    removeHandler: () => {},
  },
  net: { fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) },
  BrowserWindow: class BrowserWindow {
    static getAllWindows() {
      return [];
    }

    static fromWebContents() {
      return null;
    }
  },
  shell: {},
  dialog: {
    showSaveDialog: async (options) => {
      saveDialogOptions = options;
      return saveDialogResult;
    },
  },
  screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 0, height: 0 } }) },
  systemPreferences: { getMediaAccessStatus: () => "granted" },
  session: { fromPartition: () => ({}) },
  clipboard: {},
  nativeImage: {},
  globalShortcut: {},
  utilityProcess: {},
  MessageChannelMain: class {},
};

Module._load = function loadWithMocks(request, parent, isMain) {
  if (request === "electron") return electronStub;
  if (
    parent?.filename === handlersModulePath &&
    request !== "./transcriptFormatter" &&
    (request.startsWith("./") || request.startsWith("../"))
  ) {
    return anything();
  }
  return originalLoad.call(this, request, parent, isMain);
};

function anything() {
  return new Proxy(function () {}, {
    get: (_target, property) => {
      if (property === Symbol.toPrimitive || property === "toString") return () => "";
      if (property === "then") return undefined;
      return anything();
    },
    apply: () => anything(),
  });
}

test.before(() => {
  delete require.cache[handlersModulePath];
  const IPCHandlers = require(handlersModulePath);
  const target = {
    databaseManager: {
      getNote: () => note,
    },
    _buildSpeakerMappings: () => ({}),
  };
  IPCHandlers.prototype.setupHandlers.call(
    withDevicePolicy(
      new Proxy(target, {
        get: (value, property) => (property in value ? value[property] : anything()),
      })
    )
  );
});

test.beforeEach(() => {
  saveDialogOptions = undefined;
  saveDialogResult = { canceled: true, filePath: "" };
  note = {
    id: 1,
    title: "Team sync",
    transcript: JSON.stringify([{ text: "Hello", start: 0, end: 1 }]),
  };
});

test.after(() => {
  Module._load = originalLoad;
});

test("Markdown transcript export limits the save dialog to Markdown files", async () => {
  const result = await handlers.get("export-transcript")({}, 1, "md");

  assert.deepEqual(saveDialogOptions, {
    defaultPath: "Team sync.md",
    filters: [{ name: "Markdown", extensions: ["md"] }],
  });
  assert.deepEqual(result, { success: false });
});

for (const [description, options, speaker] of [
  ["a padded label", { recorderLabel: "  Ada Lovelace  " }, "Ada Lovelace"],
  ["a blank label", { recorderLabel: "   " }, "You"],
  ["a non-string label", { recorderLabel: 42 }, "You"],
  ["no label", undefined, "You"],
]) {
  test(`transcript export with ${description} names the recorder ${speaker}`, async (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "openwhispr-transcript-export-"));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const filePath = path.join(directory, "transcript.txt");
    note.transcript = JSON.stringify([
      { source: "mic", speaker: "you", timestamp: 0, text: "Morning." },
    ]);
    saveDialogResult = { canceled: false, filePath };

    const result = await handlers.get("export-transcript")({}, 1, "txt", options);

    assert.deepEqual(result, { success: true });
    assert.ok(fs.readFileSync(filePath, "utf8").includes(`[00:00:00] ${speaker}:\nMorning.`));
  });
}
