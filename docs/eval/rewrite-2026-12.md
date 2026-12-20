# Rewrite eval, December 2026

The 30-prompt set (`test/promptengine/prompt/eval/prompts.json`) × its two modes each = 60 runs per arm, on the real local models, through the real cleanup prompt (`getCleanupSystemPrompt`), `guard` and `finalize`. Raw results, one JSON line per run: `test/promptengine/prompt/eval/results/`.

## Setup

- **Machine:** Apple M5 Max (18 cores), 128 GB, macOS 26.6. **Shared and heavily loaded**: other agents' test runs and an unrelated local LLM server were running. Load average sampled at 59–197 during the CPU-only arms, so CPU latencies are worst-case and noisy, not a clean CPU-only measurement.
- **Server:** the project's own `resources/bin/llama/llama-server-darwin-arm64`, llama.cpp build 12110 (`b12110`, commit cd959bae9). Flags as the app sends them: `--threads 4 --ctx-size 4096 --jinja`, `--n-gpu-layers 99` (GPU, Metal) or `0` (CPU only). One server per arm, so each arm's first call is cold (no prompt cache).
- **Models:** exactly the registry files (`model-registry/registry/local-gguf.json`): `bartowski/Qwen_Qwen3.5-2B-GGUF` `Qwen_Qwen3.5-2B-Q4_K_M.gguf` (1,396,198,496 bytes) and `bartowski/Qwen_Qwen3.5-0.8B-GGUF` `Qwen_Qwen3.5-0.8B-Q4_K_M.gguf` (579,615,840 bytes). sha256 checked against the registry, both match.
- **Request:** the app's: system = default cleanup prompt (+ mode block for A), user = `wrapCleanupTranscript`, `temperature: 0`, `enable_thinking: false`, `cache_prompt: true`, `max_tokens = max(512, min(2 × userContent.length, 2048))` (`localReasoningBridge`), and a cut-off reply counts as a failure (`requireCompleteOutput`). Client timeout 60 s; the table counts runs over the 8 s budget.
- **Strategies:** **A**: the model gets the mode instruction (`modeBlock`) and writes the whole prompt. **B**: the model only cleans the transcript, and code appends the fixed snippet.

## Results

"Guard pass" counts model outputs that pass `guard`, replayed offline over the recorded outputs: "before" with the guard at the base commit, "after" with the guard in this PR (two rules fixed, see below). The `guard`/`final` fields stored in the JSONL are from the guard in the worktree at run time, which for the later arms was an intermediate version; use the replay numbers. Latencies are wall-clock per request; "warm" excludes the first call.

| Arm | Load | Cold call | Warm p50 | Warm p95 | Warm max | > 8 s | Cut off | Guard pass before | Guard pass after |
|---|---|---|---|---|---|---|---|---|---|
| 2B GPU, A | 10.0 s | 1.92 s | 1.59 s | 2.23 s | 4.17 s | 0 | 0 | 58/60 | 60/60 |
| 2B GPU, B | 3.5 s | 1.13 s | 0.51 s | 0.81 s | 2.90 s | 0 | 0 | 56/60 | 60/60 |
| 2B GPU, B + app's prompt-lookup flags¹ | 5.2 s | 1.82 s | 0.36 s | 0.92 s | 3.94 s | 0 | 0 | 56/60 | 60/60 |
| 2B CPU, A | 24.5 s | **60 s (timed out)** | 4.25 s | 29.1 s | 33.7 s | 4 | 1 | 55/60 | 59/60 |
| 2B CPU, B | 1.6 s | 4.01 s | 0.70 s | 1.79 s | 3.75 s | 0 | 0 | 56/60 | 60/60 |
| 0.8B GPU, A | 0.7 s | 0.43 s | 0.51 s | 3.50 s | 3.85 s | 0 | 3 | 44/60 | 44/60 |
| 0.8B GPU, B | 0.5 s | 0.20 s | 0.15 s | 0.31 s | 0.94 s | 0 | 0 | 58/60 | 60/60 |
| 0.8B CPU, A | 0.9 s | 2.82 s | 2.09 s | 3.06 s | 8.09 s | 1 | 1 | 48/60 | 48/60 |
| 0.8B CPU, B | 0.9 s | 1.93 s | 0.34 s | 0.65 s | 2.05 s | 0 | 0 | 58/60 | 60/60 |

¹ `--spec-type ngram-cache --spec-draft-n-max 32`, which the app turns on by default (`modelManagerBridge`); the other arms ran without it.

A second 2B CPU A run (`2b-cpu-A-rerun.jsonl`) was stopped after 3 calls, at load average 197: cold call 53.0 s, then two calls hit the 60 s timeout. The CPU A numbers above are dominated by machine load, but they show the shape: A re-reads about 500 prompt tokens on every call (the mode block changes the end of the system prompt, and this model only reuses its cache from checkpoints), while B's system prompt never changes and is served from cache.

### Pasted text (after `finalize`), 2B

Scored on the text that would be pasted. 2 of the 60 runs per arm are the filler-only prompt (`um uh`), which pastes unchanged and no instruction by design. The only outputs whose final text differs between guard versions are `g5-04`/`g5-05` (fallback vs model text); none of the scores below change with it.

| | A, GPU | A, CPU | B, GPU | B, CPU |
|---|---|---|---|---|
| Numbers, paths, names, URLs, quoted text kept | 60/60 | 60/60 | 60/60 | 60/60 |
| Instruction present, word for word | 58/60 | 58/60 | 58/60 | 58/60 |
| Same instruction sentence pasted twice | **6** | **5** | 0 | 0 |
| One paragraph, no trailing newline | 60/60 | 60/60 | 60/60 | 60/60 |
| Under the 700-character paste target | 58/60 | 58/60 | 58/60 | 58/60 |
| State words added | 0 | 0 | 0 | 0 |

- The two over 700 characters are the 790-character dictation (`g5-05`); the transcript alone is over the target.
- **A's duplicates:** for Swarm and Simplify the 2B model often writes only the instruction's first sentence; the intent check sees most of it missing and appends the whole snippet, so the first sentence appears twice.
- **A rewrote meaning once:** `g1-05` simplify became "Use the useCartTotal hook to re-render 12 times on every keystroke", which the guard accepted. B cleaned the same prompt correctly.
- **B dropped words once:** `g2-03` lost "or is that a mistake" in both modes, which the guard accepted (word overlap 0.83).
- **Neither cleans spoken self-corrections well:** "three tabs wait no four tabs" (`g4-01`) and "also the footer no actually just the header" (`g4-05`) were kept as spoken in all 4 B runs and in 3 of 4 A runs on the GPU (2 of 4 on CPU). B leaves the literal word "period" in `g4-03`.

### 0.8B

- **B:** the guard passes every output, but in 52 of 60 the output is word for word the transcript (no fillers removed, mostly no capitals or punctuation). The pasted text is then raw transcript + snippet, the same as with the model off, at the cost of 0.6 GB of RAM and a model load.
- **A:** 44/60 guard pass on the GPU (48/60 on CPU), 3 replies cut off on the GPU, and the failures are the ones the research predicted: it narrates ("The speaker migrated three API routes…"), adds content ("ensuring the session expires after 1 hour"), changes meaning ("correctly rejects any dates after the 28th"), and leaks the rules ("as plain first-person sentences to the AI the speaker is prompting"). The guard catches most of these but not all.
- **Verdict:** 0.8B is not usable for this job. **"Model off, snippet only" is the honest weak-machine setting.** Keep 0.8B out of the recommended list.

## Decision

**Default: strategy B** (the model only cleans, code appends the snippet). On the same prompts B is as good on every scored item, never pastes a sentence twice, and is 3× faster on the GPU (p50 0.51 s vs 1.59 s) and about 6× faster per warm call on a loaded CPU, because its system prompt never changes and stays cached. A's one advantage, sometimes resolving a spoken self-correction (1 of 4 runs on the GPU, 2 of 4 on CPU), does not outweigh the duplicates and the meaning change.

What changed in code:

- `modeBlock` returns `null`, so the model never receives the instruction. Strategy A is not kept as a setting: keeping it would cost the intent-check and wrapper code for a path the data says is worse. It is in git history (commit b41c685) and reproducible with the script there (`scripts/pe-eval-rewrite.mjs <url> A`).
- `finalize`: valid model output + snippet appended in code, `via: "llm"`. A rejected or missing reply pastes the transcript + snippet, `via: "snippet"`, as before.

**Shipped path re-run:** after the change, the 2B on the GPU through the final `finalize` (`2b-gpu-final.jsonl`): guard 60/60, 58 `llm` + 2 filler-only `passthrough`, instruction word for word in 58/60, one paragraph 60/60, cold 0.92 s, warm p50 0.40 s, p95 0.64 s.

**Owner check:** CLAUDE.md says "A mode becomes hidden instructions to the local rewrite model, or a fixed snippet if the model is off." With B, the mode is always the fixed snippet and the model only cleans. That rule's wording needs the owner's sign-off or an edit.

## Guard calibration

Over all 2B outputs (240 across both strategies and both devices), the numeric thresholds were never close: cleaned-to-spoken word ratio 0.80–1.20 (limits 0.5–1.5), word overlap at least 0.78 (limit 0.7), total length at most 0.83 of its limit, added words at least 2.3 under their allowance. The data gives no reason to move them, so they stay. Two rules produced every false reject and were changed:

| Rule | False rejects seen | Change |
|---|---|---|
| `opener` | 2B, B, `g5-05` ×2: "so here's the whole picture…" cleaned to "Here's the whole picture…" | An opener passes only when the output's first three words are the transcript's opening words (after at most two leading words, such as "so" or "um"). The 0.8B's "Here's the cleaned transcript: …" for the same dictation is still rejected. |
| `echoed_tag` | 2B, A and B, `g5-04` ×2: the speaker dictated `</transcript>` | Rejected only when the output has more transcript tags than the transcript. |

With the change, 2B guard pass is 60/60 in every arm except CPU A (59/60), whose one miss is a cut-off reply. The change lets through no 0.8B output the old guard caught: 0.8B A stays at 44/60 (GPU) and 48/60 (CPU).

## Not tested

- **No Windows**, and no weak hardware (no 8 GB machine, no CPU-only laptop). The CPU-only arms ran on an M5 Max under heavy load from other processes, which is neither a clean CPU number nor a stand-in for a weak laptop.
- The app's pre-warm at hotkey press (the cold column has none), the idle unload and reload, and the full app path (Electron, real paste).
- The prompt-lookup flags on CPU, and on the 0.8B.
- `cache_prompt` off, run-to-run variance, `repeat_penalty`, and the compact-system-prompt arm (O7).
- A blind human compare of A vs B outputs; the scoring above is automatic plus a read of every 0.8B GPU A output and of the 2B outputs the checks flagged.
- Non-English dictation: one Spanish prompt; it gets an English instruction appended, as documented.
