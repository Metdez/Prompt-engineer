import { containsStateLanguage } from './lexicon.ts';
import { normalize } from './normalize.ts';

export interface GuardResult {
  ok: boolean;
  text: string;
  reason?: string;
}

const BALLOON_RATIO = 4;
const MIN_CONTENT_WORDS = 2;

export function guard(
  rawTranscript: string,
  llmText: string,
  snippet: string,
): GuardResult {
  const clean = normalize(llmText);

  if (clean.length === 0) {
    return { ok: false, text: '', reason: 'empty_output' };
  }

  if (containsStateLanguage(clean)) {
    return { ok: false, text: clean, reason: 'state_language_detected' };
  }

  const rawWords = tokenize(rawTranscript);
  const outWords = tokenize(clean);

  if (rawWords.length >= MIN_CONTENT_WORDS && outWords.length > rawWords.length * BALLOON_RATIO) {
    return { ok: false, text: clean, reason: 'ballooned' };
  }

  const rawNumbers = extractNumbers(rawTranscript);
  const outNumbers = extractNumbers(clean);
  for (const n of rawNumbers) {
    if (!outNumbers.includes(n)) {
      return { ok: false, text: clean, reason: `dropped_number:${n}` };
    }
  }

  const rawPaths = extractPaths(rawTranscript);
  const outPaths = extractPaths(clean);
  for (const p of rawPaths) {
    if (!outPaths.includes(p)) {
      return { ok: false, text: clean, reason: `dropped_path:${p}` };
    }
  }

  const snippetContent = tokenize(snippet);
  const tail = outWords.slice(-snippetContent.length);
  const overlap = snippetContent.filter((w) => tail.includes(w)).length;
  const intentPresent = snippetContent.length === 0 || overlap / snippetContent.length >= 0.5;

  return { ok: true, text: clean, reason: intentPresent ? undefined : 'intent_missing' };
}

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/\w+/g) ?? [];
}

function extractNumbers(text: string): string[] {
  return text.match(/\d+(?:\.\d+)?/g) ?? [];
}

function extractPaths(text: string): string[] {
  return text.match(/(?:~|\/|\.\.?)\/[\w./-]+|[A-Z]:\\[\w.\\-]+/g) ?? [];
}
