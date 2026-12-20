// DICT-04: one paragraph, no line break, no trailing newline, on every path (skill blocks excepted, below).

/** Target paste length (research Pitfall 7). A target, not a cut: user words are never truncated. */
export const PASTE_TARGET_CHARS = 700;

const flat = (s: string): string =>
  s
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\s\u0085]+/g, " ")
    .trim();

// Scoped exception (owner, 2026-12-20): a verified skill pasted whole (originals.ts) keeps its own
// lines byte for byte, as its own paragraph. Only the text around it is flattened.
export const SKILL_BLOCK = /(<skill name="[^"\n]*" source="[^"\n]*">\n[\s\S]*?<\/skill>)/;

/** The parts of a finished text outside skill blocks, without the blank line that joins them. */
export const outsideSkills = (s: string): string[] =>
  s
    .split(SKILL_BLOCK)
    .filter((_, i) => i % 2 === 0)
    .map((p) => p.replace(/^\n\n|\n\n$/g, ""))
    .filter(Boolean);

export const normalize = (s: string): string =>
  s
    .split(SKILL_BLOCK)
    .map((part, i) => (i % 2 ? part : flat(part)))
    .filter(Boolean)
    .join("\n\n");

/** Text and snippet in the same paragraph: one sentence end, one space, no blank line. */
export function join(text: string, snippet: string): string {
  const t = normalize(text).replace(/[,;:\s]+$/, "");
  if (!t) return normalize(snippet);
  const ended = /[.!?]["')\]]?$/.test(t) ? t : `${t}.`;
  return normalize(`${ended} ${snippet}`);
}
