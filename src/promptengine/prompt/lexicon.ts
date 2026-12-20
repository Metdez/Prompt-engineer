const STATE_STEMS = [
  'angry', 'anger', 'mad', 'furious', 'irritated', 'frustrat',
  'happy', 'glad', 'joy', 'delight',
  'sad', 'unhappy', 'depressed', 'miserable',
  'excited', 'thrilled', 'pumped',
  'calm', 'relax', 'peaceful',
  'stressed', 'anxious', 'worried', 'nervous',
  'confused', 'lost', 'puzzled',
  'determin', 'resolv', 'committed',
  'you seem', 'you sound', 'you appear',
  'it seems like you', 'sounds like you',
  'i can tell you', 'i notice you',
  'your tone', 'your voice',
  'in a .* mood', 'feeling',
  'emotion', 'emotional',
  'aggressiv', 'hostile', 'venom',
  'positive energy', 'negative energy',
  'good vibe', 'bad vibe',
  'state of mind', 'mental state',
  'body language', 'facial expression',
  'gestur', 'hand signal',
  'volume level', 'loudness',
  'motion level', 'movement',
];

const COMPILED = STATE_STEMS.map((s) =>
  new RegExp(`\\b${s}\\b`, 'i'),
);

export function containsStateLanguage(text: string): boolean {
  return COMPILED.some((re) => re.test(text));
}

export function findStateTerms(text: string): string[] {
  const found: string[] = [];
  for (const re of COMPILED) {
    const m = text.match(re);
    if (m) found.push(m[0]);
  }
  return found;
}
