// Presets that are one verified skill paste that skill's SKILL.md byte for byte (owner request,
// 2026-12-20): a scoped exception to DICT-04's one paragraph. Everything else is still normalized.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { ModeDecision } from "../../../src/promptengine/contracts.ts";
import { finalize, normalize, SNIPPET_DEFAULTS, snippetFor } from "../../../src/promptengine/prompt/index.ts";
import { ORIGINALS, skillBlock } from "../../../src/promptengine/prompt/originals.ts";
import { guard } from "../../../src/promptengine/prompt/guard.ts";

const gitBlobSha = (s: string) => {
  const b = Buffer.from(s, "utf8");
  return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest("hex");
};
const BLOCK = /<skill name="([^"]+)" source="[^"]+">\n([\s\S]*?)<\/skill>/g;
const inner = (text: string) => [...text.matchAll(BLOCK)].map((m) => ({ name: m[1], text: m[2] }));
const d = (mode: string, extra: Partial<ModeDecision> = {}): ModeDecision =>
  ({ mode, confidence: 1, evidence: [], sensitivity: 0.6, ...extra }) as ModeDecision;
const PRESET = { grill_me: ORIGINALS.grilling, simplify: ORIGINALS.ponytail } as const;

test("each original is the upstream file byte for byte (git blob hash at the pinned commit)", () => {
  for (const o of Object.values(ORIGINALS)) {
    assert.equal(gitBlobSha(o.text), o.blobSha, o.name);
    assert.match(o.commit, /^[0-9a-f]{40}$/, o.name);
    assert.ok(!o.text.includes("</skill>"), `${o.name} would end its own block early`);
  }
});

test("each verified preset's default is exactly its original, with nothing added", () => {
  for (const [id, o] of Object.entries(PRESET)) {
    assert.equal(SNIPPET_DEFAULTS[id].text, skillBlock(o), id);
    assert.deepEqual(inner(SNIPPET_DEFAULTS[id].text), [{ name: o.name, text: o.text }], id);
    assert.ok(SNIPPET_DEFAULTS[id].sources[0].includes(o.commit), id);
  }
});

test("normalize keeps a skill block byte for byte and still flattens the text around it", () => {
  const block = skillBlock(ORIGINALS.grilling);
  const out = normalize(`  ship\n\n it.\u200B ${block}  \n`);
  assert.equal(out, `ship it.\n\n${block}`);
  assert.equal(normalize(out), out, "idempotent: the host normalizes the finished text again");
  assert.equal(normalize("a\r\n\r\nb\tc \n"), "a b c", "ordinary dictation is unchanged");
});

test("finalize pastes the full skill after the cleaned transcript, on every path", () => {
  for (const [id, o] of Object.entries(PRESET)) {
    const decision = SNIPPET_DEFAULTS[id].kind === "mode" ? d(id) : d("none", { snippet: id } as Partial<ModeDecision>);
    for (const llmText of [null, "Ship it."]) {
      const out = finalize({ rawTranscript: "um ship it\n", llmText, decision, overrides: {} });
      assert.notEqual(out.via, "passthrough", id);
      assert.ok(out.text.startsWith(llmText ? "Ship it.\n\n<skill" : "um ship it.\n\n<skill"), id);
      assert.deepEqual(inner(out.text), [{ name: o.name, text: o.text }], id);
      assert.ok(!out.text.endsWith("\n"), "no trailing newline");
      assert.equal(normalize(out.text), out.text, "the host's own normalize changes nothing");
    }
  }
});

test("several actions: each verified skill stays whole, paraphrased snippets stay one line, in order", () => {
  const out = finalize({
    rawTranscript: "ship it",
    llmText: null,
    decision: d("grill_me", { also: ["simplify", "plan_first"] } as Partial<ModeDecision>),
    overrides: {},
  });
  assert.deepEqual(inner(out.text).map((b) => b.text), [ORIGINALS.grilling.text, ORIGINALS.ponytail.text]);
  assert.ok(out.text.endsWith(`</skill>\n\n${SNIPPET_DEFAULTS.plan_first.text}`));
  assert.ok(!SNIPPET_DEFAULTS.plan_first.text.includes("\n"));
});

test("a user's override still wins; its own line breaks are kept (owner, 2026-12-20: full multiline text end to end)", () => {
  const overrides = { grill_me: "Ask me\nthree questions." };
  assert.equal(snippetFor("grill_me", overrides), "Ask me\nthree questions.");
  const out = finalize({ rawTranscript: "ship it", llmText: null, decision: d("grill_me"), overrides });
  assert.equal(out.text, 'ship it.\n\n<skill name="grill_me" source="own">\nAsk me\nthree questions.\n</skill>');
  const oneLine = finalize({ rawTranscript: "ship it", llmText: null, decision: d("grill_me"), overrides: { grill_me: "Ask me   three questions." } });
  assert.equal(oneLine.text, "ship it. Ask me three questions.", "a one-line override is normalized as before");
});

test("the guard still rejects a model that invents words, even with a long skill appended", () => {
  const snippet = snippetFor("grill_me")!;
  assert.equal(guard("ship it", "Ship it.", snippet).ok, true);
  const verdict = guard("ship it", "Ship it and also rewrite the billing system in Rust tonight.", snippet);
  assert.equal(verdict.ok, false);
});
