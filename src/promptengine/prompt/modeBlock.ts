import type { Snippets } from '../contracts.ts';

export function modeBlock(mode: string | null, snippets: Snippets): string | null {
  if (!mode) return null;
  const snippet = snippets[mode];
  if (!snippet) return null;
  return `[MODE_INSTRUCTION]\n${snippet}\n[/MODE_INSTRUCTION]`;
}

export const USER_FOOTER_WITH_MODE =
  'Output the cleaned transcript followed by the added instruction, as one paragraph.';

export const USER_FOOTER_DEFAULT =
  'Output only the cleaned transcript.';
