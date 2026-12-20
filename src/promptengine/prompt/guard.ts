// PRMT-05: reject model output that answers instead of rewriting, balloons, shrinks,
// drops numbers / names / paths / URLs, or leaks the hidden instruction. Pure.
// Thresholds checked on the 2026-12 eval (docs/eval/rewrite-2026-12.md): no 2B output came near them.
import { novelStateTerms } from "./lexicon.ts";

export type GuardResult = { ok: boolean; reason?: GuardReason };
export type GuardReason =
  | "empty"
  | "think_leak"
  | "echoed_tag"
  | "opener"
  | "length"
  | "lost_token"
  | "overlap"
  | "novel_tokens"
  | "duplicated"
  | "state_term";

export const FILLERS = new Set(["um", "uh", "er", "erm", "ah", "hmm", "mm", "mhm"]);
// Words a cleanup may add or drop freely.
const FUNCTION_WORDS = new Set(
  (
    "a an the and or but so to of in on at for with by from is are was were be been it its this that " +
    "these those i me my we our you your he she they them their what which who how why when where " +
    "do does did not no can could will would should please just then also as if into about up out " +
    "like okay ok well yeah right actually basically really there here have has had am"
  ).split(" ")
);
const OPENERS = /^(sure|here|i'll|i will|certainly|of course|as an ai|okay|ok)\b/i;

export const words = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? [];

const contentWords = (s: string) =>
  words(s).filter((w) => !FILLERS.has(w) && !FUNCTION_WORDS.has(w));

// Numbers, URLs, paths, file names and code identifiers: must survive exactly.
export function protectedTokens(transcript: string): string[] {
  const out: string[] = [];
  for (const raw of transcript.split(/\s+/)) {
    const t = raw.replace(/^[("'`[{<]+/, "").replace(/[)"'`\]}>.,;:!?]+$/, "");
    if (
      /\d/.test(t) ||
      /^https?:\/\//i.test(t) ||
      /[/\\]/.test(t) ||
      /\w\.[a-z0-9]{1,5}$/i.test(t) ||
      /[a-z][A-Z]/.test(t) ||
      /\w_\w/.test(t)
    )
      out.push(t);
  }
  for (const m of transcript.matchAll(/"([^"]+)"/g)) out.push(m[1].trim());
  return out.filter(Boolean);
}

function isDuplicated(transcript: string, output: string): boolean {
  const toks = words(output);
  const half = toks.length / 2;
  if (!Number.isInteger(half) || half < 6) return false;
  if (!toks.slice(0, half).every((t, i) => t === toks[i + half])) return false;
  // A speaker who really said it twice has most of the words twice in the transcript.
  return words(transcript).length < toks.length * 0.75;
}

export function guard(transcript: string, output: string, snippet: string): GuardResult {
  const fail = (reason: GuardReason): GuardResult => ({ ok: false, reason });
  const out = output.trim();
  if (!out) return fail("empty");
  if (/<\/?think>/i.test(out)) return fail("think_leak");
  // Tags and openers the speaker dictated are content, not leaks (eval 2026-12).
  const tags = (s: string) => s.match(/<\/?transcript>/gi)?.length ?? 0;
  if (tags(out) > tags(transcript)) return fail("echoed_tag");
  const opener = out.match(OPENERS);
  // Said by the speaker: the output's first three words open the transcript, after at most a filler or two.
  const head = (s: string, n: number) => ` ${words(s).slice(0, n).join(" ")} `;
  if (opener && !head(transcript, 5).includes(head(out, 3))) return fail("opener");

  const said = new Set(words(transcript));
  const snip = new Set(words(snippet));
  const spoken = contentWords(transcript);
  // The cleaned part: output words that are not only there because of the snippet.
  const cleaned = words(out).filter((w) => said.has(w) || !snip.has(w));
  const cleanedContent = cleaned.filter((w) => !FILLERS.has(w) && !FUNCTION_WORDS.has(w));
  const spokenCount = spoken.length;
  if (
    cleanedContent.length > spokenCount * 1.5 + 4 ||
    cleanedContent.length < spokenCount * 0.5 - 1 ||
    words(out).length > words(transcript).length * 1.5 + snip.size + 20
  )
    return fail("length");

  const flat = out.replace(/`/g, "");
  const lower = flat.toLowerCase();
  if (protectedTokens(transcript).some((t) => !lower.includes(t.toLowerCase())))
    return fail("lost_token");

  const outSet = new Set(words(out));
  const uniqueSpoken = [...new Set(spoken)];
  if (
    uniqueSpoken.length &&
    uniqueSpoken.filter((w) => outSet.has(w)).length / uniqueSpoken.length < 0.7
  )
    return fail("overlap");

  const novel = cleanedContent.filter((w) => !said.has(w) && !snip.has(w));
  if (novel.length > 3 + 0.1 * cleanedContent.length) return fail("novel_tokens");

  if (isDuplicated(transcript, out)) return fail("duplicated");
  if (novelStateTerms(transcript, out).length) return fail("state_term");
  return { ok: true };
}
