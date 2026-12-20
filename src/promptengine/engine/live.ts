export interface LiveLeader {
  mode: string | null;
  confidence: number;
  firedFromGesture: boolean;
}

export function holdLeader(
  prev: LiveLeader,
  next: LiveLeader,
  switchMargin = 0.2,
): LiveLeader {
  if (next.mode === null) return prev;
  if (prev.mode === null) return next;
  if (next.firedFromGesture) return next;
  if (next.confidence >= prev.confidence + switchMargin) return next;
  return prev;
}
