// Prompt Engine contracts K1-K6. No imports; everything here is JSON-serialisable.
// Additive changes only: a new optional field is fine, a rename or removal needs every area to agree.
// Signal names are neutral measurements. Nothing here names or describes a person's state.

// ───────── ids (stored in SQLite and settings) ─────────
export type BuiltinModeId = "swarm" | "research_first" | "keep_going" | "plan_first" | "grill_me" | "review_it";
export type SnippetId = "prove_it" | "test_first" | "simplify" | "diagnose_first" | "careful";
/** A skill the user wrote. Its name is in PESettings.skills, its text in PESettings.snippets under the same id. */
export type SkillId = `skill:${string}`;
/** A mode the user added in Settings. Its name is in PESettings.modes, its text in PESettings.snippets under the same id. */
export type OwnModeId = `mode:${string}`;
/** A mode the engine can decide. Custom ids are plain strings so a seventh mode is data, not a type edit. */
export type ModeId = BuiltinModeId | "none" | (string & {});
/** What a gesture can be mapped to: a mode, a library snippet or the user's own skill. */
export type GestureTarget = ModeId | SnippetId | SkillId;

/** MediaPipe canned labels we act on, plus geometry / taught gestures as `gesture:<name>`. */
export type GestureId = "Victory" | "Thumb_Up" | "Open_Palm" | "Thumb_Down" | `gesture:${string}`;

export interface ModeDescriptor {
  id: ModeId;
  label: string; // shown in the UI; the only thing a toast ever names
  gestureOnly: boolean; // true = no face / voice evidence can select it
}

/** The mode list is data. Adding an entry here (or at runtime) needs no other code edit. */
export const MODES: readonly ModeDescriptor[] = [
  { id: "swarm", label: "Swarm", gestureOnly: false },
  { id: "research_first", label: "Research first", gestureOnly: false },
  { id: "keep_going", label: "Keep going", gestureOnly: false },
  { id: "plan_first", label: "Plan first", gestureOnly: true },
  { id: "grill_me", label: "Grill me", gestureOnly: true },
  { id: "review_it", label: "Review it", gestureOnly: true },
];

export const DEFAULT_GESTURE_MAP: Readonly<Record<string, GestureTarget>> = {
  Victory: "swarm",
  "gesture:l": "research_first",
  "gesture:ok": "keep_going",
  Thumb_Up: "keep_going",
  Open_Palm: "plan_first",
  "gesture:call_me": "grill_me",
  Thumb_Down: "review_it",
};

/** Tie-break order: on a near-tie, earlier wins (Research first beats Swarm). */
export const DEFAULT_PRIORITY: readonly ModeId[] = ["research_first", "swarm", "keep_going"];

// ───────── K1  capture → engine (also fixtures and live meters) ─────────
export type CameraState = "live" | "off" | "unavailable"; // unavailable = denied, busy, missing, or no frame in 3 s

/** Capture may emit only these blendshapes (keeps timelines small). Adding a name is additive. */
export const USED_BLENDSHAPES = [
  "browDownLeft", "browDownRight", "browInnerUp", "mouthSmileLeft", "mouthSmileRight",
  "mouthFrownLeft", "mouthFrownRight", "noseSneerLeft", "noseSneerRight",
  "eyeSquintLeft", "eyeSquintRight", "jawOpen", "eyeLookUpLeft", "eyeLookUpRight",
] as const;

export interface FrameFeatures {
  t: number; // ms since begin(), strictly increasing
  warmup?: boolean; // camera not delivering yet: face / gesture / handVel null, motion 0
  face: null | {
    blendshapes: Record<string, number>; // MediaPipe names, 0..1, from the un-mirrored frame
    headPose: { yaw: number; pitch: number; roll: number }; // degrees
    confidence?: number; // 0..1 when the detector reports one
  };
  gesture: null | { id: string; score: number }; // a confirmed, held GestureId
  handVel: number | null; // peak wrist speed in face-widths per second; null = no hand
  motion: number; // whole-frame difference over the session noise floor; about 1 = still
  loudnessZ: number; // robust z against this user and device baseline; 0 = usual speaking level
  speaking: boolean; // voice activity; the engine derives pauses from it
}

export interface SignalTimeline {
  camera: CameraState;
  durationMs: number;
  frames: FrameFeatures[]; // capped at the last 120 s
}

// ───────── K2  engine ─────────
export interface Evidence {
  signal: string; // neutral name: "loudness_p90", "brow_down", "pause_max", "gesture"
  value: number;
  u: number; // 0..1 contribution after thresholds
  tStart: number;
  tEnd: number;
}

export interface ModeDecision {
  mode: ModeId;
  confidence: number; // 0..1
  evidence: Evidence[];
  sensitivity: number;
  snippet?: SnippetId | SkillId; // set when a held gesture is mapped to a library snippet or own skill instead of a mode
  /** Further distinct gesture targets held in the same recording, in the order shown, after mode / snippet. Absent = one or none. */
  also?: GestureTarget[];
}

export interface EngineConfig {
  sensitivity: number; // 0..1, default 0.6 (liberal)
  gestureMap: Record<string, GestureTarget>; // unmapped labels are ignored
  disabled: ModeId[];
  priority: ModeId[];
  /** false: only a held hand sign picks a mode; voice, face and movement never do. Omitted = true. */
  cues?: boolean;
}

/** Pure: no clock, no randomness. An empty timeline decides "none". Never throws. */
export type DecideMode = (timeline: SignalTimeline, config: EngineConfig) => ModeDecision;

// ───────── K3  prompt layer, and what the UI and SQLite receive ─────────
/** Sparse user overrides: only edited snippets are stored. Key = ModeId (never "none") or SnippetId. */
export type SnippetOverrides = Record<string, string>;

export interface FinalPrompt {
  text: string; // one paragraph, no trailing newline
  via: "llm" | "snippet" | "passthrough";
  rejected?: string; // named guard reason when the model output was not used
}

export interface PromptLayer {
  /** Hidden instruction appended to the end of the cleanup system prompt; null for "none". */
  modeBlock(decision: ModeDecision, overrides: SnippetOverrides): string | null;
  /** Never throws. Anything but valid model output becomes transcript + snippet in the same paragraph. */
  finalize(input: {
    rawTranscript: string;
    llmText: string | null;
    decision: ModeDecision;
    overrides: SnippetOverrides;
  }): FinalPrompt;
}

export interface PromptResult {
  text: string;
  rawTranscript: string;
  decision: ModeDecision;
  via: FinalPrompt["via"];
  at: number; // epoch ms
}

// ───────── K4  the facade the fork calls: the ONLY thing upstream code imports ─────────
export interface LiveState {
  camera: CameraState;
  armed: ModeId; // leading mode while recording, for the pill
  /** What put `armed` in the lead: the strongest evidence's neutral signal name ("gesture:Victory", "loudness_p90"). */
  detected?: string;
  /** Further actions added by later hand signs this recording, in the order shown. */
  also?: GestureTarget[];
}

export interface PromptEngineHost {
  /** Sync, never throws. */
  begin(options: { source: "toggle" | "pushToTalk"; micDeviceId?: string }): void;
  /** Sync, never throws. Called on every way a recording ends, cancel included. Camera tracks stop here. */
  end(): void;
  /** null on any failure, when disabled, or for "none". */
  modeBlock(): Promise<string | null>;
  /** Never throws. Worst case returns the raw transcript unchanged. */
  finalize(input: { rawTranscript: string; llmText: string | null }): Promise<PromptResult>;
  lastResult(): PromptResult | null; // cleared by the next begin()
  subscribe(listener: (state: LiveState) => void): () => void;
}

// ───────── K5  data at rest (localStorage key "pe.settings.v1") ─────────
export interface PESettings {
  version: 1;
  enabled: boolean;
  sensitivity: number;
  cameraEnabled: boolean;
  camDeviceId?: string;
  /** true once the OS camera permission was asked (onboarding step or the Settings switch); the camera never opens before. */
  cameraAsked?: boolean;
  llmRewrite: boolean;
  snippets: SnippetOverrides;
  gestureMap: Record<string, GestureTarget>;
  disabled: ModeId[];
  /** true: voice, face and movement can also pick a mode. Off by default, so plain dictation pastes only the words. */
  cues?: boolean;
  /** The user's own skills: id → name. Each skill's text is in `snippets` under the same id. */
  skills?: Record<SkillId, string>;
  /** Modes the user added: id → name. Each mode's text is in `snippets`; a held gesture mapped to it picks it. */
  modes?: Record<OwnModeId, string>;
}

export interface GestureTemplate {
  id: `gesture:${string}`;
  label: string;
  vectors: number[][]; // normalised hand-landmark vectors; numbers only, never an image
  target?: GestureTarget;
}

export interface GestureLibraryFile {
  version: 1;
  templates: GestureTemplate[];
}

// ───────── K6  UI ↔ capture for "Teach a gesture" and live meters ─────────
export interface TeacherFrame extends FrameFeatures {
  landmarks: number[] | null; // 42 numbers (21 x,y pairs, 0..1 in frame space) for drawing the hand
  recognized: string | null;
  /** MediaPipe's label for the hand in `landmarks`; absent when it reported none. */
  handedness?: "Left" | "Right";
}

export interface GestureTeacher {
  /** Opens the camera. Only ever called from an explicit user action. */
  start(options?: { camDeviceId?: string }): Promise<{ camera: CameraState }>;
  /** Shows the live picture in an element the UI owns. Mirroring is the UI's job. */
  attachPreview(video: HTMLVideoElement): void;
  onFrame(listener: (frame: TeacherFrame) => void): () => void;
  /** Resolves with the next n frames that show a hand (raw landmarks, as captureTemplate needs them). Rejects if stopped first. */
  captureSamples(n: number, onProgress?: (captured: number, total: number) => void): Promise<TeacherFrame[]>;
  /** One still picture to one template vector; the picture is never stored. */
  fromImage(image: Blob): Promise<number[] | null>;
  /** Stops every camera track. */
  stop(): void;
}
