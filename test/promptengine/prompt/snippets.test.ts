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

test("each default records its sources, stays short, and ends with a hold or a confirmation", () => {
  for (const [id, s] of Object.entries(SNIPPET_DEFAULTS)) {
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

test("no default names a state word (PRMT-03)", () => {
  for (const [id, s] of Object.entries(SNIPPET_DEFAULTS))
    assert.deepEqual(stateTerms(s.text), [], id);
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
