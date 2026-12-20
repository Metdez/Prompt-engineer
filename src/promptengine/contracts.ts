// K1-K6: the single file every seam speaks through.
// This module has no Electron dependency and is imported by both processes.

// ---------------------------------------------------------------------------
// K1 — Frame features and timeline
// ---------------------------------------------------------------------------

export const USED_BLENDSHAPES = [
  'browDownLeft',
  'browDownRight',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
  'mouthSmileLeft',
  'mouthSmileRight',
  'mouthFrownLeft',
  'mouthFrownRight',
  'eyeSquintLeft',
  'eyeSquintRight',
  'jawOpen',
] as const;

export type BlendshapeName = (typeof USED_BLENDSHAPES)[number];

export interface FrameFeatures {
  t: number;
  rms: number;
  loudnessDb: number;
  loudnessRelative: number;
  pauseMs: number;
  blendshapes: Record<BlendshapeName, number>;
  head: { pitch: number; yaw: number; roll: number };
  headMotion: number;
  hand: {
    detected: boolean;
    landmarks: number[] | null;
    gesture: string | null;
    gestureScore: number;
  };
  handMotion: number;
  frameMotion: number;
}

export interface SignalTimeline {
  frames: FrameFeatures[];
  durationMs: number;
}

export type CameraState = 'idle' | 'running' | 'denied' | 'absent' | 'error';

// ---------------------------------------------------------------------------
// K2 — Mode engine
// ---------------------------------------------------------------------------

export interface Evidence {
  mode: string;
  score: number;
  fired: boolean;
  topReason: string;
}

export interface ModeDecision {
  mode: string | null;
  evidence: Evidence[];
  firedFromGesture: boolean;
}

export interface EngineConfig {
  sensitivity: number;
  loudness: {
    loudMinDb: number;
    shoutDb: number;
    shoutHoldMs: number;
    pauseTriggerMs: number;
    pauseHoldMs: number;
    pauseQuietRms: number;
  };
  motion: {
    handMotionLow: number;
    handMotionHigh: number;
    frameMotionLow: number;
    frameMotionHigh: number;
    motionWindowMs: number;
  };
  expression: {
    frownMin: number;
    frownHoldMs: number;
    browMin: number;
    browHoldMs: number;
    smileMin: number;
    smileHoldMs: number;
    nodMinDeg: number;
    nodMinCycles: number;
    nodWindowMs: number;
    tiltMinDeg: number;
    tiltHoldMs: number;
  };
  gesture: {
    minScore: number;
    holdMs: number;
    releaseMs: number;
  };
  decision: {
    gestureBias: number;
    voiceOnlyBias: number;
    tieMargin: number;
    minEvidence: number;
  };
  enabledModes: string[];
}

export type DecideMode = (
  timeline: SignalTimeline,
  config: EngineConfig,
) => ModeDecision;

// ---------------------------------------------------------------------------
// K3 — Prompt layer
// ---------------------------------------------------------------------------

export type Snippets = Record<string, string>;

export type FinalPrompt =
  | { kind: 'rewritten'; text: string }
  | { kind: 'snippet-appended'; text: string; snippet: string }
  | { kind: 'raw-transcript'; text: string; reason: string };

export interface PromptResult {
  final: FinalPrompt;
  pastedText: string;
  validation: { passed: boolean; reason?: string };
}

export type PromptLayer = (opts: {
  transcript: string;
  mode: string | null;
  snippets: Snippets;
  guard: string;
  rewrite: (params: {
    system: string;
    content: string;
  }) => Promise<string>;
  timeoutMs: number;
}) => Promise<PromptResult>;

// ---------------------------------------------------------------------------
// K4 — Host facade
// ---------------------------------------------------------------------------

export interface LiveState {
  recording: boolean;
  cameraState: CameraState;
  leading: { mode: string; score: number } | null;
  currentRms: number;
  currentMotion: number;
}

export interface PromptEngineHost {
  beginSession(ctx: { sessionId: string; language: string }): void;
  endSession(): void;
  cancelSession(): void;
  setCameraState(state: CameraState): void;
  onFrame(features: FrameFeatures): void;
  modeBlock(mode: string | null): string;
  finalize(input: {
    transcript: string;
    cleanupEnabled: boolean;
  }): Promise<FinalPrompt>;
  onLiveUpdate(cb: (state: LiveState) => void): () => void;
}

// ---------------------------------------------------------------------------
// K5 — Settings and gesture storage
// ---------------------------------------------------------------------------

export interface PESettings {
  enabled: boolean;
  camera: { enabled: boolean; deviceId: string | null };
  sensitivity: number;
  voiceOnlyFallback: boolean;
  enabledModes: string[];
  snippets: Snippets;
  guard: string;
  rewriteEnabled: boolean;
  rewriteTimeoutMs: number;
  hotkeyToggle: string;
  hotkeyHold: string;
}

export interface GestureTemplate {
  id: string;
  name: string;
  landmarks: number[];
  samples: number;
  target: string;
  createdAt: number;
}

export interface GestureLibraryFile {
  version: 1;
  templates: GestureTemplate[];
}

// ---------------------------------------------------------------------------
// K6 — Gesture teacher
// ---------------------------------------------------------------------------

export type TeachTarget =
  | { kind: 'mode'; mode: string }
  | { kind: 'snippet'; snippetKey: string };

export interface TeachSession {
  target: TeachTarget;
  framesNeeded: number;
  framesCaptured: number;
  done: boolean;
}

export interface GestureTeacher {
  start(target: TeachTarget, frames?: number): TeachSession;
  addFrame(landmarks: number[]): TeachSession;
  abort(): void;
}

// ---------------------------------------------------------------------------
// Mode list — data, not a union type. Adding a 7th mode requires no code edits.
// ---------------------------------------------------------------------------

export interface ModeDescriptor {
  id: string;
  label: string;
  signalSources: ('voice' | 'motion' | 'expression' | 'gesture')[];
  gestureOnly: boolean;
}

export const MODES: ModeDescriptor[] = [
  {
    id: 'swarm',
    label: 'Swarm',
    signalSources: ['voice', 'motion', 'expression', 'gesture'],
    gestureOnly: false,
  },
  {
    id: 'research_first',
    label: 'Research first',
    signalSources: ['voice', 'expression', 'gesture'],
    gestureOnly: false,
  },
  {
    id: 'keep_going',
    label: 'Keep going',
    signalSources: ['expression', 'gesture'],
    gestureOnly: false,
  },
  {
    id: 'plan_first',
    label: 'Plan first',
    signalSources: ['gesture'],
    gestureOnly: true,
  },
  {
    id: 'grill_me',
    label: 'Grill me',
    signalSources: ['gesture'],
    gestureOnly: true,
  },
  {
    id: 'review_it',
    label: 'Review it',
    signalSources: ['gesture'],
    gestureOnly: true,
  },
];
