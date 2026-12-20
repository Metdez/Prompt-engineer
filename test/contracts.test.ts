import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  USED_BLENDSHAPES,
  MODES,
  type FrameFeatures,
  type SignalTimeline,
  type EngineConfig,
  type ModeDecision,
  type Snippets,
  type FinalPrompt,
  type PromptResult,
  type LiveState,
  type PESettings,
  type GestureTemplate,
  type GestureLibraryFile,
  type TeachTarget,
  type TeachSession,
  type DecideMode,
  type PromptLayer,
  type PromptEngineHost,
  type CameraState,
  type BlendshapeName,
  type ModeDescriptor,
} from '../src/promptengine/contracts.ts';

describe('K1 — FrameFeatures', () => {
  it('blendshape record accepts all USED_BLENDSHAPES keys', () => {
    const shapes = Object.fromEntries(
      USED_BLENDSHAPES.map((name) => [name, 0]),
    ) as Record<BlendshapeName, number>;

    const frame: FrameFeatures = {
      t: 0,
      rms: 0.5,
      loudnessDb: -30,
      loudnessRelative: 0.2,
      pauseMs: 0,
      blendshapes: shapes,
      head: { pitch: 0, yaw: 0, roll: 0 },
      headMotion: 0,
      hand: { detected: false, landmarks: null, gesture: null, gestureScore: 0 },
      handMotion: 0,
      frameMotion: 0,
    };

    assert.equal(frame.t, 0);
    assert.equal(Object.keys(frame.blendshapes).length, USED_BLENDSHAPES.length);
  });

  it('SignalTimeline holds an array of frames', () => {
    const timeline: SignalTimeline = { frames: [], durationMs: 0 };
    assert.equal(timeline.frames.length, 0);
  });

  it('CameraState accepts all five states', () => {
    const states: CameraState[] = ['idle', 'running', 'denied', 'absent', 'error'];
    assert.equal(states.length, 5);
  });
});

describe('K2 — Mode engine', () => {
  it('EngineConfig holds all threshold groups', () => {
    const config: EngineConfig = {
      sensitivity: 0.5,
      loudness: {
        loudMinDb: -30,
        shoutDb: -10,
        shoutHoldMs: 300,
        pauseTriggerMs: 400,
        pauseHoldMs: 800,
        pauseQuietRms: 0.01,
      },
      motion: {
        handMotionLow: 0.05,
        handMotionHigh: 0.3,
        frameMotionLow: 0.02,
        frameMotionHigh: 0.15,
        motionWindowMs: 500,
      },
      expression: {
        frownMin: 0.3,
        frownHoldMs: 300,
        browMin: 0.4,
        browHoldMs: 300,
        smileMin: 0.5,
        smileHoldMs: 250,
        nodMinDeg: 10,
        nodMinCycles: 1,
        nodWindowMs: 1500,
        tiltMinDeg: 15,
        tiltHoldMs: 400,
      },
      gesture: { minScore: 0.7, holdMs: 300, releaseMs: 200 },
      decision: {
        gestureBias: 0.2,
        voiceOnlyBias: -0.1,
        tieMargin: 0.05,
        minEvidence: 0.3,
      },
      enabledModes: MODES.map((m) => m.id),
    };

    assert.equal(config.sensitivity, 0.5);
    assert.equal(config.enabledModes.length, 6);
  });

  it('ModeDecision allows null mode (no mode fired)', () => {
    const decision: ModeDecision = {
      mode: null,
      evidence: [],
      firedFromGesture: false,
    };
    assert.equal(decision.mode, null);
  });

  it('ModeDecision accepts any string mode (extensibility)', () => {
    const decision: ModeDecision = {
      mode: 'some_future_mode',
      evidence: [{ mode: 'some_future_mode', score: 0.9, fired: true, topReason: 'test' }],
      firedFromGesture: true,
    };
    assert.equal(decision.mode, 'some_future_mode');
  });
});

describe('K3 — Prompt layer', () => {
  it('Snippets is a Record<string, string> — any mode id is a valid key', () => {
    const snippets: Snippets = {
      swarm: 'dispatch sub-agents',
      research_first: 'investigate before coding',
      custom_mode: 'do custom things',
    };
    assert.equal(Object.keys(snippets).length, 3);
  });

  it('FinalPrompt is a discriminated union on kind', () => {
    const rewritten: FinalPrompt = { kind: 'rewritten', text: 'hello' };
    const snippet: FinalPrompt = { kind: 'snippet-appended', text: 'hi', snippet: 'do X' };
    const raw: FinalPrompt = { kind: 'raw-transcript', text: 'hi', reason: 'timeout' };
    assert.equal(rewritten.kind, 'rewritten');
    assert.equal(snippet.kind, 'snippet-appended');
    assert.equal(raw.kind, 'raw-transcript');
  });

  it('PromptResult carries validation info', () => {
    const result: PromptResult = {
      final: { kind: 'raw-transcript', text: 'test', reason: 'model off' },
      pastedText: 'test',
      validation: { passed: true },
    };
    assert.equal(result.validation.passed, true);
  });
});

describe('K4 — Host facade', () => {
  it('LiveState carries all fields the pill renders', () => {
    const state: LiveState = {
      recording: true,
      cameraState: 'running',
      leading: { mode: 'swarm', score: 0.7 },
      currentRms: 0.4,
      currentMotion: 0.2,
    };
    assert.equal(state.leading?.mode, 'swarm');
  });

  it('PromptEngineHost is a type with 8 methods (compile-time check)', () => {
    const stub: PromptEngineHost = {
      beginSession() {},
      endSession() {},
      cancelSession() {},
      setCameraState() {},
      onFrame() {},
      modeBlock() { return ''; },
      finalize() { return Promise.resolve({ kind: 'raw-transcript', text: '', reason: '' }); },
      onLiveUpdate() { return () => {}; },
    };
    assert.equal(typeof stub.beginSession, 'function');
    assert.equal(typeof stub.onLiveUpdate, 'function');
  });
});

describe('K5 — Settings', () => {
  it('PESettings holds all user-facing settings', () => {
    const settings: PESettings = {
      enabled: true,
      camera: { enabled: true, deviceId: null },
      sensitivity: 0.5,
      voiceOnlyFallback: true,
      enabledModes: ['swarm', 'research_first'],
      snippets: { swarm: 'dispatch agents' },
      guard: 'Never name an emotion.',
      rewriteEnabled: true,
      rewriteTimeoutMs: 2000,
      hotkeyToggle: 'Option+Space',
      hotkeyHold: 'Right Option',
    };
    assert.equal(settings.enabledModes.length, 2);
  });

  it('GestureLibraryFile is versioned', () => {
    const file: GestureLibraryFile = { version: 1, templates: [] };
    assert.equal(file.version, 1);
  });

  it('GestureTemplate stores landmarks not images', () => {
    const template: GestureTemplate = {
      id: 'test-1',
      name: 'Thumbs Up',
      landmarks: [0.1, 0.2, 0.3],
      samples: 8,
      target: 'keep_going',
      createdAt: Date.now(),
    };
    assert.ok(Array.isArray(template.landmarks));
    assert.ok(!('image' in template));
    assert.ok(!('frame' in template));
  });
});

describe('K6 — Gesture teacher', () => {
  it('TeachTarget is a discriminated union', () => {
    const modeTarget: TeachTarget = { kind: 'mode', mode: 'swarm' };
    const snippetTarget: TeachTarget = { kind: 'snippet', snippetKey: 'prove_it' };
    assert.equal(modeTarget.kind, 'mode');
    assert.equal(snippetTarget.kind, 'snippet');
  });

  it('TeachSession tracks progress', () => {
    const session: TeachSession = {
      target: { kind: 'mode', mode: 'swarm' },
      framesNeeded: 8,
      framesCaptured: 3,
      done: false,
    };
    assert.equal(session.framesCaptured, 3);
    assert.equal(session.done, false);
  });
});

describe('Mode list — data extensibility', () => {
  it('MODES has exactly 6 entries', () => {
    assert.equal(MODES.length, 6);
  });

  it('all modes have unique ids', () => {
    const ids = MODES.map((m) => m.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it('the three multi-signal modes can fire from non-gesture sources', () => {
    const multiSignal = MODES.filter((m) => !m.gestureOnly);
    assert.equal(multiSignal.length, 3);
    for (const mode of multiSignal) {
      const nonGesture = mode.signalSources.filter((s) => s !== 'gesture');
      assert.ok(nonGesture.length > 0, `${mode.id} should have non-gesture sources`);
    }
  });

  it('the three gesture-only modes use only gesture signals', () => {
    const gestureOnly = MODES.filter((m) => m.gestureOnly);
    assert.equal(gestureOnly.length, 3);
    for (const mode of gestureOnly) {
      assert.deepEqual(mode.signalSources, ['gesture']);
    }
  });

  it('a 7th mode is accepted as a data change with no code edits', () => {
    const originalLength = MODES.length;
    const seventh: ModeDescriptor = {
      id: 'prove_it',
      label: 'Prove it',
      signalSources: ['gesture'],
      gestureOnly: true,
    };

    const extended = [...MODES, seventh];
    assert.equal(extended.length, originalLength + 1);
    assert.equal(extended[6].id, 'prove_it');

    const config: EngineConfig = {
      sensitivity: 0.5,
      loudness: { loudMinDb: 0, shoutDb: 0, shoutHoldMs: 0, pauseTriggerMs: 0, pauseHoldMs: 0, pauseQuietRms: 0 },
      motion: { handMotionLow: 0, handMotionHigh: 0, frameMotionLow: 0, frameMotionHigh: 0, motionWindowMs: 0 },
      expression: { frownMin: 0, frownHoldMs: 0, browMin: 0, browHoldMs: 0, smileMin: 0, smileHoldMs: 0, nodMinDeg: 0, nodMinCycles: 0, nodWindowMs: 0, tiltMinDeg: 0, tiltHoldMs: 0 },
      gesture: { minScore: 0, holdMs: 0, releaseMs: 0 },
      decision: { gestureBias: 0, voiceOnlyBias: 0, tieMargin: 0, minEvidence: 0 },
      enabledModes: extended.map((m) => m.id),
    };
    assert.ok(config.enabledModes.includes('prove_it'));

    const snippets: Snippets = { prove_it: 'write a test that fails first' };
    assert.ok('prove_it' in snippets);
  });

  it('DecideMode type accepts a function returning ModeDecision for any mode string', () => {
    const decide: DecideMode = (_timeline, _config) => ({
      mode: 'any_future_mode',
      evidence: [],
      firedFromGesture: false,
    });
    const result = decide({ frames: [], durationMs: 0 }, {} as EngineConfig);
    assert.equal(result.mode, 'any_future_mode');
  });

  it('PromptLayer type accepts any mode string without code change', () => {
    const layer: PromptLayer = async ({ transcript, mode }) => ({
      final: { kind: 'raw-transcript', text: transcript, reason: 'test' },
      pastedText: transcript,
      validation: { passed: true },
    });

    layer({
      transcript: 'hello',
      mode: 'brand_new_mode_xyz',
      snippets: {},
      guard: '',
      rewrite: async () => '',
      timeoutMs: 1000,
    });
  });
});
