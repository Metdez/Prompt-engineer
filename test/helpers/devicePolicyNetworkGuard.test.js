const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const Module = require("node:module");

function fakeSession(name) {
  const handlers = {};
  return {
    name,
    handlers,
    webRequest: {
      onBeforeRequest: (filter, handler) => {
        handlers.request = handler === undefined ? null : handler;
      },
      onHeadersReceived: (filter, handler) => {
        handlers.headers = handler === undefined ? null : handler;
      },
    },
  };
}

const partitions = new Map();
const session = {
  defaultSession: fakeSession("default"),
  fromPartition: (name) => {
    if (!partitions.has(name)) partitions.set(name, fakeSession(name));
    return partitions.get(name);
  },
};
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "electron") return { session, net: {}, app: { getPath: () => "" } };
  return originalLoad.call(this, request, parent, isMain);
};
const {
  devicePolicyNetworkAllowed,
  installManagedNetworkGuard,
} = require("../../src/helpers/devicePolicyNetwork");
// The guard asks it for the asset session when installed.
require("../../src/helpers/downloadUtils");
Module._load = originalLoad;

const decide = (target, kind, url) =>
  new Promise((resolve) => target.handlers[kind]({ url }, ({ cancel }) => resolve(cancel)));

test("the guard covers the default, update and later sessions", async () => {
  const app = new EventEmitter();
  const allowed = new Set(["https://allowed.example/"]);
  const remove = installManagedNetworkGuard({ app, session, isAllowed: (url) => allowed.has(url) });

  for (const kind of ["request", "headers"]) {
    assert.equal(await decide(session.defaultSession, kind, "https://allowed.example/"), false);
    assert.equal(await decide(session.defaultSession, kind, "https://blocked.example/"), true);
  }
  const later = fakeSession("later");
  app.emit("session-created", later);
  assert.equal(await decide(later, "request", "https://blocked.example/"), true);

  // The updater session follows the product rule like any other.
  const updates = session.fromPartition("electron-updater");
  assert.equal(await decide(updates, "request", "https://allowed.example/"), false);
  assert.equal(await decide(updates, "request", "https://blocked.example/"), true);

  remove();
  assert.equal(session.defaultSession.handlers.request, null);
  assert.equal(later.handlers.headers, null);
  app.emit("session-created", fakeSession("after"));
  assert.equal(app.listenerCount("session-created"), 0);
});

test("model downloads reach only Hugging Face, GitHub release assets and loopback", async () => {
  const app = new EventEmitter();
  const remove = installManagedNetworkGuard({ app, session, isAllowed: () => false });
  const assets = session.fromPartition("local-model-assets");
  const allowed = [
    "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin",
    "https://cdn-lfs.huggingface.co/repos/ab/cd/file",
    "https://cas-bridge.xethub.hf.co/xet-bridge-us/file",
    "https://github.com/ggml-org/llama.cpp/releases/download/b12110/llama.zip",
    "https://objects.githubusercontent.com/github-production-release-asset/1",
    "https://release-assets.githubusercontent.com/github-production-release-asset/1",
    "https://api.github.com/repos/ggml-org/llama.cpp/releases/tags/b12110",
    "http://127.0.0.1:8080/health",
  ];
  const blocked = [
    "https://raw.githubusercontent.com/OpenWhispr/openwhispr/model-registry-published/v2/manifest.json",
    "https://api.github.com/user",
    "https://api.openwhispr.com/v1/x",
    "https://evilhuggingface.co/file",
    "http://huggingface.co/file",
  ];
  try {
    for (const url of allowed) assert.equal(await decide(assets, "request", url), false, url);
    for (const url of blocked) assert.equal(await decide(assets, "headers", url), true, url);
  } finally {
    remove();
  }
});

test("the update notice session reaches only its releases list", async () => {
  const { RELEASES_URL } = require("../../src/helpers/updateNotice");
  const app = new EventEmitter();
  const remove = installManagedNetworkGuard({ app, session, isAllowed: () => false });
  const notice = session.fromPartition("update-notice");
  try {
    for (const kind of ["request", "headers"]) {
      assert.equal(await decide(notice, kind, RELEASES_URL), false);
      assert.equal(
        await decide(notice, kind, "https://api.github.com/repos/Metdez/Prompt-engineer/issues"),
        true
      );
      assert.equal(await decide(notice, kind, "https://api.github.com/user"), true);
    }
    // Nowhere else gains that URL.
    assert.equal(await decide(session.defaultSession, "request", RELEASES_URL), true);
  } finally {
    remove();
  }
});

test("the guard permits /api/desktop-signin/token on control origins during required sign-in", async () => {
  const app = new EventEmitter();
  const snapshot = {
    deviceReady: true,
    deviceManaged: true,
    success: false,
    status: "error",
    code: "POLICY_WORKSPACE_MISMATCH",
  };
  const origins = ["https://auth.example"];
  const remove = installManagedNetworkGuard({
    app,
    session,
    isAllowed: (url) => devicePolicyNetworkAllowed(snapshot, url, origins, "/tenant/api/auth"),
  });

  try {
    assert.equal(
      await decide(
        session.defaultSession,
        "request",
        "https://auth.example/api/desktop-signin/token"
      ),
      false
    );
    assert.equal(
      await decide(
        session.defaultSession,
        "request",
        "https://auth.example/tenant/api/desktop-signin/token"
      ),
      false
    );
    assert.equal(
      await decide(
        session.defaultSession,
        "request",
        "https://auth.example/tenant/api/desktop-signin/google"
      ),
      true
    );
    assert.equal(
      await decide(
        session.defaultSession,
        "request",
        "https://other.example/api/desktop-signin/token"
      ),
      true
    );
  } finally {
    remove();
  }
});
