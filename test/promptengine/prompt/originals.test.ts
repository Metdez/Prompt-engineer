// Every preset pastes popular open-source skills byte for byte, plus at most one short adaptation
// sentence (owner request, 2026-12-20): a scoped exception to DICT-04's one paragraph.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { ModeDecision } from "../../../src/promptengine/contracts.ts";
import { finalize, normalize, SNIPPET_DEFAULTS, snippetFor } from "../../../src/promptengine/prompt/index.ts";
import { ORIGINALS, skillBlock, type SkillOriginal } from "../../../src/promptengine/prompt/originals.ts";
import { guard } from "../../../src/promptengine/prompt/guard.ts";

const gitBlobSha = (s: string) => {
  const b = Buffer.from(s, "utf8");
  return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest("hex");
};
const BLOCK = /<skill name="([^"]+)" source="[^"]+">\n([\s\S]*?)<\/skill>/g;
const inner = (text: string) => [...text.matchAll(BLOCK)].map((m) => ({ name: m[1], text: m[2] }));
const d = (mode: string, extra: Partial<ModeDecision> = {}): ModeDecision =>
  ({ mode, confidence: 1, evidence: [], sensitivity: 0.6, ...extra }) as ModeDecision;
const O = ORIGINALS;
/** What was matched: each preset's files, in paste order. */
const MATCHED: Record<string, SkillOriginal[]> = {
  swarm: [O.dispatchingParallelAgents],
  research_first: [O.research],
  keep_going: [O.plowAhead],
  plan_first: [O.writingPlans],
  grill_me: [O.grilling],
  review_it: [O.codeReview],
  prove_it: [O.verificationBeforeCompletion],
  test_first: [O.tdd, O.tddTests, O.tddMocking],
  simplify: [O.ponytail],
  diagnose_first: [O.diagnosingBugs, O.diagnosingBugsHitl],
  careful: [O.careful],
};
const ADAPTED = ["swarm", "research_first", "keep_going", "review_it", "careful"];

test("each original is the upstream file byte for byte (git blob hash at the pinned commit)", () => {
  for (const o of Object.values(ORIGINALS)) {
    assert.equal(gitBlobSha(o.text), o.blobSha, o.name);
    assert.match(o.commit, /^[0-9a-f]{40}$/, o.name);
    assert.ok(!o.text.includes("</skill>"), `${o.name} would end its own block early`);
  }
});

test("every preset is its matched files verbatim, then at most one short adaptation sentence", () => {
  assert.deepEqual(Object.keys(SNIPPET_DEFAULTS).sort(), Object.keys(MATCHED).sort());
  for (const [id, files] of Object.entries(MATCHED)) {
    const s = SNIPPET_DEFAULTS[id];
    assert.deepEqual(inner(s.text), files.map((o) => ({ name: o.name, text: o.text })), id);
    const blocks = files.map(skillBlock).join("\n\n");
    assert.equal(s.text, s.adaptation ? `${blocks}\n\n${s.adaptation}` : blocks, id);
    assert.deepEqual(s.sources, files.map((o) => `https://github.com/${o.repo}/blob/${o.commit}/${o.path}`), id);
    assert.equal(!!s.adaptation, ADAPTED.includes(id), id);
    if (s.adaptation) {
      assert.doesNotMatch(s.adaptation, /[\r\n<]/, id);
      assert.ok(s.adaptation.length <= 160, `${id} adaptation is ${s.adaptation.length} chars`);
    }
  }
});

test("a file a skill points to travels with it", () => {
  assert.match(O.tdd.text, /\[tests\.md\]\(tests\.md\).*\[mocking\.md\]\(mocking\.md\)/);
  assert.match(O.diagnosingBugs.text, /scripts\/hitl-loop\.template\.sh/);
  assert.equal(O.diagnosingBugsHitl.path.endsWith("scripts/hitl-loop.template.sh"), true);
});

test("normalize keeps a skill block byte for byte and still flattens the text around it", () => {
  const block = skillBlock(ORIGINALS.grilling);
  const out = normalize(`  ship\n\n it.\u200B ${block}  \n`);
  assert.equal(out, `ship it.\n\n${block}`);
  assert.equal(normalize(out), out, "idempotent: the host normalizes the finished text again");
  assert.equal(normalize("a\r\n\r\nb\tc \n"), "a b c", "ordinary dictation is unchanged");
});

test("finalize pastes the full skills after the cleaned transcript, on every path", () => {
  for (const [id, files] of Object.entries(MATCHED)) {
    const decision = SNIPPET_DEFAULTS[id].kind === "mode" ? d(id) : d("none", { snippet: id } as Partial<ModeDecision>);
    for (const llmText of [null, "Ship it."]) {
      const out = finalize({ rawTranscript: "um ship it\n", llmText, decision, overrides: {} });
      assert.notEqual(out.via, "passthrough", id);
      assert.ok(out.text.startsWith(llmText ? "Ship it.\n\n<skill" : "um ship it.\n\n<skill"), id);
      assert.deepEqual(inner(out.text), files.map((o) => ({ name: o.name, text: o.text })), id);
      const adaptation = SNIPPET_DEFAULTS[id].adaptation;
      if (adaptation) assert.ok(out.text.endsWith(`</skill>\n\n${adaptation}`), id);
      assert.ok(!out.text.endsWith("\n"), "no trailing newline");
      assert.equal(normalize(out.text), out.text, "the host's own normalize changes nothing");
    }
  }
});

test("several actions: each skill stays whole and each adaptation stays with its own skill, in order", () => {
  const out = finalize({
    rawTranscript: "ship it",
    llmText: null,
    decision: d("swarm", { also: ["test_first", "careful", "custom"] } as Partial<ModeDecision>),
    overrides: { custom: "Open a pull request." },
  });
  assert.deepEqual(
    inner(out.text).map((b) => b.text),
    [...MATCHED.swarm, ...MATCHED.test_first, ...MATCHED.careful].map((o) => o.text)
  );
  const swarmEnd = out.text.indexOf(SNIPPET_DEFAULTS.swarm.adaptation!);
  assert.ok(swarmEnd > 0 && swarmEnd < out.text.indexOf(`<skill name="tdd"`));
  assert.ok(out.text.endsWith(`${SNIPPET_DEFAULTS.careful.adaptation} Open a pull request.`));
  assert.equal(normalize(out.text), out.text);
});

test("a saved override replaces only its own preset; the others stay verbatim", () => {
  const out = finalize({
    rawTranscript: "ship it",
    llmText: null,
    decision: d("plan_first", { also: ["prove_it"] } as Partial<ModeDecision>),
    overrides: { plan_first: "Plan only." },
  });
  assert.ok(out.text.startsWith("ship it. Plan only.\n\n<skill"));
  assert.deepEqual(inner(out.text).map((b) => b.text), [O.verificationBeforeCompletion.text]);
});

test("a user's override still wins; its own line breaks are kept (owner, 2026-12-20: full multiline text end to end)", () => {
  const overrides = { grill_me: "Ask me\nthree questions." };
  assert.equal(snippetFor("grill_me", overrides), "Ask me\nthree questions.");
  const out = finalize({ rawTranscript: "ship it", llmText: null, decision: d("grill_me"), overrides });
  assert.equal(out.text, 'ship it.\n\n<skill name="grill_me" source="own">\nAsk me\nthree questions.\n</skill>');
  const oneLine = finalize({ rawTranscript: "ship it", llmText: null, decision: d("grill_me"), overrides: { grill_me: "Ask me   three questions." } });
  assert.equal(oneLine.text, "ship it. Ask me three questions.", "a one-line override is normalized as before");
});

test("the guard still rejects a model that invents words, even with the longest skill appended", () => {
  const snippet = snippetFor("plan_first")!;
  assert.equal(guard("ship it", "Ship it.", snippet).ok, true);
  const verdict = guard("ship it", "Ship it and also rewrite the billing system in Rust tonight.", snippet);
  assert.equal(verdict.ok, false);
});
