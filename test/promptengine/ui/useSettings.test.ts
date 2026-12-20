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

test("custom skill names persist; anything that is not a named skill: entry is dropped", () => {
  const s = readSettings(
    JSON.stringify({
      version: 1,
      skills: { "skill:ship_it": "Ship it", swarm: "Hijack", "skill:empty": "", "skill:n": 3 },
      snippets: { "skill:ship_it": "Run the release checklist." },
    })
  );
  assert.deepEqual(s.skills, { "skill:ship_it": "Ship it" });
  assert.equal(s.snippets["skill:ship_it"], "Run the release checklist.");
  assert.equal("skills" in readSettings('{"version":1}'), false, "absent stays absent");
});

test("user-created modes persist next to skills, and long multiline texts come back unchanged", () => {
  const long = "a\nb\n\n" + "x".repeat(5000);
  const s = readSettings(
    JSON.stringify({
      version: 1,
      modes: { "mode:deep_dive": "Deep dive", "skill:x": "wrong kind", "mode:blank": " " },
      skills: { "skill:ship_it": "Ship it" },
      snippets: { "mode:deep_dive": long, "skill:ship_it": "Ship." },
    })
  );
  assert.deepEqual(s.modes, { "mode:deep_dive": "Deep dive" });
  assert.deepEqual(s.skills, { "skill:ship_it": "Ship it" });
  assert.equal(s.snippets["mode:deep_dive"], long);
});
