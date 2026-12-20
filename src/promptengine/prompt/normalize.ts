const ZERO_WIDTH_RE = /[\u200B-\u200D\u2060\uFEFF]/g;
const WHITESPACE_RUN_RE = /[\r\n\t\u2028\u2029 ]+/g;

export function normalize(text: string): string {
  return text
    .replace(ZERO_WIDTH_RE, '')
    .replace(WHITESPACE_RUN_RE, ' ')
    .trim();
}

export function join(text: string, snippet: string): string {
  const clean = normalize(text);
  const trimmed = clean.replace(/[,;:\s]+$/, '');
  const needsPeriod = !/[.!?\])"'`]/.test(trimmed);
  const base = needsPeriod ? `${trimmed}.` : trimmed;
  return `${base} ${snippet}`;
}
