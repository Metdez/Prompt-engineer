// K4 facade: the ONLY Prompt Engine module upstream code imports.
// Every method catches its own failures and falls back to the pass-through
// value, so upstream dictation and paste behave exactly as before.
import type {
  CameraState,
  FinalPrompt,
  FrameFeatures,
  LiveState,
  ModeDecision,
  PromptEngineHost,
  SignalTimeline,
} from './contracts.ts';

export interface HostParts {
  isEnabled: () => boolean;
  // Signal capture: opens the camera and meters on start, releases them on stop.
  capture: { start: () => void; stop: () => void };
  // Mode engine: one decision per recording, from the frames collected.
  decide: (timeline: SignalTimeline) => ModeDecision;
  // Prompt layer: hidden instruction for the cleanup prompt, and the text to paste.
  modeBlock: (mode: string) => string;
  finalize: (input: { transcript: string; mode: string; cleanupEnabled: boolean }) => Promise<FinalPrompt>;
}

export type Host = PromptEngineHost & { currentMode(): string | null };

const NO_MODE: ModeDecision = { mode: null, evidence: [], firedFromGesture: false };

const DEFAULT_PARTS: HostParts = {
  isEnabled: () => false,
  capture: { start() {}, stop() {} },
  decide: () => NO_MODE,
  modeBlock: () => '',
  finalize: async ({ transcript }) => ({ kind: 'raw-transcript', text: transcript, reason: 'no-prompt-layer' }),
};

function skipped(step: string, error: unknown) {
  console.warn(`Prompt Engine: ${step} skipped, upstream text kept`, (error as Error)?.message ?? error);
}

export function createHost(given: Partial<HostParts> = {}): Host {
  const parts = { ...DEFAULT_PARTS, ...given };
  const listeners = new Set<(state: LiveState) => void>();
  let active = false;
  let started = 0;
  let frames: FrameFeatures[] = [];
  let decision: ModeDecision | null = null;
  let cameraState: CameraState = 'idle';

  const enabled = () => {
    try {
      return parts.isEnabled() === true;
    } catch (error) {
      skipped('isEnabled', error);
      return false;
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
    const last = frames[frames.length - 1];
    // shortcut: no live leader yet (null); the UI phase adds one from the engine.
    const state: LiveState = {
      recording: active,
      cameraState,
      leading: null,
      currentRms: last?.rms ?? 0,
      currentMotion: last?.handMotion ?? 0,
    };
    for (const cb of listeners) guard('live update', () => cb(state));
  };

  const currentMode = () => (enabled() ? (decision?.mode ?? null) : null);

  const stopCapture = () => {
    active = false;
    guard('capture stop', () => parts.capture.stop());
  };

  return {
    beginSession() {
      decision = null;
      if (active || !enabled()) return;
      frames = [];
      started = Date.now();
      active = true;
      guard('capture start', () => parts.capture.start());
      emit();
    },

    endSession() {
      if (!active) return;
      stopCapture();
      guard('decide', () => {
        decision = parts.decide({ frames, durationMs: Date.now() - started });
      });
      frames = [];
      emit();
    },

    cancelSession() {
      decision = null;
      if (!active) return;
      stopCapture();
      frames = [];
      emit();
    },

    setCameraState(state) {
      cameraState = state;
      emit();
    },

    onFrame(features) {
      if (!active) return;
      frames.push(features);
      emit();
    },

    currentMode,

    modeBlock(mode) {
      if (!mode || !enabled()) return '';
      try {
        const block = parts.modeBlock(mode);
        return typeof block === 'string' ? block : '';
      } catch (error) {
        skipped('modeBlock', error);
        return '';
      }
    },

    async finalize({ transcript, cleanupEnabled }) {
      const mode = currentMode();
      if (!mode) return { kind: 'raw-transcript', text: transcript, reason: 'no-mode' };
      try {
        const final = await parts.finalize({ transcript, mode, cleanupEnabled });
        if (typeof final?.text === 'string') return final;
        throw new Error('finalize returned no text');
      } catch (error) {
        skipped('finalize', error);
        return { kind: 'raw-transcript', text: transcript, reason: 'error' };
      }
    },

    onLiveUpdate(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

// The app's instance. Reads the same localStorage key as settingsStore's
// `promptEngineEnabled` (default false). Real parts are injected by later phases.
export const promptEngine = createHost({
  isEnabled: () => globalThis.localStorage?.getItem('promptEngineEnabled') === 'true',
});
