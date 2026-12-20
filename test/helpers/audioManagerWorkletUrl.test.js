const test = require("node:test");
const assert = require("node:assert/strict");
const { loadAudioManager } = require("./harness/audioManager");

// The PCM worklet URL is one module-wide blob shared by every AudioManager and
// voice-draft stream. A manager cleaned up when its React owner re-runs its
// effect (a dependency change, or a hot reload in dev) must not revoke it: the
// next manager would get the same dead URL, addModule would throw "Unable to
// load a worklet's module." and the live transcript would never open.
test("cleanup leaves the shared PCM worklet URL loadable for the next manager", async (t) => {
  const { AudioManager } = await loadAudioManager(t, {
    cachePrefix: "openwhispr-worklet-url-test-",
    settingsKey: "__workletUrlSettings",
  });
  const revoked = [];
  const originalRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
    return originalRevoke.call(URL, url);
  };
  t.after(() => {
    URL.revokeObjectURL = originalRevoke;
  });

  const first = new AudioManager();
  const url = first.getWorkletBlobUrl();
  first.cleanup();

  const second = new AudioManager();
  try {
    assert.equal(second.getWorkletBlobUrl(), url, "the module cache hands out the same URL");
    assert.ok(!revoked.includes(url), "so cleanup must not revoke it");
  } finally {
    second.cleanup();
  }
});
