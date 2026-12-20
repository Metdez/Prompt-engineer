export { createDecide, type DecisionTrace, type ModeScore, type SignalTrace } from './decide.ts';
export { holdLeader, type LiveLeader } from './live.ts';
export { DEFAULT_RULES, DEFAULT_PRIORITY, DEFAULT_GESTURE_MAP, kOf, uMap, type Rules, type ModeRule, type SignalDef } from './defaults.ts';
export { quantileUnsorted, sustainedPeak, nodAmplitude, longestPause, heldMs } from './aggregate.ts';

import { createDecide } from './decide.ts';
import { DEFAULT_RULES } from './defaults.ts';

const engine = createDecide(DEFAULT_RULES);
export const decide = engine.decide;
export const explain = engine.explain;
