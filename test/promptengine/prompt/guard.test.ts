import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { guard, snippetFor, SNIPPET_DEFAULTS } from "../../../src/promptengine/prompt/index.ts";
import { LEXICON_SAMPLES } from "../../../src/promptengine/prompt/lexicon.ts";

// A short fixed instruction: the guard is independent of what a preset says (the model never sees it).
const snippet =
  "Don't write or change any code yet. Read what's relevant, then give me a short numbered plan: the steps, the files each touches and the main risk. Stop there and wait for my go-ahead.";
const T =
  "um so the login page at src/auth/session.ts times out after 30 seconds can you uh figure out why getSessionTTL returns zero";
const GOOD =
  "The login page at src/auth/session.ts times out after 30 seconds. Can you figure out why getSessionTTL returns zero? " +
  snippet;

const reason = (out: string, t = T) => {
  const r = guard(t, out, snippet);
  return r.ok ? "ok" : r.reason;
};

test("a faithful rewrite with the instruction passes", () => {
  assert.equal(reason(GOOD), "ok");
  assert.equal(
    reason(
      "`src/auth/session.ts` times out after 30 seconds on the login page; why does getSessionTTL return zero?"
    ),
    "ok"
  );
});

test("each failure has its own named reason", () => {
  assert.equal(reason("   "), "empty");
  assert.equal(reason("<think>hm</think> " + GOOD), "think_leak");
  assert.equal(reason("<transcript>" + GOOD + "</transcript>"), "echoed_tag");
  assert.equal(reason("Sure! " + GOOD), "opener");
  assert.equal(reason("Here is the cleaned prompt: " + GOOD), "opener");
  assert.equal(reason("I'll look into it. " + GOOD), "opener");
  assert.equal(reason("Login times out."), "length");
  assert.equal(
    reason(
      GOOD +
        " " +
        GOOD.slice(0, 120) +
        " and also and also check every other page the app has in it today."
    ),
    "length"
  );
  assert.equal(reason(GOOD.replace("30", "thirty")), "lost_token");
  assert.equal(reason(GOOD.replace("src/auth/session.ts", "the session file")), "lost_token");
  assert.equal(reason(GOOD.replace("getSessionTTL", "the TTL getter")), "lost_token");
});

test("a lost URL or quoted string is caught", () => {
  const t = 'open https://example.com/docs and search for "rate limit" please';
  assert.equal(reason('Open the docs and search for "rate limit".', t), "lost_token");
  assert.equal(reason("Open https://example.com/docs and search for the limit.", t), "lost_token");
  assert.equal(guard(t, 'Open https://example.com/docs and search for "rate limit".', "").ok, true);
});

test("an answer instead of a rewrite is caught", () => {
  const t = "why is the build failing on windows but not on mac";
  const r = guard(
    t,
    "Windows builds usually fail because paths use backslashes and the shell differs.",
    ""
  );
  assert.equal(r.ok, false);
  assert.ok(["overlap", "novel_tokens"].includes((r as { reason: string }).reason));
  assert.equal(guard(t, "Why is the build failing on Windows but not on Mac?", "").ok, true);
});

test("added words beyond a small allowance are novel_tokens", () => {
  const t = "rename the user table column from email to address and update the queries";
  const out =
    "Rename the user table column from email to address and update the queries, then deploy production servers tonight carefully using kubernetes helm.";
  assert.equal(
    guard(t, out, "").ok ? "ok" : (guard(t, out, "") as { reason: string }).reason,
    "novel_tokens"
  );
});

test("a doubled transcript is duplicated", () => {
  const r = guard(
    "fix the flaky login test today",
    "Fix the flaky login test today. Fix the flaky login test today.",
    ""
  );
  assert.equal(r.ok ? "ok" : r.reason, "duplicated");
  const longT = "please add a retry to the upload step and log each failure with the error code";
  const longOnce = "Add a retry to the upload step and log each failure with the error code.";
  const d = guard(`${longT} ${longT}`, `${longOnce} ${longOnce}`, "");
  assert.equal(d.ok, true, "a speaker who said it twice may keep it twice");
});

test("a state word the model added is rejected; the user's own is kept", () => {
  const [stem] = LEXICON_SAMPLES; // keeps the word list out of this file
  const word = `${stem}ed`;
  const t = "the deploy script keeps failing on the staging server after the last merge";
  const added = `The deploy script keeps failing on the staging server after the last merge, and I am ${word}.`;
  assert.equal(reason(added, t), "state_term");
  const own = `the deploy script keeps failing and I am ${word} on the staging server after the last merge`;
  assert.equal(
    guard(
      own,
      `The deploy script keeps failing and I am ${word} on the staging server after the last merge.`,
      ""
    ).ok,
    true
  );
});

// Eval 2026-12 (docs/eval/rewrite-2026-12.md): both were false rejects of good cleanups.
test("an opener the speaker said after a filler is not a model opener", () => {
  const t = "so here's the whole picture we have a monorepo with a shared ui package";
  assert.equal(
    guard(t, "Here's the whole picture: we have a monorepo with a shared UI package.", "").ok,
    true
  );
  assert.equal(reason("Here's what I found. " + GOOD), "opener");
  // The 0.8B model's real reply to that transcript in the eval.
  assert.equal(
    reason(
      "Here's the cleaned transcript: So here's the whole picture we have a monorepo with a shared ui package",
      t
    ),
    "opener"
  );
});

test("a transcript tag the speaker dictated is not an echoed tag", () => {
  const t = "check why the parser breaks on input that contains </transcript> in the middle";
  assert.equal(
    guard(t, "Check why the parser breaks on input that contains </transcript> in the middle.", "")
      .ok,
    true
  );
  assert.equal(reason(`<transcript>${t}</transcript>`, t), "echoed_tag");
});

test("a transcript word that only contains an opener does not excuse it", () => {
  const t = "where is the retry limit for the upload queue set";
  assert.equal(reason("Here is where the retry limit for the upload queue is set.", t), "opener");
});

test("every recorded 2B cleanup from the 2026-12 eval passes (no false rejects)", () => {
  const dir = join(__dirname, "eval");
  const said = Object.fromEntries(
    JSON.parse(readFileSync(join(dir, "prompts.json"), "utf8")).prompts.map(
      (p: { id: string; text: string }) => [p.id, p.text]
    )
  );
  let n = 0;
  for (const file of ["2b-gpu-B.jsonl", "2b-cpu-B.jsonl", "2b-gpu-B-spec.jsonl"])
    for (const line of readFileSync(join(dir, "results", file), "utf8")
      .trim()
      .split("\n")) {
      const r = JSON.parse(line);
      assert.deepEqual(
        guard(said[r.id], r.text, snippetFor(r.mode)!),
        { ok: true },
        `${file} ${r.id}`
      );
      n++;
    }
  assert.equal(n, 180);
});
