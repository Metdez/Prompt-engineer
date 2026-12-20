import { test } from "node:test";
import assert from "node:assert/strict";
import type { ModeDecision } from "../../../src/promptengine/contracts.ts";
import {
  finalize,
  modeBlock,
  normalize,
  join,
  SNIPPET_DEFAULTS,
} from "../../../src/promptengine/prompt/index.ts";

const d = (mode: string, snippet?: ModeDecision["snippet"]): ModeDecision => ({
  mode,
  confidence: 1,
  evidence: [],
  sensitivity: 0.6,
  ...(snippet ? { snippet } : {}),
});
const PLAN = SNIPPET_DEFAULTS.plan_first.text;
const raw = "um add a dark theme toggle to the settings page\n";

test("normalize makes one paragraph with no trailing newline", () => {
  assert.equal(normalize("a\r\n\r\nb\tc\u2028d\u200B e \n"), "a b c d e");
});

test("join keeps the snippet in the same paragraph with one sentence end", () => {
  assert.equal(join("run the tests,\n", "Then stop."), "run the tests. Then stop.");
  assert.equal(join("Is it done?", "Then stop."), "Is it done? Then stop.");
  assert.equal(join("", "Then stop."), "Then stop.");
});

test("modeBlock: null for none, wrapper plus the snippet otherwise, override and library snippet respected", () => {
  assert.equal(modeBlock(d("none"), {}), null);
  const block = modeBlock(d("plan_first"), {})!;
  assert.ok(block.startsWith("ADDITION FOR THIS DICTATION:"));
  assert.ok(block.endsWith(`Instruction to add: ${PLAN}`));
  assert.ok(
    modeBlock(d("plan_first"), { plan_first: "Plan only." })!.endsWith(
      "Instruction to add: Plan only."
    )
  );
  assert.ok(modeBlock(d("none", "careful"), {})!.endsWith(SNIPPET_DEFAULTS.careful.text));
});

test("mode none returns the transcript untouched", () => {
  assert.deepEqual(
    finalize({ rawTranscript: raw, llmText: null, decision: d("none"), overrides: {} }),
    {
      text: raw,
      via: "passthrough",
    }
  );
  assert.deepEqual(
    finalize({ rawTranscript: raw, llmText: "Cleaned.", decision: d("none"), overrides: {} }),
    {
      text: "Cleaned.",
      via: "passthrough",
    }
  );
});

test("no model output: transcript plus snippet in the same paragraph", () => {
  assert.deepEqual(
    finalize({ rawTranscript: raw, llmText: null, decision: d("plan_first"), overrides: {} }),
    {
      text: `um add a dark theme toggle to the settings page. ${PLAN}`,
      via: "snippet",
    }
  );
});

test("rejected model output: transcript plus snippet, with the guard's reason", () => {
  assert.deepEqual(
    finalize({
      rawTranscript: raw,
      llmText: "Sure! Here you go.",
      decision: d("plan_first"),
      overrides: {},
    }),
    {
      text: `um add a dark theme toggle to the settings page. ${PLAN}`,
      via: "snippet",
      rejected: "opener",
    }
  );
});

test("valid output that carries the instruction is used as is, normalized", () => {
  const llm = `Add a dark theme toggle to the settings page.\n\n${PLAN}\n`;
  assert.deepEqual(
    finalize({ rawTranscript: raw, llmText: llm, decision: d("plan_first"), overrides: {} }),
    {
      text: `Add a dark theme toggle to the settings page. ${PLAN}`,
      via: "llm",
    }
  );
});

test("valid output that dropped the instruction gets the snippet appended (repair, not reject)", () => {
  assert.deepEqual(
    finalize({
      rawTranscript: raw,
      llmText: "Add a dark theme toggle to the settings page",
      decision: d("plan_first"),
      overrides: {},
    }),
    { text: `Add a dark theme toggle to the settings page. ${PLAN}`, via: "snippet" }
  );
});

test("a user override is the snippet that gets appended", () => {
  assert.equal(
    finalize({
      rawTranscript: "fix it",
      llmText: null,
      decision: d("plan_first"),
      overrides: { plan_first: "Plan only." },
    }).text,
    "fix it. Plan only."
  );
});

test("filler-only speech never pastes a snippet on its own", () => {
  assert.deepEqual(
    finalize({ rawTranscript: " um uh \n", llmText: null, decision: d("swarm"), overrides: {} }),
    {
      text: "um uh",
      via: "passthrough",
    }
  );
});

test("never throws, even on bad input", () => {
  const r = finalize({
    rawTranscript: "fix it",
    llmText: null,
    decision: d("plan_first"),
    overrides: null as never,
  });
  assert.equal(r.text, "fix it");
  assert.equal(r.via, "passthrough");
});
