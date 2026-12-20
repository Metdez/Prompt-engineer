// The app's real parts for the host: signal capture with the gesture hold check plugged in,
// the mode engine, the prompt layer, and K5 settings from localStorage. Nothing here runs until begin().
import type { GestureTemplate, PESettings } from "./contracts.ts";
import { decide } from "./engine/index.ts";
import { createGestureRecognizer, parseGestureLibrary, type HandObservation } from "./gestures/index.ts";
import type { HostParts, LiveUpdate } from "./host.ts";
import { promptLayer } from "./prompt/index.ts";
import { createCapture, loadVision, type Capture, type CaptureDeps, type VisionAssets } from "./signals/capture/index.ts";
import type { LoudnessBaseline } from "./signals/loudness.ts";

export const SETTINGS_KEY = "pe.settings.v1";
export const LIBRARY_KEY = "pe.gestures.v1";
const BASELINE_KEY = "pe.loudness.v1";
// Served from disk by the main process (src/promptengine/main/privacy.js); never a CDN.
export const ASSET_BASE = "pe-asset://mediapipe";

type Store = Pick<Storage, "getItem" | "setItem">;

/** Test seams: anything not given uses the browser's own. */
export type ComposeEnv = Partial<Omit<CaptureDeps, "onFrame" | "onCameraState" | "onCameraUnavailable" | "confirmGesture">> & {
  storage?: Store;
};

function readJson(store: Store | undefined, key: string): unknown {
  try {
    return JSON.parse(store?.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

async function bytes(name: string): Promise<Uint8Array> {
  const res = await fetch(`${ASSET_BASE}/${name}`);
  if (!res.ok) throw new Error(`MediaPipe asset ${name}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const loadAssets = async (): Promise<VisionAssets> => ({
  wasmBase: `${ASSET_BASE}/wasm`,
  faceModel: await bytes("face_landmarker.task"),
  handModel: await bytes("gesture_recognizer.task"),
});

/** MediaPipe's hands for one tick, in the shape the gesture recogniser reads. */
function observations(r: Parameters<NonNullable<CaptureDeps["confirmGesture"]>>[2], aspect: number): HandObservation[] {
  return (r?.landmarks ?? []).map((landmarks, i) => {
    const top = r?.gestures[i]?.[0];
    return {
      landmarks,
      aspect,
      handedness: r?.handedness?.[i]?.[0]?.categoryName === "Left" ? "Left" : "Right",
      canned: top ? { label: top.categoryName, score: top.score } : null,
    };
  });
}

export function composeParts(env: ComposeEnv = {}): HostParts {
  const store = (): Store | undefined => env.storage ?? globalThis.localStorage;
  let report: (update: LiveUpdate) => void = () => {};
  let recognize = createGestureRecognizer();
  let capture: Capture | null = null;

  const baselines = env.baselines ?? {
    load: (micId: string) => (readJson(store(), BASELINE_KEY) as Record<string, LoudnessBaseline> | null)?.[micId] ?? { samples: [] },
    save(micId: string, b: LoudnessBaseline) {
      try {
        const all = (readJson(store(), BASELINE_KEY) as Record<string, LoudnessBaseline> | null) ?? {};
        store()?.setItem(BASELINE_KEY, JSON.stringify({ ...all, [micId]: b }));
      } catch {
        /* storage full or blocked: the baseline restarts next time */
      }
    },
  };

  const getCapture = () =>
    (capture ??= createCapture({
      media: globalThis.navigator?.mediaDevices,
      loadVision: () => loadAssets().then((assets) => loadVision(assets)),
      ...env,
      baselines,
      onFrame: (frame) => report({ frame }),
      onCameraState: (camera) => report({ camera }),
      onCameraUnavailable: () => {}, // the live state already says "unavailable"; the pill shows it
      confirmGesture: (_raw, t, hands, aspect) => {
        const out = recognize(t, observations(hands, aspect));
        return out && { id: out.id, score: out.score };
      },
    }));

  return {
    settings: () => readJson(store(), SETTINGS_KEY) as Partial<PESettings> | null,
    capture: {
      start(s, live) {
        report = live;
        const raw = store()?.getItem(LIBRARY_KEY);
        const parsed = raw ? parseGestureLibrary(raw) : null;
        const library: GestureTemplate[] = parsed?.ok ? parsed.library.templates : [];
        recognize = createGestureRecognizer({ library }); // one recogniser per recording
        void getCapture()
          .begin({
            cameraEnabled: s.cameraEnabled === true, // privacy default: the camera opens only when switched on
            cameraDeviceId: s.camDeviceId ?? null,
            micDeviceId: null, // shortcut: the meter uses the default mic; pass upstream's selected mic if loudness misfires on a second mic
          })
          .catch(() => {});
      },
      stop: () => {
        const timeline = getCapture().end();
        report = () => {};
        return timeline;
      },
    },
    decide,
    prompt: promptLayer,
  };
}
