#!/usr/bin/env node
// Dev-only rewrite eval (PRMT-06). Runs the 30-prompt set against a llama-server you
// already started, through the real modeBlock / guard / finalize. Never downloads anything.
//
//   node --import tsx scripts/pe-eval-rewrite.mjs http://127.0.0.1:8080 [out.jsonl]
//
// Writes one JSON line per run (prompt x mode) and prints a summary.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { modeBlock, finalize, guard, snippetFor } from "../src/promptengine/prompt/index.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [url, outPath] = process.argv.slice(2);
if (!url) {
  console.error(
    "usage: node --import tsx scripts/pe-eval-rewrite.mjs <llama-server url> [out.jsonl]"
  );
  process.exit(2);
}
const TIMEOUT_MS = 8000;
const set = JSON.parse(
  fs.readFileSync(path.join(root, "test/promptengine/prompt/eval/prompts.json"), "utf8")
);
const base = JSON.parse(
  fs.readFileSync(path.join(root, "src/locales/en/prompts.json"), "utf8")
).cleanupPrompt.replaceAll("{{agentName}}", "Assistant");
// Same strings as src/config/prompts/index.ts wrapCleanupTranscript(text, true).
const user = (text) =>
  `<transcript>\n${text}\n</transcript>\n\nOutput the cleaned transcript followed by the added instruction, as one paragraph.`;
const isMode = (id) =>
  ["swarm", "research_first", "keep_going", "plan_first", "grill_me", "review_it"].includes(id);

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
      max_tokens: Math.ceil(content.length / 3.6) * 2 + 160,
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
    timings: body.timings,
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
    const system = `${base}\n\n${modeBlock(decision, {})}`;
    let r;
    const t0 = Date.now();
    try {
      r = await complete(system, user(p.text));
    } catch (e) {
      r = { ms: Date.now() - t0, text: null, error: String(e) };
    }
    const llmText = r.finish === "stop" ? r.text : null;
    const verdict = llmText === null ? null : guard(p.text, llmText, snippetFor(id));
    const final = finalize({ rawTranscript: p.text, llmText, decision, overrides: {} });
    const row = { id: p.id, mode: id, ...r, guard: verdict, final };
    rows.push(row);
    out?.write(JSON.stringify(row) + "\n");
    console.log(
      `${p.id} ${id.padEnd(15)} ${String(r.ms).padStart(5)}ms ${final.via}${final.rejected ? ` (${final.rejected})` : ""}`
    );
  }
}
out?.end();
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
const q = (f) => ms[Math.min(ms.length - 1, Math.floor(f * ms.length))];
const count = (f) => rows.filter(f).length;
const reasons = {};
for (const r of rows)
  if (r.final.rejected) reasons[r.final.rejected] = (reasons[r.final.rejected] ?? 0) + 1;
console.log(
  JSON.stringify(
    {
      runs: rows.length,
      llm: count((r) => r.final.via === "llm"),
      snippet: count((r) => r.final.via === "snippet"),
      passthrough: count((r) => r.final.via === "passthrough"),
      p50ms: q(0.5),
      p95ms: q(0.95),
      rejected: reasons,
    },
    null,
    2
  )
);
