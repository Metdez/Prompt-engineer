import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GestureTemplate } from '../../../src/promptengine/contracts.ts';
import {
  captureTemplate, createGestureRecognizer, GESTURE_DEFAULTS, NONE_ID, photoTemplate, type HandObservation,
} from '../../../src/promptengine/gestures/index.ts';
import { matchLibrary, prepareLibrary } from '../../../src/promptengine/gestures/knn.ts';
import { toVector } from '../../../src/promptengine/gestures/geometry.ts';
import { makeHand, mulberry32, observe, POSES, OWNER, type Pose, type Place } from './synth.ts';

// 25 live frames at 15 Hz of one pose with small natural variation
function frames(pose: Pose, place: Place, seed = 1, n = 25) {
  const rnd = mulberry32(seed);
  return Array.from({ length: n }, (_, i) => ({
    t: i * 66,
    hand: observe(makeHand(pose, { ...place, roll: (place.roll ?? 0) + (i / n - 0.5) * 10 }, rnd, 0.004), { left: place.left, aspect: place.aspect }) as HandObservation | null,
  }));
}
const meta = (id: string, name = id) => ({ id, name, target: 'plan_first', createdAt: 1 });
const ok = (r: ReturnType<typeof captureTemplate>) => {
  assert.ok(r.ok, r.ok ? '' : r.problems.join('; '));
  return r.template;
};

const none = ok(captureTemplate(frames(POSES.fist, OWNER, 7), meta(NONE_ID, 'resting hand')));
const three = ok(captureTemplate(frames(POSES.three, OWNER, 3), meta('gesture:three', 'three fingers'), [none]));

describe('GEST-02: teach a gesture from webcam frames', () => {
  it('returns a numbers-only template: samples x 42 values', () => {
    assert.equal(three.samples, 25);
    assert.equal(three.landmarks.length, 25 * 42);
    assert.ok(three.landmarks.every((v) => typeof v === 'number' && v >= -1 && v <= 1));
    assert.deepEqual(Object.keys(three).sort(), ['createdAt', 'id', 'landmarks', 'name', 'samples', 'target']);
  });

  it('the taught gesture is recognised rotated, on the other hand and in a wider frame, once held', () => {
    const step = createGestureRecognizer({ library: [none, three] });
    let out = null;
    for (let t = 0; t <= 600; t += 66) {
      const lm = makeHand(POSES.three, { ...OWNER, left: true, roll: 20, aspect: 16 / 10 });
      out = step(t, [observe(lm, { left: true, aspect: 16 / 10 })]) ?? out;
    }
    assert.equal(out?.id, 'gesture:three');
  });

  it('a one-finger neighbour and a negative do not match', () => {
    const lib = prepareLibrary([none, three], GESTURE_DEFAULTS);
    const v = (pose: Pose) => toVector(makeHand(pose, OWNER), 4 / 3);
    assert.equal(matchLibrary(v(POSES.three), lib, GESTURE_DEFAULTS)?.id, 'gesture:three');
    assert.equal(matchLibrary(v(POSES.victory), lib, GESTURE_DEFAULTS), null);
    assert.equal(matchLibrary(v(POSES.fist), lib, GESTURE_DEFAULTS), null);
    assert.equal(matchLibrary(v(POSES.pointingUp), lib, GESTURE_DEFAULTS), null);
  });

  it('without a none template, taught gestures never match', () => {
    const lib = prepareLibrary([three], GESTURE_DEFAULTS);
    assert.equal(matchLibrary(toVector(makeHand(POSES.three, OWNER), 4 / 3), lib, GESTURE_DEFAULTS), null);
  });

  it('a template with a built-in id replaces that rule', () => {
    const myL = ok(captureTemplate(frames(POSES.three, OWNER, 5), meta('gesture:l', 'my L'), [none]));
    const step = createGestureRecognizer({ library: [none, myL] });
    const ids = new Set<string>();
    for (let t = 0; t <= 800; t += 66) {
      const o = step(t, [observe(makeHand(POSES.l, OWNER))]);
      if (o) ids.add(o.id);
    }
    assert.deepEqual([...ids], []);
  });
});

describe('teach quality gate', () => {
  const problems = (r: ReturnType<typeof captureTemplate>) => (r.ok ? [] : r.problems);

  it('needs 20 frames with a hand', () => {
    const f = frames(POSES.three, OWNER).map((x, i) => (i % 2 ? { ...x, hand: null } : x));
    assert.deepEqual(problems(captureTemplate(f, meta('gesture:three'))), ['need at least 20 frames with a hand']);
  });

  it('accepts the wrist below the frame edge but not fingers cut off', () => {
    assert.ok(captureTemplate(frames(POSES.three, { ...OWNER, wrist: [0.55, 1.12] }), meta('gesture:three')).ok);
    assert.ok(problems(captureTemplate(frames(POSES.three, { ...OWNER, wrist: [0.95, 1.05] }), meta('gesture:three'))).includes('keep all fingers inside the frame'));
  });

  it('rejects a moving hand, mixed hands, a tiny hand, a bad id and frozen frames', () => {
    const moving = frames(POSES.three, OWNER).map((f, i) => ({ ...f, hand: observe(makeHand(POSES.three, { ...OWNER, wrist: [0.3 + i * 0.03, 1.05] })) }));
    assert.ok(problems(captureTemplate(moving, meta('gesture:three'))).includes('hold the hand still'));
    const mixed = frames(POSES.three, OWNER).map((f, i) => ({ ...f, hand: { ...f.hand!, handedness: i % 2 ? 'Left' as const : 'Right' as const } }));
    assert.ok(problems(captureTemplate(mixed, meta('gesture:three'))).includes('use the same hand throughout'));
    assert.ok(problems(captureTemplate(frames(POSES.three, { ...OWNER, scale: 0.05, wrist: [0.5, 0.5] }), meta('gesture:three'))).includes('move the hand closer'));
    assert.ok(problems(captureTemplate(frames(POSES.three, OWNER), meta('Three!'))).includes('invalid gesture id'));
    const frozen = Array.from({ length: 25 }, (_, i) => ({ t: i * 66, hand: observe(makeHand(POSES.three, OWNER)) }));
    assert.ok(problems(captureTemplate(frozen, meta('gesture:three'))).includes('samples are identical; move the hand slightly'));
  });

  it('warns when the new gesture looks like an existing one', () => {
    const again = captureTemplate(frames(POSES.three, OWNER, 9), meta('gesture:three_again', 'three again'), [none, three]);
    assert.deepEqual(problems(again), ['looks like three fingers']);
    const fistAgain = captureTemplate(frames(POSES.fist, OWNER, 9), meta('gesture:fisty'), [none]);
    assert.deepEqual(problems(fistAgain), ['looks like resting hand']);
  });
});

describe('GEST-03: add a gesture from a photo', () => {
  const photo = photoTemplate([observe(makeHand(POSES.three, { ...OWNER, aspect: 3 / 2 }), { aspect: 3 / 2 })], meta('gesture:photo3', 'photo three'), [none]);

  it('one photo gives a one-sample template', () => {
    assert.ok(photo.ok);
    assert.equal(photo.ok && photo.template.samples, 1);
  });

  it('matches jittered, rotated, mirrored live frames and rejects negatives', () => {
    assert.ok(photo.ok);
    const lib = prepareLibrary([none, (photo as { template: GestureTemplate }).template], GESTURE_DEFAULTS);
    const rnd = mulberry32(4);
    for (const place of [{ ...OWNER, roll: 25 }, { ...OWNER, left: true }, { ...OWNER, roll: -15, aspect: 16 / 9 }]) {
      const v = toVector(makeHand(POSES.three, place, rnd, 0.004), place.aspect ?? 4 / 3);
      assert.equal(matchLibrary(v, lib, GESTURE_DEFAULTS)?.id, 'gesture:photo3');
    }
    for (const pose of [POSES.fist, POSES.victory, POSES.palm, POSES.pointingUp]) {
      assert.equal(matchLibrary(toVector(makeHand(pose, OWNER), 4 / 3), lib, GESTURE_DEFAULTS), null);
    }
  });

  it('no photo, no template', () => {
    assert.deepEqual(photoTemplate([], meta('gesture:x')), { ok: false, problems: ['no hand found in the photo'] });
  });
});
