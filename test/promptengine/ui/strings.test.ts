// UI copy names the mode only: no word that names or implies a person's state, in any language
// file's English source; and every key the UI builds at runtime exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MODES } from "../../../src/promptengine/contracts.ts";
import { stateTerms } from "../../../src/promptengine/prompt/lexicon.ts";
import { SNIPPET_DEFAULTS } from "../../../src/promptengine/prompt/snippets.ts";

const root = path.join(import.meta.dirname, "../../..");
const read = (lang: string) =>
  JSON.parse(fs.readFileSync(path.join(root, `src/locales/${lang}/translation.json`), "utf8"));
const en = read("en");
const flat = (o: Record<string, unknown>, p = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === "string"
      ? [[p + k, v] as [string, string]]
      : flat(v as Record<string, unknown>, `${p}${k}.`)
  );
const strings = [
  ...flat(en.promptEngine, "promptEngine."),
  ...flat(en.settingsModal.sections.promptEngine),
];

// The pasted-text lexicon also bans words the settings must use to describe the feature itself.
const UI_ALLOWED = new Set([
  "camera",
  "gesture",
  "gestures",
  "mode",
  "modes",
  "signal",
  "signals",
  "voice",
]);

test("no UI string names or implies a person's state", () => {
  const found = strings.flatMap(([k, v]) =>
    stateTerms(v)
      .filter((w) => !UI_ALLOWED.has(w))
      .map((w) => `${k}: ${w}`)
  );
  assert.deepEqual(found, []);
});

test("the lexicon check bites", () => {
  assert.deepEqual(
    stateTerms("You seem frustrated")
      .filter((w) => !UI_ALLOWED.has(w))
      .sort(),
    ["frustrated", "you seem"]
  );
});

test("every key the UI builds from data exists in en", () => {
  const has = (key: string) => typeof key.split(".").reduce<any>((o, k) => o?.[k], en) === "string";
  const keys = [
    ...MODES.flatMap(({ id }) => [
      `promptEngine.modes.${id}.label`,
      `promptEngine.modes.${id}.description`,
    ]),
    ...Object.entries(SNIPPET_DEFAULTS)
      .filter(([, s]) => s.kind === "library")
      .map(([id]) => `promptEngine.snippets.${id}`),
    ...["llm", "snippet", "passthrough"].map((v) => `promptEngine.via.${v}`),
    ...["fewer", "balanced", "more"].flatMap((z) => [
      `promptEngine.sensitivity.zone.${z}`,
      `promptEngine.sensitivity.hint.${z}`,
    ]),
    ...["rest", "pose"].map((s) => `promptEngine.teach.${s}Instruction`),
    "promptEngine.settings.addMode",
    "promptEngine.editor.newTitle",
    "promptEngine.editor.newHelp",
    ...["skillsGroup", "newSkill", "skillName", "skillText", "skillTextPlaceholder"].map(
      (k) => `promptEngine.teach.${k}`
    ),
    ...[
      "frames",
      "still",
      "sameHand",
      "inFrame",
      "closer",
      "identical",
      "vary",
      "similar",
      "retry",
    ].map((h) => `promptEngine.teach.hint.${h}`),
    "promptEngine.cameraPreview",
    ...["Victory", "Thumb_Up", "Open_Palm", "Thumb_Down", "l", "ok", "call_me", "hand", "signals"].map(
      (d) => `promptEngine.detected.${d}`
    ),
    "settingsModal.sections.promptEngine.label",
    "settingsModal.sections.promptEngine.description",
  ];
  assert.deepEqual(
    keys.filter((k) => !has(k)),
    []
  );
});

test("the privacy line is the agreed wording", () => {
  assert.equal(
    en.promptEngine.settings.privacy,
    "Camera is on only while you record. Nothing visual is saved."
  );
});
