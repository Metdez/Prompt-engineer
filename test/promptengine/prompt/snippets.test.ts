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


test("every shipped mode and the five library snippets have a default", () => {
  for (const m of MODES) assert.equal(SNIPPET_DEFAULTS[m.id]?.kind, "mode", m.id);
  assert.deepEqual(
    Object.keys(SNIPPET_DEFAULTS).filter((id) => SNIPPET_DEFAULTS[id].kind === "library"),
    ["prove_it", "test_first", "simplify", "diagnose_first", "careful"]
  );
});

test("every default pastes pinned sources (originals.test.ts checks the bytes)", () => {
  for (const [id, s] of Object.entries(SNIPPET_DEFAULTS)) {
    assert.ok(s.sources.length > 0, id);
    for (const u of s.sources) assert.match(u, /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[0-9a-f]{40}\//, id);
  }
});

test("no adaptation names a state word (PRMT-03)", () => {
  for (const [id, s] of Object.entries(SNIPPET_DEFAULTS)) assert.deepEqual(stateTerms(s.adaptation ?? ""), [], id);
});

test("verbatim skills: every lexicon hit is a method word in the skill, not a state of the user", () => {
  const hits = Object.fromEntries(Object.entries(SNIPPET_DEFAULTS).map(([id, s]) => [id, stateTerms(s.text)]));
  assert.deepEqual(hits, {
    swarm: [], research_first: [], keep_going: [], review_it: [], test_first: [],
    plan_first: ["mode", "modes"], // "failure modes the spec implies"
    grill_me: ["stress"], // "stress-test their thinking"
    prove_it: ["expression"], // "ANY expression of satisfaction" before verifying (the agent's, not the user's)
    simplify: ["mode"], // "Lazy senior dev mode", "normal mode"
    diagnose_first: ["stress", "signal", "mode"], // "add stress", "pass/fail signal", "failure mode"
    careful: ["mode"], // "Safety mode is active"
  });
  assert.match(SNIPPET_DEFAULTS.grill_me.text, /stress-test their thinking/);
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
