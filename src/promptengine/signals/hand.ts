// Structural subset of MediaPipe's GestureRecognizerResult.
export interface GestureResultLike {
  landmarks: { x: number; y: number }[][];
  gestures: { categoryName: string; score: number }[][];
  handedness?: { categoryName: string }[][];
}

export interface HandFeatures {
  /** 21 landmarks flattened as x0,y0,x1,y1,... in normalised image units. */
  landmarks: number[];
  /** The built-in MediaPipe label, unconfirmed (holding it steady is checked later). */
  gesture: { id: string; score: number } | null;
  wrist: { x: number; y: number };
  /** MediaPipe's label for this hand, when it gave one. */
  handedness?: 'Left' | 'Right';
}

/** The hand with the highest top-gesture score; null when no hand. "None" becomes a null gesture. */
export function handFeatures(r: GestureResultLike): HandFeatures | null {
  let best = -1;
  for (let i = 0; i < r.landmarks.length; i++) {
    if (best < 0 || (r.gestures[i]?.[0]?.score ?? 0) > (r.gestures[best]?.[0]?.score ?? 0)) best = i;
  }
  const marks = r.landmarks[best];
  if (!marks || marks.length === 0) return null;
  const top = r.gestures[best]?.[0];
  const named = top && top.categoryName !== 'None' ? top : null;
  const side = r.handedness?.[best]?.[0]?.categoryName;
  return {
    ...(side === 'Left' || side === 'Right' ? { handedness: side } : {}),
    landmarks: marks.flatMap((p) => [p.x, p.y]),
    gesture: named ? { id: named.categoryName, score: named.score } : null,
    wrist: { x: marks[0].x, y: marks[0].y },
  };
}

/** Wrist speed in face-widths per second; null when it cannot be scaled. */
export function handSpeed(
  prev: { x: number; y: number },
  next: { x: number; y: number },
  dtMs: number,
  faceWidth: number,
): number | null {
  if (dtMs <= 0 || faceWidth <= 0) return null;
  return Math.hypot(next.x - prev.x, next.y - prev.y) / faceWidth / (dtMs / 1000);
}
