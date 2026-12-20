// Several hand signs in one recording: every action's text is appended once, in order, in one paragraph.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../../../src/promptengine/prompt/normalize.ts";
import type { ModeDecision } from "../../../src/promptengine/contracts.ts";
import { finalize, SNIPPET_DEFAULTS } from "../../../src/promptengine/prompt/index.ts";

const RESEARCH = SNIPPET_DEFAULTS.research_first.text;
const PLAN = SNIPPET_DEFAULTS.plan_first.text;
const PROVE = SNIPPET_DEFAULTS.prove_it.text;
const d = (over: Partial<ModeDecision>): ModeDecision => ({ mode: "none", confidence: 1, evidence: [], sensitivity: 0.6, ...over });

test("every action is appended in order, in one paragraph", () => {
  const r = finalize({ rawTranscript: "add a theme toggle\n", llmText: null, decision: d({ mode: "research_first", also: ["plan_first"] }), overrides: {} });
  assert.deepEqual(r, { text: normalize(`add a theme toggle. ${RESEARCH} ${PLAN}`), via: "snippet" });
});

test("valid model output keeps every action after the cleaned text", () => {
  const r = finalize({ rawTranscript: "add a theme toggle", llmText: "Add a theme toggle.", decision: d({ mode: "research_first", also: ["plan_first"] }), overrides: {} });
  assert.deepEqual(r, { text: normalize(`Add a theme toggle. ${RESEARCH} ${PLAN}`), via: "llm" });
});

test("a library snippet first, then a mode and an own skill, each with the user's text", () => {
  const r = finalize({
    rawTranscript: "ship it",
    llmText: null,
    decision: d({ snippet: "prove_it", also: ["plan_first", "skill:ship"] }),
    overrides: { plan_first: "Plan only.", "skill:ship": "Open a pull request." },
  });
  assert.equal(r.text, normalize(`ship it. ${PROVE} Plan only. Open a pull request.`));
});

test("the same text is never appended twice, and unknown ids are skipped", () => {
  const r = finalize({
    rawTranscript: "go",
    llmText: null,
    decision: d({ mode: "plan_first", also: ["skill:gone", "plan_first"] }),
    overrides: {},
  });
  assert.equal(r.text, normalize(`go. ${PLAN}`));
});

test("no also: single-sign output unchanged", () => {
  const r = finalize({ rawTranscript: "go", llmText: null, decision: d({ mode: "plan_first" }), overrides: {} });
  assert.equal(r.text, normalize(`go. ${PLAN}`));
});
