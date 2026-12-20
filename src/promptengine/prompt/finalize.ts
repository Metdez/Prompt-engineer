import type { PromptResult, Snippets } from '../contracts.ts';
import { normalize, join } from './normalize.ts';
import { guard } from './guard.ts';
import { containsStateLanguage } from './lexicon.ts';

const FILLER_RE = /^(?:\s*(?:um|uh|er|hmm|ah|oh|like|so|well|yeah|mhm|mm)+[.,]?\s*)+$/i;

export interface FinalizeInput {
  transcript: string;
  llmText: string | null;
  mode: string | null;
  snippets: Snippets;
}

export function finalize(input: FinalizeInput): PromptResult {
  const { transcript, llmText, mode, snippets } = input;
  const snippet = mode ? (snippets[mode] ?? '') : '';

  if (!mode || !snippet) {
    const text = normalize(llmText ?? transcript);
    return {
      final: { kind: 'raw-transcript', text, reason: 'no_mode' },
      pastedText: text,
      validation: { passed: true },
    };
  }

  if (!transcript.trim() || FILLER_RE.test(transcript.trim())) {
    const text = normalize(transcript);
    return {
      final: { kind: 'raw-transcript', text, reason: 'filler_only' },
      pastedText: text,
      validation: { passed: true },
    };
  }

  if (llmText === null) {
    const text = join(normalize(transcript), snippet);
    return {
      final: { kind: 'snippet-appended', text, snippet },
      pastedText: text,
      validation: { passed: true },
    };
  }

  const guardResult = guard(transcript, llmText, snippet);

  if (!guardResult.ok) {
    const text = join(normalize(transcript), snippet);
    return {
      final: { kind: 'snippet-appended', text, snippet },
      pastedText: text,
      validation: { passed: false, reason: guardResult.reason },
    };
  }

  if (guardResult.reason === 'intent_missing') {
    const text = join(guardResult.text, snippet);
    return {
      final: { kind: 'snippet-appended', text, snippet },
      pastedText: text,
      validation: { passed: true },
    };
  }

  if (containsStateLanguage(guardResult.text)) {
    const text = join(normalize(transcript), snippet);
    return {
      final: { kind: 'snippet-appended', text, snippet },
      pastedText: text,
      validation: { passed: false, reason: 'state_language_detected' },
    };
  }

  const text = normalize(guardResult.text);
  return {
    final: { kind: 'rewritten', text },
    pastedText: text,
    validation: { passed: true },
  };
}
