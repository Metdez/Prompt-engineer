// K3 PromptLayer: no hidden block for the model (it only cleans), and the pure
// decision table that turns transcript + model output into the text that gets pasted.
import type { FinalPrompt, ModeDecision, PromptLayer, SnippetOverrides } from "../contracts.ts";
import { FILLERS, guard, words } from "./guard.ts";
import { join, normalize } from "./normalize.ts";
import { snippetFor } from "./snippets.ts";

/** A gesture mapped to a library snippet wins over the decided mode. "none" has no snippet. */
const snippetOf = (d: ModeDecision, overrides: SnippetOverrides) =>
  d.snippet
    ? snippetFor(d.snippet, overrides)
    : d.mode === "none"
      ? null
      : snippetFor(d.mode, overrides);

// Eval 2026-12 (docs/eval/rewrite-2026-12.md): the model only cleans and code appends the
// snippet. Writing the instruction itself was 3x slower and sometimes pasted it twice.
export const modeBlock: PromptLayer["modeBlock"] = () => null;

function decide({
  rawTranscript,
  llmText,
  decision,
  overrides,
}: Parameters<PromptLayer["finalize"]>[0]): FinalPrompt {
  const snippet = snippetOf(decision, overrides);
  // No mode: hand back exactly what upstream would have pasted.
  if (!snippet) return { text: llmText ?? rawTranscript, via: "passthrough" };
  // Nothing but filler: a snippet on its own would be a prompt the user never gave.
  if (!words(rawTranscript).some((w) => !FILLERS.has(w)))
    return { text: normalize(rawTranscript), via: "passthrough" };
  if (llmText === null) return { text: join(rawTranscript, snippet), via: "snippet" };
  const verdict = guard(rawTranscript, llmText, snippet);
  if (!verdict.ok)
    return { text: join(rawTranscript, snippet), via: "snippet", rejected: verdict.reason };
  return { text: join(llmText, snippet), via: "llm" };
}

export const finalize: PromptLayer["finalize"] = (input) => {
  try {
    return decide(input);
  } catch {
    return { text: input.rawTranscript, via: "passthrough", rejected: "internal_error" };
  }
};

export const promptLayer: PromptLayer = { modeBlock, finalize };
