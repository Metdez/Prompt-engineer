// K4 facade: the ONLY Prompt Engine module upstream code imports.
// Every method catches its own failures and returns the pass-through value,
// so upstream dictation, cleanup and paste behave exactly as before.
import {
  DEFAULT_GESTURE_MAP,
  DEFAULT_PRIORITY,
  type DecideMode,
  type LiveState,
  type ModeDecision,
  type PESettings,
  type PromptEngineHost,
  type PromptLayer,
  type PromptResult,
  type SignalTimeline,
} from "./contracts.ts";

export interface HostParts {
  /** Current K5 settings, or null when none are stored. */
  settings: () => Partial<PESettings> | null;
  /** Signal capture: opens camera and meters on start; stop releases them and returns the recording's timeline. */
  capture: { start: (settings: Partial<PESettings>) => void; stop: () => SignalTimeline };
  decide: DecideMode;
  prompt: PromptLayer;
}

const NONE: ModeDecision = { mode: "none", confidence: 0, evidence: [], sensitivity: 0.6 };
const EMPTY_TIMELINE: SignalTimeline = { camera: "off", durationMs: 0, frames: [] };
const SETTINGS_KEY = "pe.settings.v1";

const DEFAULT_PARTS: HostParts = {
  settings: () => JSON.parse(globalThis.localStorage?.getItem(SETTINGS_KEY) ?? "null"),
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

export function createHost(given: Partial<HostParts> = {}): PromptEngineHost {
  const parts = { ...DEFAULT_PARTS, ...given };
  const listeners = new Set<(state: LiveState) => void>();
  let active = false;
  let decision = NONE;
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

  // shortcut: reports camera off / "none" only; capture feeds live state when it lands.
  const emit = () => {
    const state: LiveState = { camera: "off", armed: "none" };
    for (const cb of listeners) guard("subscriber", () => cb(state));
  };

  return {
    begin() {
      last = null;
      decision = NONE;
      const s = settings();
      if (active || !s) return;
      active = true;
      guard("capture start", () => parts.capture.start(s));
      emit();
    },

    end() {
      if (!active) return;
      active = false;
      let timeline = EMPTY_TIMELINE;
      guard("capture stop", () => {
        timeline = parts.capture.stop() ?? EMPTY_TIMELINE;
      });
      const s = settings();
      if (s) {
        guard("decide", () => {
          decision =
            parts.decide(timeline, {
              sensitivity: s.sensitivity ?? 0.6,
              gestureMap: s.gestureMap ?? { ...DEFAULT_GESTURE_MAP },
              disabled: s.disabled ?? [],
              priority: [...DEFAULT_PRIORITY],
            }) ?? NONE;
        });
      }
      emit();
    },

    async modeBlock() {
      const s = settings();
      if (!s) return null;
      try {
        const block = parts.prompt.modeBlock(decision, s.snippets ?? {});
        return typeof block === "string" && block ? block : null;
      } catch (error) {
        skipped("modeBlock", error);
        return null;
      }
    },

    async finalize({ rawTranscript, llmText }) {
      const result = (text: string, via: PromptResult["via"]): PromptResult =>
        (last = { text, rawTranscript, decision, via, at: Date.now() });
      const passthrough = () => result(llmText ?? rawTranscript, "passthrough");
      const s = settings();
      if (!s) return passthrough();
      try {
        const final = parts.prompt.finalize({
          rawTranscript,
          llmText,
          decision,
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

// The app's instance; later phases inject the real capture, engine and prompt layer.
export const promptEngine = createHost();
