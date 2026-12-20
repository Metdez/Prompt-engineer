// K4 facade: the ONLY Prompt Engine module upstream code imports.
// Every method catches its own failures and returns the pass-through value,
// so upstream dictation, cleanup and paste behave exactly as before.
import {
  DEFAULT_GESTURE_MAP,
  DEFAULT_PRIORITY,
  type CameraState,
  type DecideMode,
  type EngineConfig,
  type FrameFeatures,
  type LiveState,
  type ModeDecision,
  type PESettings,
  type PromptEngineHost,
  type PromptLayer,
  type PromptResult,
  type SignalTimeline,
} from "./contracts.ts";
import { holdLeader } from "./engine/live.ts";
import { normalize } from "./prompt/normalize.ts";
import { composeParts } from "./compose.ts";

/** What capture reports while recording: a camera state change, or one new frame. */
export type LiveUpdate = { camera: CameraState } | { frame: FrameFeatures };

export interface HostParts {
  /** Current K5 settings, or null when none are stored. */
  settings: () => Partial<PESettings> | null;
  /** Signal capture: opens camera and meters on start; stop releases them and returns the recording's timeline. */
  capture: {
    start: (settings: Partial<PESettings>, live: (update: LiveUpdate) => void, micDeviceId: string | null) => void;
    stop: () => SignalTimeline;
  };
  decide: DecideMode;
  prompt: PromptLayer;
}

const NONE: ModeDecision = { mode: "none", confidence: 0, evidence: [], sensitivity: 0.6 };
const EMPTY_TIMELINE: SignalTimeline = { camera: "off", durationMs: 0, frames: [] };
const LIVE_EVERY_MS = 500; // how often the pill's leading mode is re-decided while recording

const DEFAULT_PARTS: HostParts = {
  settings: () => null,
  capture: { start() {}, stop: () => EMPTY_TIMELINE },
  decide: () => NONE,
  prompt: {
    modeBlock: () => null,
    finalize: ({ rawTranscript, llmText }) => ({
      text: llmText ?? rawTranscript,
      via: "passthrough",
    }),
  },
};

function skipped(step: string, error: unknown) {
  console.warn(
    `Prompt Engine: ${step} skipped, upstream text kept:`,
    (error as Error)?.message ?? error
  );
}

const engineConfig = (s: Partial<PESettings>): EngineConfig => ({
  sensitivity: s.sensitivity ?? 0.6,
  gestureMap: s.gestureMap ?? { ...DEFAULT_GESTURE_MAP },
  disabled: s.disabled ?? [],
  priority: [...DEFAULT_PRIORITY],
  cues: s.cues === true, // off unless the user turns it on: only a hand sign adds to the prompt
});

/** What put a mode in the lead: a held gesture always wins, so the newest sign is named; otherwise the strongest signal. */
function topSignal(d: ModeDecision | null): string | undefined {
  const ev = d && d.mode !== "none" ? d.evidence : [];
  return ([...ev].reverse().find((e) => e.signal.startsWith("gesture:")) ?? [...ev].sort((a, b) => b.u - a.u)[0])?.signal;
}

const alsoKey = (d: ModeDecision | null) => (d?.also ?? []).join(",");

export function createHost(given: Partial<HostParts> = {}): PromptEngineHost {
  const parts = { ...DEFAULT_PARTS, ...given };
  const listeners = new Set<(state: LiveState) => void>();
  let active = false;
  let session = 0; // bumps on every begin, so a late report from an old capture is ignored
  let snapshot: Partial<PESettings> | null = null; // settings as they were at begin()
  // The last ended recording, frozen at end(). A new begin() leaves it alone, so a paste that lands
  // after the next recording started still gets its own recording's mode.
  let timeline: SignalTimeline | null = null;
  let endedSettings: Partial<PESettings> | null = null;
  let decision: ModeDecision | null = null; // decided once per recording, on first use after end()
  let camera: CameraState = "off";
  let frames: FrameFeatures[] = [];
  let leader: ModeDecision | null = null;
  let liveAt = 0;
  let last: PromptResult | null = null;

  const settings = (): Partial<PESettings> | null => {
    try {
      const s = parts.settings();
      return s?.enabled === true ? s : null;
    } catch (error) {
      skipped("settings", error);
      return null;
    }
  };

  const guard = (step: string, fn: () => void) => {
    try {
      fn();
    } catch (error) {
      skipped(step, error);
    }
  };

  const emit = () => {
    const detected = topSignal(leader);
    const also = leader?.also?.length ? { also: [...leader.also] } : {};
    const state: LiveState = { camera, armed: leader?.mode ?? "none", ...also, ...(detected ? { detected } : {}) };
    for (const cb of listeners) guard("subscriber", () => cb(state));
  };

  const decided = (): ModeDecision => {
    if (decision) return decision;
    decision = NONE;
    if (timeline && endedSettings) {
      const [t, s] = [timeline, endedSettings];
      guard("decide", () => {
        decision = parts.decide(t, engineConfig(s)) ?? NONE;
      });
    }
    return decision;
  };

  const onLive = (id: number) => (update: LiveUpdate) => {
    if (!active || id !== session || !snapshot) return;
    if ("camera" in update) {
      camera = update.camera;
      return emit();
    }
    frames.push(update.frame);
    if (frames.length > 2400) frames = frames.slice(-1200); // decide only reads the newest 1200
    if (update.frame.t - liveAt < LIVE_EVERY_MS) return;
    liveAt = update.frame.t;
    const s = snapshot;
    guard("live decide", () => {
      const next = parts.decide({ camera, durationMs: liveAt, frames }, engineConfig(s));
      const prev = leader;
      leader = holdLeader(prev, next);
      if (leader.mode !== prev?.mode || topSignal(leader) !== topSignal(prev) || alsoKey(leader) !== alsoKey(prev)) emit();
    });
  };

  return {
    begin(options) {
      last = null;
      const s = settings();
      if (active || !s) return;
      active = true;
      snapshot = s;
      session += 1;
      camera = "off";
      frames = [];
      leader = null;
      liveAt = 0;
      guard("capture start", () => parts.capture.start(s, onLive(session), options?.micDeviceId ?? null));
      emit();
    },

    end() {
      if (!active) return;
      active = false;
      decision = null;
      endedSettings = snapshot;
      timeline = EMPTY_TIMELINE;
      guard("capture stop", () => {
        timeline = parts.capture.stop() ?? EMPTY_TIMELINE;
      });
      camera = "off";
      leader = null;
      frames = [];
      emit();
    },

    async modeBlock() {
      const s = settings();
      if (!s) return null;
      try {
        const block = parts.prompt.modeBlock(decided(), s.snippets ?? {});
        return typeof block === "string" && block ? block : null;
      } catch (error) {
        skipped("modeBlock", error);
        return null;
      }
    },

    async finalize({ rawTranscript, llmText }) {
      const s = settings();
      const d = s ? decided() : NONE;
      // Enabled: one paragraph, no trailing newline, on every path. Disabled: upstream's text, byte for byte.
      const result = (text: string, via: PromptResult["via"]): PromptResult => {
        const r: PromptResult = { text: s ? normalize(text) : text, rawTranscript, decision: d, via, at: Date.now() };
        if (s) last = r; // disabled: Prompt Engine did nothing, so there is no last result
        return r;
      };
      const passthrough = () => result(llmText ?? rawTranscript, "passthrough");
      if (!s) return passthrough();
      try {
        const final = parts.prompt.finalize({
          rawTranscript,
          llmText,
          decision: d,
          overrides: s.snippets ?? {},
        });
        if (typeof final?.text !== "string") throw new Error("prompt layer returned no text");
        return result(final.text, final.via);
      } catch (error) {
        skipped("finalize", error);
        return passthrough();
      }
    },

    lastResult: () => last,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// The app's instance, with the real capture, engine and prompt layer (see compose.ts).
export const promptEngine = createHost(composeParts());
