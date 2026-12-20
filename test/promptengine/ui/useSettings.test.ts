import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  readLibrary,
  readSettings,
} from "../../../src/promptengine/ui/useSettings.ts";

test("missing, unreadable or other-version data gives the defaults", () => {
  for (const raw of [null, "", "not json", "[]", '{"version":2,"enabled":false}']) {
    assert.deepEqual(readSettings(raw), DEFAULT_SETTINGS, String(raw));
  }
  assert.equal(DEFAULT_SETTINGS.sensitivity, 0.6);
  assert.equal(DEFAULT_SETTINGS.gestureMap.Victory, "swarm");
});

test("a stored v1 object keeps good fields and repairs bad ones one by one", () => {
  const s = readSettings(
    JSON.stringify({
      version: 1,
      enabled: false,
      sensitivity: 7,
      cameraEnabled: "yes",
      llmRewrite: false,
      camDeviceId: "cam-1",
      snippets: { swarm: "Go wide.", review_it: 3 },
      gestureMap: "nope",
      disabled: ["grill_me", null],
    })
  );
  assert.deepEqual(s, {
    version: 1,
    enabled: false,
    sensitivity: 1,
    cameraEnabled: true,
    camDeviceId: "cam-1",
    llmRewrite: false,
    snippets: { swarm: "Go wide." },
    gestureMap: DEFAULT_SETTINGS.gestureMap,
    disabled: ["grill_me"],
  });
  assert.equal(readSettings('{"version":1,"sensitivity":-1}').sensitivity, 0);
  assert.equal(readSettings('{"version":1,"sensitivity":null}').sensitivity, 0.6);
});

test("defaults are fresh copies, so editing one never edits the defaults", () => {
  readSettings(null).gestureMap.Victory = "review_it";
  assert.equal(DEFAULT_SETTINGS.gestureMap.Victory, "swarm");
});

test("the gesture library goes through the untrusted-file parser", () => {
  assert.deepEqual(readLibrary(null), []);
  assert.deepEqual(
    readLibrary('{"version":1,"templates":[{"id":"bad","label":"x","vectors":[[1]]}]}'),
    []
  );
  const v = Array(42).fill(0.1);
  assert.deepEqual(
    readLibrary(
      JSON.stringify({ version: 1, templates: [{ id: "gesture:ok", label: "OK", vectors: [v] }] })
    ),
    [{ id: "gesture:ok", label: "OK", vectors: [v] }]
  );
});
