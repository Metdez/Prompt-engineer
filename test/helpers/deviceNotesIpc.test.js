const { withDevicePolicy } = require("./harness/devicePolicy");
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

// Registers the real handler closures against a fake `this` (the scaffolding
// from noteUndoIpc.test.js): claiming a device note must reach every window
// like any other note write.
const handlersModulePath = require.resolve("../../src/helpers/ipcHandlers");
const originalLoad = Module._load;
const handlers = new Map();
const sent = [];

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
      return [
        {
          isDestroyed: () => false,
          webContents: {
            send: (channel, data) => {
              if (channel !== "effective-policy-changed") sent.push([channel, data]);
            },
          },
        },
      ];
    }

    static fromWebContents() {
      return null;
    }
  },
  shell: {},
  dialog: {},
  screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 0, height: 0 } }) },
  systemPreferences: { getMediaAccessStatus: () => "granted" },
  session: { fromPartition: () => ({}) },
  clipboard: {},
  nativeImage: {},
  globalShortcut: {},
  utilityProcess: {},
  MessageChannelMain: class {},
};

Module._load = function loadWithElectronStub(request, parent, isMain) {
  if (request === "electron") return electronStub;
  if (parent?.filename === handlersModulePath && request === "./debugLogger") {
    return new Proxy({}, { get: () => () => {} });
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

const MOVED_ROW = { id: 4, title: "Kept on this device" };
const calls = { database: [] };
let activeAccountId = "account-1";
let claimResult;
let deviceNotes;

test.before(() => {
  delete require.cache[handlersModulePath];
  const IPCHandlers = require(handlersModulePath);
  const Ctor = IPCHandlers.default || IPCHandlers;
  const target = {
    databaseManager: {
      get activeAccountId() {
        return activeAccountId;
      },
      getDeviceNotes: () => deviceNotes,
      resolveStandInOwnership: (...args) => {
        calls.database.push(["resolve", args]);
        return claimResult;
      },
    },
  };
  Ctor.prototype.setupHandlers.call(
    withDevicePolicy(
      new Proxy(target, {
        get: (value, property) => (property in value ? value[property] : anything()),
      })
    )
  );
});

test.after(() => {
  Module._load = originalLoad;
});

test.beforeEach(() => {
  sent.length = 0;
  calls.database.length = 0;
  activeAccountId = "account-1";
});

const invoke = async (channel, ...args) => {
  const result = await handlers.get(channel)(null, ...args);
  await new Promise((resolve) => setImmediate(resolve));
  return result;
};

test("db-get-device-notes passes the database result through", async () => {
  deviceNotes = { folders: [{ id: 1, name: "Ideas", noteCount: 2 }], notes: [] };
  assert.equal(await invoke("db-get-device-notes"), deviceNotes);
});

test("db-resolve-stand-in-ownership broadcasts only when claimed", async () => {
  const request = { noteId: 4, cloudId: "cloud-4", owned: true, accountId: "account-1" };
  claimResult = { claimed: false };
  assert.deepEqual(await invoke("db-resolve-stand-in-ownership", request), { claimed: false });
  assert.deepEqual(sent, []);

  claimResult = { claimed: true, note: MOVED_ROW };
  assert.deepEqual(await invoke("db-resolve-stand-in-ownership", request), { claimed: true });
  assert.deepEqual(calls.database.at(-1), ["resolve", [4, "cloud-4", true]]);
  assert.deepEqual(sent, [
    ["note-updated", MOVED_ROW],
    ["device-notes-changed", undefined],
  ]);
});

test("db-resolve-stand-in-ownership keeps a claimed tombstone out of note-updated", async () => {
  const request = { noteId: 4, cloudId: "cloud-4", owned: true, accountId: "account-1" };
  claimResult = { claimed: true, note: { ...MOVED_ROW, deleted_at: "2026-01-02 03:04:05" } };
  await invoke("db-resolve-stand-in-ownership", request);
  assert.deepEqual(sent, [["device-notes-changed", undefined]]);
});

test("db-resolve-stand-in-ownership refuses another account and malformed arguments", async () => {
  const valid = { noteId: 4, cloudId: "cloud-4", owned: true, accountId: "account-1" };
  const other = await invoke("db-resolve-stand-in-ownership", { ...valid, accountId: "account-2" });
  assert.equal(other.code, "ACCOUNT_CHANGED");
  for (const bad of [{ noteId: "4" }, { cloudId: "" }, { owned: "yes" }]) {
    const result = await invoke("db-resolve-stand-in-ownership", { ...valid, ...bad });
    assert.equal(result.code, "invalid_request");
  }
  assert.deepEqual(calls.database, []);
});
