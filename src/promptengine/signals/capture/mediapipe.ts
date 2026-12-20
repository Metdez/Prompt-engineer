import type { FaceResultLike } from '../face.ts';
import type { GestureResultLike } from '../hand.ts';

// One long-lived FaceLandmarker and GestureRecognizer on the CPU delegate, in VIDEO mode.

export type Frame = TexImageSource;

export interface VisionTasks {
  face(frame: Frame): FaceResultLike | null;
  hand(frame: Frame): GestureResultLike | null;
  /** One still picture in IMAGE mode (no tracking carried over); the hand task returns to VIDEO mode after. */
  handImage(frame: Frame): Promise<GestureResultLike | null>;
  close(): void;
}

export interface VisionAssets {
  /** Directory holding vision_wasm_internal.{js,wasm}; must be app-local, never http(s). */
  wasmBase: string;
  faceModel: Uint8Array;
  handModel: Uint8Array;
}

/**
 * Guards one MediaPipe call: timestamps always strictly increase (a single
 * non-increasing one breaks the graph for good), any throw marks the task
 * dead so it is never called again, and nothing runs after close() (that
 * aborts the wasm instance).
 */
export function guardTask<R>(
  call: (frame: Frame, ts: number) => R,
  close: () => void,
  now: () => number,
): { run(frame: Frame): R | null; close(): void } {
  let last = -Infinity;
  let dead = false;
  let closed = false;
  return {
    run(frame) {
      if (dead) return null;
      last = Math.max(now(), last + 1);
      try {
        return call(frame, last);
      } catch (error) {
        dead = true; // shortcut: a dead task stays off until loadVision() runs again; the integration ticket decides when
        console.warn("Prompt Engine: a vision task stopped after an error and returns nothing until reload:", error);
        return null;
      }
    },
    close() {
      if (closed) return;
      closed = dead = true;
      try {
        close();
      } catch {
        // close() can throw on a broken graph (MediaPipe #6433); nothing to recover.
      }
    },
  };
}

export function assertLocalBase(base: string): void {
  if (/^(https?:)?\/\//i.test(base)) throw new Error(`MediaPipe wasm must be app-local, got ${base}`);
}

export async function loadVision(assets: VisionAssets, now: () => number = () => performance.now()): Promise<VisionTasks> {
  assertLocalBase(assets.wasmBase);
  const { FilesetResolver, FaceLandmarker, GestureRecognizer } = await import('@mediapipe/tasks-vision');
  // Never call forVisionTasks() bare: with no base it loads from the gstatic CDN.
  const fileset = await FilesetResolver.forVisionTasks(assets.wasmBase);
  const face = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetBuffer: assets.faceModel, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
  let hand;
  try {
    hand = await GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: assets.handModel, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
    });
  } catch (e) {
    try { face.close(); } catch { /* already broken */ }
    throw e;
  }
  const f = guardTask((frame, ts) => face.detectForVideo(frame, ts), () => face.close(), now);
  const h = guardTask((frame, ts) => hand.recognizeForVideo(frame, ts), () => hand.close(), now);
  let closed = false;
  return {
    face: f.run,
    hand: h.run,
    async handImage(frame) {
      if (closed) return null;
      try {
        await hand.setOptions({ runningMode: 'IMAGE' });
        try {
          return hand.recognize(frame);
        } finally {
          await hand.setOptions({ runningMode: 'VIDEO' });
        }
      } catch {
        return null;
      }
    },
    close() {
      closed = true;
      f.close();
      h.close();
    },
  };
}

// Served from disk by the main process (src/promptengine/main/privacy.js); never a CDN.
const ASSET_BASE = 'pe-asset://mediapipe';

/** The installed app's MediaPipe: runtime and both models from ASSET_BASE. */
export async function loadBundledVision(): Promise<VisionTasks> {
  const bytes = async (name: string) => {
    const res = await fetch(`${ASSET_BASE}/${name}`);
    if (!res.ok) throw new Error(`MediaPipe asset ${name}: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  };
  return loadVision({
    wasmBase: `${ASSET_BASE}/wasm`,
    faceModel: await bytes('face_landmarker.task'),
    handModel: await bytes('gesture_recognizer.task'),
  });
}
