import { test } from "node:test";
import assert from "node:assert/strict";
import { MODES } from "../../../src/promptengine/contracts.ts";
import {
  SNIPPET_DEFAULTS,
  snippetFor,
  setSnippet,
  resetSnippet,
  stateTerms,
} from "../../../src/promptengine/prompt/index.ts";
import { SKILL_BLOCK } from "../../../src/promptengine/prompt/normalize.ts";

// Presets that are one verified skill paste it whole, with no hold added (owner, 2026-12-20; see originals.test.ts).
const PARAPHRASED = Object.entries(SNIPPET_DEFAULTS).filter(([, s]) => !SKILL_BLOCK.test(s.text));

test("every shipped mode and the five library snippets have a default", () => {
  for (const m of MODES) assert.equal(SNIPPET_DEFAULTS[m.id]?.kind, "mode", m.id);
  assert.deepEqual(
    Object.keys(SNIPPET_DEFAULTS).filter((id) => SNIPPET_DEFAULTS[id].kind === "library"),
    ["prove_it", "test_first", "simplify", "diagnose_first", "careful"]
  );
});

test("each paraphrased default records its sources, stays short, and ends with a hold or a confirmation", () => {
  assert.deepEqual(Object.keys(SNIPPET_DEFAULTS).filter((id) => !PARAPHRASED.some(([p]) => p === id)), ["grill_me", "simplify"]);
  for (const [id, s] of PARAPHRASED) {
    assert.ok(s.sources.length > 0 && s.sources.every((u) => u.startsWith("https://")), id);
    assert.ok(s.text.length <= 320, `${id} is ${s.text.length} chars`);
    assert.match(
      s.text,
      /(asking me first|go-ahead\.|irreversible\.|change nothing\.|seen the list\.|overwriting anything\.|any commands\.|before changing anything\.)$/,
      id
    );
    assert.doesNotMatch(s.text, /[\r\n]/, id);
  }
});

test("no paraphrased default names a state word (PRMT-03)", () => {
  for (const [id, s] of PARAPHRASED) assert.deepEqual(stateTerms(s.text), [], id);
});

test("verbatim skills: the lexicon's only hits are grilling's \"stress-test\" and ponytail's \"dev mode\", not a state of the user", () => {
  assert.deepEqual(stateTerms(SNIPPET_DEFAULTS.grill_me.text), ["stress"]);
  assert.equal(SNIPPET_DEFAULTS.grill_me.text.match(/\bstress\b/g)?.length, 1);
  assert.match(SNIPPET_DEFAULTS.grill_me.text, /stress-test their thinking/);
  assert.deepEqual(stateTerms(SNIPPET_DEFAULTS.simplify.text), ["mode"]);
  assert.deepEqual(SNIPPET_DEFAULTS.simplify.text.match(/\bmode\b/gi), ["mode", "mode"]);
  assert.match(SNIPPET_DEFAULTS.simplify.text, /Lazy senior dev mode/);
});

test("an override wins, a blank or default-equal edit is not stored, reset restores the default", () => {
  let o = setSnippet({}, "swarm", "  Go wide.  ");
  assert.deepEqual(o, { swarm: "Go wide." });
  assert.equal(snippetFor("swarm", o), "Go wide.");
  assert.deepEqual(setSnippet(o, "swarm", ""), {});
  assert.deepEqual(setSnippet(o, "swarm", SNIPPET_DEFAULTS.swarm.text), {});
  o = resetSnippet({ swarm: "x", careful: "y" }, "swarm");
  assert.deepEqual(o, { careful: "y" });
  assert.equal(snippetFor("swarm", o), SNIPPET_DEFAULTS.swarm.text);
  assert.equal(snippetFor("careful", o), "y");
});

test("unknown ids and none have no snippet", () => {
  assert.equal(snippetFor("none"), null);
  assert.equal(snippetFor("nope"), null);
  assert.equal(snippetFor(null), null);
});

test("addSkill stores the name and text under a fresh skill: id, and snippetFor returns the text", async () => {
  const { addSkill } = await import("../../../src/promptengine/prompt/snippets.ts");
  const a = addSkill({ skills: {}, snippets: { swarm: "Go wide." } }, "  Ship it! ", " Run the release checklist. ");
  assert.equal(a.id, "skill:ship_it");
  assert.deepEqual(a.skills, { "skill:ship_it": "Ship it!" });
  assert.deepEqual(a.snippets, { swarm: "Go wide.", "skill:ship_it": "Run the release checklist." });
  assert.equal(snippetFor(a.id, a.snippets), "Run the release checklist.");
  // Same name again never overwrites the first skill.
  const b = addSkill(a, "Ship it", "Other text.");
  assert.equal(b.id, "skill:ship_it_2");
  assert.equal(b.snippets["skill:ship_it"], "Run the release checklist.");
  // A name with no latin letters still gets a usable id.
  assert.match(addSkill({}, "出荷", "x").id, /^skill:s[0-9a-z]+$/);
});

test("addMode stores a user-created mode like a skill: name by mode: id, text in snippets", async () => {
  const { addMode } = await import("../../../src/promptengine/prompt/snippets.ts");
  const a = addMode({ modes: {}, snippets: {} }, " Deep dive ", "Line one\nLine two");
  assert.equal(a.id, "mode:deep_dive");
  assert.deepEqual(a.modes, { "mode:deep_dive": "Deep dive" });
  assert.equal(snippetFor(a.id, a.snippets), "Line one\nLine two", "inner line breaks kept");
  assert.equal(addMode(a, "Deep dive", "x").id, "mode:deep_dive_2", "never overwrites");
});
