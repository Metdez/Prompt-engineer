// DICT-04: one paragraph, no line break, no trailing newline, on every path.

/** Target paste length (research Pitfall 7). A target, not a cut: user words are never truncated. */
export const PASTE_TARGET_CHARS = 700;

export const normalize = (s: string): string =>
  s
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\s\u0085]+/g, " ")
    .trim();

/** Text and snippet in the same paragraph: one sentence end, one space, no blank line. */
export function join(text: string, snippet: string): string {
  const t = normalize(text).replace(/[,;:\s]+$/, "");
  if (!t) return normalize(snippet);
  const ended = /[.!?]["')\]]?$/.test(t) ? t : `${t}.`;
  return normalize(`${ended} ${snippet}`);
}
