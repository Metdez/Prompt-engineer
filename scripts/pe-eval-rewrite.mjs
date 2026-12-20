#!/usr/bin/env node
// Dev-only rewrite eval (PRMT-06). Runs the 30-prompt set against a llama-server you
// already started, through the real cleanup prompt, modeBlock, guard and finalize, with
// the request the app sends (temperature 0, thinking off, the bridge's max_tokens).
// Never downloads anything.
//
//   node --import tsx scripts/pe-eval-rewrite.mjs <llama-server url> <A|B> [out.jsonl]
//
// A: the model gets the mode instruction and writes the whole prompt.
// B: the model only cleans the transcript; finalize appends the fixed snippet in code.
// Writes one JSON line per run (prompt x mode) and prints a summary.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  modeBlock,
  finalize,
  guard,
  snippetFor,
  novelStateTerms,
  PASTE_TARGET_CHARS,
} from "../src/promptengine/prompt/index.ts";
import { protectedTokens, words, FILLERS } from "../src/promptengine/prompt/guard.ts";
import { getCleanupSystemPrompt, wrapCleanupTranscript } from "../src/config/prompts.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [url, strategy, outPath] = process.argv.slice(2);
if (!url || !["A", "B"].includes(strategy)) {
  console.error(
    "usage: node --import tsx scripts/pe-eval-rewrite.mjs <llama-server url> <A|B> [out.jsonl]"
  );
  process.exit(2);
}
// Long enough to measure slow machines; the summary counts runs over the 8 s budget.
const TIMEOUT_MS = 60000;
const BUDGET_MS = 8000;
const set = JSON.parse(
  fs.readFileSync(path.join(root, "test/promptengine/prompt/eval/prompts.json"), "utf8")
);
const isMode = (id) =>
  ["swarm", "research_first", "keep_going", "plan_first", "grill_me", "review_it"].includes(id);
// Same as localReasoningBridge.calculateMaxTokens(userContent.length).
const maxTokens = (content) => Math.max(512, Math.min(content.length * 2, 2048));

async function complete(system, content) {
  const started = Date.now();
  const res = await fetch(new URL("/v1/chat/completions", url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      messages: [
        { role: "system", content: system },
        { role: "user", content },
      ],
      temperature: 0,
      max_tokens: maxTokens(content),
      stream: false,
      cache_prompt: true,
      chat_template_kwargs: { enable_thinking: false },
    }),
  });
  const body = await res.json();
  return {
    ms: Date.now() - started,
    text: body.choices?.[0]?.message?.content ?? null,
    finish: body.choices?.[0]?.finish_reason,
    promptTokens: body.timings?.prompt_n,
    outTokens: body.timings?.predicted_n,
  };
}

// Scores on the pasted text, not the model output.
function score(transcript, snippet, text) {
  const lower = text.replace(/`/g, "").toLowerCase();
  const key = [...new Set(words(snippet).filter((w) => w.length >= 4))];
  const out = new Set(words(text));
  return {
    kept: protectedTokens(transcript).every((t) => lower.includes(t.toLowerCase())),
    instr: text.includes(snippet)
      ? "exact"
      : key.filter((w) => out.has(w)).length >= key.length / 2
        ? "intent"
        : "missing",
    onePara: !/[\r\n]/.test(text) && !/\s$/.test(text),
    underBudget: text.length <= PASTE_TARGET_CHARS,
    fillersLeft: words(text).filter((w) => FILLERS.has(w)).length,
    stateTerms: novelStateTerms(transcript, text),
  };
}

const out = outPath ? fs.createWriteStream(outPath) : null;
const rows = [];
for (const p of set.prompts) {
  for (const id of p.modes) {
    const decision = {
      mode: isMode(id) ? id : "none",
      confidence: 1,
      evidence: [],
      sensitivity: 0.6,
      ...(isMode(id) ? {} : { snippet: id }),
    };
    const block = strategy === "A" ? modeBlock(decision, {}) : null;
    const system = getCleanupSystemPrompt(
      "Assistant",
      [],
      "en",
      "en",
      null,
      undefined,
      undefined,
      undefined,
      block ?? undefined
    );
    const user = wrapCleanupTranscript(p.text, Boolean(block));
    let r;
    const t0 = Date.now();
    try {
      r = await complete(system, user);
    } catch (e) {
      r = { ms: Date.now() - t0, text: null, error: String(e) };
    }
    // The app throws on a truncated reply (requireCompleteOutput) and pastes the fallback.
    const llmText = r.finish === "stop" ? r.text : null;
    const snippet = snippetFor(id);
    const verdict = llmText === null ? null : guard(p.text, llmText, snippet);
    const final = finalize({ rawTranscript: p.text, llmText, decision, overrides: {} });
    const row = {
      id: p.id,
      mode: id,
      strategy,
      cold: rows.length === 0,
      ...r,
      guard: verdict,
      final,
      score: score(p.text, snippet, final.text),
    };
    rows.push(row);
    out?.write(JSON.stringify(row) + "\n");
    console.log(
      `${p.id} ${id.padEnd(15)} ${String(r.ms).padStart(5)}ms ${final.via}${final.rejected ? ` (${final.rejected})` : ""}`
    );
  }
}
out?.end();
const warm = rows
  .filter((r) => !r.cold)
  .map((r) => r.ms)
  .sort((a, b) => a - b);
const q = (f) => warm[Math.min(warm.length - 1, Math.floor(f * warm.length))];
const count = (f) => rows.filter(f).length;
const reasons = {};
for (const r of rows)
  if (r.final.rejected) reasons[r.final.rejected] = (reasons[r.final.rejected] ?? 0) + 1;
console.log(
  JSON.stringify(
    {
      strategy,
      runs: rows.length,
      guardPass: count((r) => r.guard?.ok),
      via: {
        llm: count((r) => r.final.via === "llm"),
        snippet: count((r) => r.final.via === "snippet"),
        passthrough: count((r) => r.final.via === "passthrough"),
      },
      rejected: reasons,
      truncatedOrError: count((r) => r.finish !== "stop"),
      kept: count((r) => r.score.kept),
      instrExact: count((r) => r.score.instr === "exact"),
      instrMissing: count((r) => r.score.instr === "missing"),
      onePara: count((r) => r.score.onePara),
      underBudget: count((r) => r.score.underBudget),
      fillersLeft: count((r) => r.score.fillersLeft > 0),
      stateTerms: count((r) => r.score.stateTerms.length > 0),
      coldMs: rows[0]?.ms,
      warmP50ms: q(0.5),
      warmP95ms: q(0.95),
      warmMaxMs: warm.at(-1),
      overBudget: count((r) => r.ms > BUDGET_MS),
    },
    null,
    2
  )
);
