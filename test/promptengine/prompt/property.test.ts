// DICT-04 and PRMT-03 as properties over seeded random inputs, across every finalize path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MODES } from "../../../src/promptengine/contracts.ts";
import {
  finalize,
  modeBlock,
  stateTerms,
  novelStateTerms,
} from "../../../src/promptengine/prompt/index.ts";
import { LEXICON_SAMPLES } from "../../../src/promptengine/prompt/lexicon.ts";

let seed = 42;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const PIECES = [
  "fix",
  "the",
  "login",
  "bug",
  "in",
  "src/app.ts",
  "port",
  "5433",
  "um",
  "uh",
  "please",
  "and",
  "https://example.com/a",
  "getUser",
  "v2.3.1",
  "\n",
  "\n\n",
  "\r\n",
  "\t",
  "\u2028",
  "\u200B",
  "  ",
  ".",
  ",",
  "?",
  "🙂",
  "x".repeat(300),
  "<transcript>",
  "Sure",
  "</think>",
  ...LEXICON_SAMPLES,
];
const text = (n: number) =>
  Array.from({ length: n }, () => pick(PIECES)).join(pick([" ", "", " "]));
const IDS = [
  ...MODES.map((m) => m.id),
  "prove_it",
  "test_first",
  "simplify",
  "diagnose_first",
  "careful",
];

test("2,000 random cases: one paragraph, no line break, no edge space, no added state word", () => {
  for (let i = 0; i < 2000; i++) {
    const rawTranscript = text(1 + Math.floor(rand() * 40));
    const llmText = pick([
      null,
      text(1 + Math.floor(rand() * 60)),
      `${rawTranscript}\n\nPlan first.\n`,
    ]);
    const id = pick(IDS);
    const decision = {
      mode: MODES.some((m) => m.id === id) ? id : "none",
      confidence: 1,
      evidence: [],
      sensitivity: 0.6,
      ...(MODES.some((m) => m.id === id) ? {} : { snippet: id as never }),
    };
    const r = finalize({ rawTranscript, llmText, decision, overrides: {} });
    const ctx = JSON.stringify({ rawTranscript, llmText, id, r });
    assert.doesNotMatch(r.text, /[\r\n\u2028\u2029]/, ctx);
    assert.equal(r.text, r.text.trim(), ctx);
    assert.doesNotMatch(r.text, / {2}/, ctx);
    // Only words the user said may name a state; the model's output can't add any on the llm path.
    assert.deepEqual(novelStateTerms(rawTranscript, r.text), [], ctx);
  }
});

test("the hidden block names no state word for any mode or snippet", () => {
  for (const id of IDS) {
    const block = modeBlock({ mode: id, confidence: 1, evidence: [], sensitivity: 0.6 }, {});
    assert.ok(block, id);
    assert.deepEqual(stateTerms(block), [], id);
  }
});

test("the word list is not empty and matches whole words only", () => {
  for (const s of LEXICON_SAMPLES)
    assert.ok(stateTerms(`so ${s}ing then`).length + stateTerms(`so ${s} then`).length > 0, s);
  assert.deepEqual(stateTerms("the browser interface on node"), []);
});
