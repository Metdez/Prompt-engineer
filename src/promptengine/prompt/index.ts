import type { PromptLayer, PromptResult } from '../contracts.ts';
import { finalize } from './finalize.ts';
import { modeBlock } from './modeBlock.ts';
import { REWRITE_TIMEOUT_MS } from './callSettings.ts';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export const promptLayer: PromptLayer = async (opts) => {
  const { transcript, mode, snippets, rewrite, timeoutMs } = opts;
  const effectiveTimeout = timeoutMs || REWRITE_TIMEOUT_MS;

  if (!mode) {
    return finalize({ transcript, llmText: null, mode, snippets });
  }

  const block = modeBlock(mode, snippets);
  if (!block) {
    return finalize({ transcript, llmText: null, mode, snippets });
  }

  const system = block;
  const content = transcript;

  let llmText: string | null = null;
  try {
    llmText = await withTimeout(rewrite({ system, content }), effectiveTimeout);
  } catch {
    llmText = null;
  }

  return finalize({ transcript, llmText, mode, snippets });
};

export { finalize } from './finalize.ts';
export { modeBlock, USER_FOOTER_WITH_MODE, USER_FOOTER_DEFAULT } from './modeBlock.ts';
export { normalize, join } from './normalize.ts';
export { guard } from './guard.ts';
export { containsStateLanguage, findStateTerms } from './lexicon.ts';
export { DEFAULT_SNIPPETS, LIBRARY_SNIPPETS } from './snippets.default.ts';
export { REWRITE_TIMEOUT_MS } from './callSettings.ts';
