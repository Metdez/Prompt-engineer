// Live-dictation regressions on SYNTHETIC hands: a small, still palm near the face, palm-facing handedness,
// a low canned score, and a taught pose that shares a built-in's finger shape. Proves the routing logic, not real-camera accuracy.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GESTURE_MAP, type GestureTemplate } from '../../../src/promptengine/contracts.ts';
import { decide } from '../../../src/promptengine/engine/index.ts';
import { palmFacing, type P } from '../../../src/promptengine/gestures/geometry.ts';
import { ruleCandidates } from '../../../src/promptengine/gestures/rules.ts';
import { captureTemplate, createGestureRecognizer, GESTURE_DEFAULTS, NONE_ID, type HandObservation } from '../../../src/promptengine/gestures/index.ts';
import { makeHand, mulberry32, observe, OWNER, POSES, type Place, type Pose } from './synth.ts';

// Whole-hand jitter of `shake` frame heights per frame, like landmark tracking on a small hand.
function hold(pose: Pose, place: Place | ((t: number) => Place), opts: { dt?: number; ms?: number; shake?: number; label?: string | null; seed?: number } = {}) {
  const { dt = 66, ms = 3000, shake = 0.004, label = null, seed = 7 } = opts;
  const rnd = mulberry32(seed);
  const out: { t: number; hand: HandObservation }[] = [];
  for (let t = 0; t <= ms; t += dt) {
    const p = typeof place === 'function' ? place(t) : place;
    const w: [number, number] = [p.wrist[0] + (rnd() - 0.5) * 2 * shake, p.wrist[1] + (rnd() - 0.5) * 2 * shake];
    out.push({ t, hand: observe(makeHand(pose, { ...p, wrist: w }, rnd, 0.003), { left: p.left, label, aspect: p.aspect }) });
  }
  return out;
}

function confirmed(frames: { t: number; hand: HandObservation }[], library: GestureTemplate[] = []) {
  const step = createGestureRecognizer({ library });
  const ids = new Set<string>();
  for (const f of frames) {
    const o = step(f.t, [f.hand]);
    if (o) ids.add(o.id);
  }
  return [...ids].sort();
}

const NEAR_FACE: Place = { wrist: [0.82, 0.62], scale: 0.11 }; // small hand, right of the face

describe('open palm: small and near the face', () => {
  it('a small palm held still beside the face confirms Open_Palm despite tracking jitter (15 Hz and 4 Hz)', () => {
    assert.deepEqual(confirmed(hold(POSES.palm, NEAR_FACE, { label: 'Open_Palm' })), ['Open_Palm']);
    assert.deepEqual(confirmed(hold(POSES.palm, NEAR_FACE, { label: null })), ['Open_Palm']);
    assert.deepEqual(confirmed(hold(POSES.palm, { ...NEAR_FACE, scale: 0.09 }, { label: 'Open_Palm' })), ['Open_Palm']);
    assert.deepEqual(confirmed(hold(POSES.palm, NEAR_FACE, { dt: 250, label: 'Open_Palm' })), ['Open_Palm']);
  });

  it('a small palm that really moves (talking with the hands) still confirms nothing', () => {
    const swing = (t: number): Place => ({ ...NEAR_FACE, wrist: [0.78 + 0.05 * Math.sin((2 * Math.PI * 1.5 * t) / 1000), 0.62 + 0.025 * Math.cos((2 * Math.PI * 1.5 * t) / 1000)] });
    assert.deepEqual(confirmed(hold(POSES.palm, swing, { label: 'Open_Palm' })), []);
    assert.deepEqual(confirmed(hold(POSES.palm, swing, { dt: 250, label: 'Open_Palm' })), []);
  });

  it('the back of a small hand near the face is still not a palm', () => {
    assert.deepEqual(confirmed(hold(POSES.palm, { ...NEAR_FACE, yaw: 180 }, { label: 'Open_Palm' })), []);
  });
});

describe('taught gesture with a built-in finger shape', () => {
  const rnd = mulberry32(3);
  const teach = (pose: Pose, place: Place) => Array.from({ length: 25 }, (_, i) => ({ t: i * 66, hand: observe(makeHand(pose, { ...place, roll: i * 0.4 }, rnd, 0.004)) }));
  const none = captureTemplate(teach(POSES.fist, OWNER), { id: NONE_ID, label: 'rest' });
  assert.ok(none.ok);
  // Thumb and pinky out, like the built-in call-me sign, taught under its own name.
  const custom = captureTemplate(teach(POSES.callMe, { ...OWNER, wrist: [0.55, 0.95] }), { id: 'gesture:custom', label: 'custom', target: 'swarm' }, [none.template]);
  assert.ok(custom.ok);
  const library = [none.template, custom.template];

  it('holding the taught pose confirms the taught gesture, never the built-in it resembles', () => {
    for (const seed of [1, 2, 3]) {
      const frames = hold(POSES.callMe, { ...OWNER, wrist: [0.55, 0.95] }, { seed, shake: 0.002 });
      assert.deepEqual(confirmed(frames, library), ['gesture:custom'], `seed ${seed}`);
    }
  });

  it('without the taught gesture the same pose is still the built-in call-me', () => {
    assert.deepEqual(confirmed(hold(POSES.callMe, { ...OWNER, wrist: [0.55, 0.95] }, { shake: 0.002 })), ['gesture:call_me']);
  });

  it('other built-ins are unaffected by the taught gesture, and no sign stays no sign', () => {
    assert.deepEqual(confirmed(hold(POSES.thumb, { wrist: [0.5, 0.7], scale: 0.22, roll: 90 }, { shake: 0.002 }), library), ['Thumb_Up']);
    assert.deepEqual(confirmed(hold(POSES.fist, OWNER, { shake: 0.002 }), library), []);
  });
});

// MediaPipe >= 0.10.5 labels un-mirrored input with the subject's own hands (google-ai-edge/mediapipe#6376).
// Un-mirrored, a real right hand raised palm-to-camera has its thumb on the image's right.
describe('palm facing follows MediaPipe handedness on the un-mirrored frame', () => {
  // Hand-placed points, independent of the synthetic model: wrist, index knuckle (thumb side), pinky knuckle.
  const rightPalm = (): P[] => {
    const p: P[] = Array.from({ length: 21 }, () => [0.3, 0.6] as P);
    p[0] = [0.3, 0.9];
    p[5] = [0.36, 0.7];
    p[17] = [0.24, 0.72];
    return p;
  };
  const mirror = (p: P[]): P[] => p.map(([x, y]) => [1 - x, y]);

  it('a real right palm (thumb side on the image right) labelled Right is facing; its mirror labelled Left too', () => {
    assert.equal(palmFacing(rightPalm(), 'Right'), true);
    assert.equal(palmFacing(mirror(rightPalm()), 'Left'), true);
  });

  it('the same outline with the other label is the back of the hand', () => {
    assert.equal(palmFacing(rightPalm(), 'Left'), false);
    assert.equal(palmFacing(mirror(rightPalm()), 'Right'), false);
  });

  it('the synthetic right hand uses the same convention (thumb on the image right, palm to camera)', () => {
    const lm = makeHand(POSES.palm, { wrist: [0.5, 0.95], scale: 0.25 });
    assert.ok(lm[4].x > lm[20].x, 'thumb tip right of the little finger tip');
    const left = makeHand(POSES.palm, { wrist: [0.5, 0.95], scale: 0.25, left: true });
    assert.ok(left[4].x < left[20].x);
  });
});

describe('a canned label never lowers a built-in below what geometry alone gives', () => {
  it('a still palm MediaPipe labels Open_Palm with a low score still picks Plan first', () => {
    const frames = hold(POSES.palm, NEAR_FACE, { label: 'Open_Palm' }).map((f) => ({ ...f, hand: { ...f.hand, canned: { label: 'Open_Palm', score: 0.4 } } }));
    const step = createGestureRecognizer();
    const tl = frames.map((f) => {
      const o = step(f.t, [f.hand]);
      return { t: f.t, face: null, gesture: o && { id: o.id, score: o.score }, handVel: null, motion: 1, loudnessZ: 0, speaking: false };
    });
    const d = decide({ camera: 'live', durationMs: 3000, frames: tl }, { sensitivity: 0.6, gestureMap: { ...DEFAULT_GESTURE_MAP }, priority: [], disabled: [] });
    assert.equal(d.mode, 'plan_first');
  });

  it('a confident label keeps its own score', () => {
    const c = ruleCandidates(observe(makeHand(POSES.palm, { wrist: [0.5, 0.95], scale: 0.25 }), { label: 'Open_Palm', score: 0.93 }), 0, GESTURE_DEFAULTS);
    assert.deepEqual(c, [{ id: 'Open_Palm', score: 0.93 }]);
  });
});
