// PRMT-03 word list. This is the one file allowed to hold these words: it exists to keep
// them out of everything else. A term counts only when the app or the model ADDED it;
// the user's own words pass through untouched.

// Matched as word prefixes ("frustrat" matches "frustrated").
const STEMS = [
  "angr",
  "annoy",
  "frustrat",
  "irritat",
  "upset",
  "furious",
  "anxious",
  "anxiet",
  "worried",
  "nervous",
  "stress",
  "excit",
  "happy",
  "happi",
  "pleased",
  "delight",
  "confus",
  "puzzl",
  "emotion",
  "feeling",
  "mood",
  "shout",
  "yell",
  "loud",
  "animated",
  "emphatic",
  "camera",
  "webcam",
  "gesture",
  "frown",
  "smil",
  "grin",
  "impatien",
  "agitat",
  "calm",
];

// Matched as whole words only, so "brow" never matches "browser" or "nod" "node".
const WORDS = [
  "sad",
  "mad",
  "tone",
  "tones",
  "brow",
  "brows",
  "nod",
  "nods",
  "nodded",
  "nodding",
  "tilt",
  "tilted",
  "tilting",
  "detected",
  "signal",
  "signals",
  "mode",
  "modes",
  "expression",
  "expressions",
  "face",
  "facial",
  "voice",
];

const PHRASES = [
  "you seem",
  "you sound",
  "you appear",
  "you look",
  "i can tell",
  "i noticed",
  "sounds like you",
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERNS = [
  ...STEMS.map((s) => new RegExp(`\\b${escape(s)}[a-z]*`, "g")),
  ...WORDS.map((w) => new RegExp(`\\b${escape(w)}\\b`, "g")),
  ...PHRASES.map((p) => new RegExp(`\\b${p.split(" ").map(escape).join("\\s+")}\\b`, "g")),
];

/** Every listed term found in the text, lower-cased, as written. */
export function stateTerms(text: string): string[] {
  const lower = text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");
  return [...new Set(PATTERNS.flatMap((re) => lower.match(re) ?? []))];
}

/** Terms in `output` that `input` did not already contain. */
export function novelStateTerms(input: string, output: string): string[] {
  const own = new Set(stateTerms(input));
  return stateTerms(output).filter((t) => !own.has(t));
}

/** For the self-test only: one sample term per list, so the list can never silently go empty. */
export const LEXICON_SAMPLES = [STEMS[1], WORDS[3], PHRASES[1]];
