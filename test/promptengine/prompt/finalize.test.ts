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

test("modeBlock: the model never gets the instruction, for any mode, override or library snippet", () => {
  assert.equal(modeBlock(d("none"), {}), null);
  assert.equal(modeBlock(d("plan_first"), {}), null);
  assert.equal(modeBlock(d("plan_first"), { plan_first: "Plan only." }), null);
  assert.equal(modeBlock(d("none", "careful"), {}), null);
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
      text: normalize(`um add a dark theme toggle to the settings page. ${PLAN}`),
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
      text: normalize(`um add a dark theme toggle to the settings page. ${PLAN}`),
      via: "snippet",
      rejected: "opener",
    }
  );
});

test("valid model output is the cleaned text, with the snippet appended in code", () => {
  assert.deepEqual(
    finalize({
      rawTranscript: raw,
      llmText: "Add a dark theme toggle to the settings page.\n",
      decision: d("plan_first"),
      overrides: {},
    }),
    { text: normalize(`Add a dark theme toggle to the settings page. ${PLAN}`), via: "llm" }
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

test("a custom skill picked by a gesture appends the user's own text", () => {
  assert.equal(
    finalize({
      rawTranscript: "fix it",
      llmText: null,
      decision: d("none", "skill:ship_it"),
      overrides: { "skill:ship_it": "Run the release checklist." },
    }).text,
    "fix it. Run the release checklist."
  );
});

test("an own text with line breaks is pasted whole, its lines kept, as its own paragraph", () => {
  const text = "Before you start:\n1. Read the spec.\n2. List the risks.\n\n- Then wait for me.";
  const out = finalize({
    rawTranscript: "fix   the build",
    llmText: null,
    decision: d("none", "skill:ship_it"),
    overrides: { "skill:ship_it": text },
  }).text;
  assert.equal(out, `fix the build.\n\n<skill name="ship_it" source="own">\n${text}\n</skill>`);
  assert.equal(normalize(out), out, "the host's own normalize keeps it byte for byte");
});

test("a long own text is never cut: every character past the old 700 target is pasted", () => {
  const long = "Check every step. ".repeat(200).trim(); // 3,599 characters, one line
  const out = finalize({
    rawTranscript: "fix it",
    llmText: null,
    decision: d("mode:deep_dive"),
    overrides: { "mode:deep_dive": long },
  }).text;
  assert.equal(out, `fix it. ${long}`);
});
