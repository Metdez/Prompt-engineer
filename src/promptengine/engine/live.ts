import type { ModeDecision } from "../contracts.ts";
import { DEFAULT_RULES } from "./defaults.ts";

/**
 * The live pill's leading mode, without flicker. The facade calls decide() on the timeline so far
 * every ~500 ms and passes the result through here. The final decision at key release does not use it.
 */
export function holdLeader(prev: ModeDecision | null, next: ModeDecision, switchMargin = DEFAULT_RULES.liveSwitchMargin): ModeDecision {
  if (!prev || (prev.mode === "none" && !prev.snippet)) return next;
  if (next.mode === prev.mode && next.snippet === prev.snippet) return next;
  if (next.evidence.some((e) => e.signal.startsWith("gesture:"))) return next; // a held gesture always wins
  return next.mode !== "none" && next.confidence >= prev.confidence + switchMargin ? next : prev;
}
