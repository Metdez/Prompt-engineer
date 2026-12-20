import { USED_BLENDSHAPES, type FrameFeatures } from '../contracts.ts';

// Structural subset of MediaPipe's FaceLandmarkerResult, so this file needs no MediaPipe import.
export interface FaceResultLike {
  faceLandmarks: { x: number; y: number }[][];
  faceBlendshapes: { categories: { categoryName: string; score: number }[] }[];
  facialTransformationMatrixes: { rows: number; columns: number; data: number[] }[];
}

/** The K1 face, plus the face width (normalised image units) that scales hand speed. */
export type FaceFeatures = NonNullable<FrameFeatures['face']> & { faceWidth: number };

// Outer cheek points of the 478-point mesh.
// shortcut: indices 234/454 are from the mesh map, not checked on a recorded face; confirm with the first real fixture.
const CHEEK_LEFT = 234;
const CHEEK_RIGHT = 454;
const DEG = 180 / Math.PI;

/** First face only; null when no face was found. */
export function faceFeatures(r: FaceResultLike): FaceFeatures | null {
  const marks = r.faceLandmarks[0];
  const matrix = r.facialTransformationMatrixes[0];
  if (!marks || !matrix) return null;
  const scores = new Map((r.faceBlendshapes[0]?.categories ?? []).map((c) => [c.categoryName, c.score]));
  const blendshapes = Object.fromEntries(USED_BLENDSHAPES.map((n) => [n, scores.get(n) ?? 0]));
  const a = marks[CHEEK_LEFT];
  const b = marks[CHEEK_RIGHT];
  const faceWidth = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  // MediaPipe's face landmarker reports no confidence, so K1's optional field is left out.
  return { blendshapes, headPose: headPose(matrix.data), faceWidth };
}

/**
 * Pitch/yaw/roll in degrees from MediaPipe's 4x4 transform, stored column-major
 * (R[row][col] = data[col*4 + row], translation at 12-14).
 * Sign conventions are not yet checked against a moving head.
 */
export function headPose(data: number[]): { yaw: number; pitch: number; roll: number } {
  const R = (row: number, col: number) => data[col * 4 + row];
  return {
    yaw: Math.atan2(R(0, 2), R(2, 2)) * DEG,
    pitch: Math.asin(-Math.max(-1, Math.min(1, R(1, 2)))) * DEG,
    roll: Math.atan2(R(1, 0), R(1, 1)) * DEG,
  };
}
