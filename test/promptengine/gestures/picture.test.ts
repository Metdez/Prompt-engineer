// Gesture pictures: built-in poses must be the signs the recogniser accepts; taught pictures must be
// one of the user's own samples, never a made-up pose. Synthetic hands only.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GESTURE_MAP, type GestureTemplate } from '../../../src/promptengine/contracts.ts';
import { GESTURE_DEFAULTS } from '../../../src/promptengine/gestures/index.ts';
import { toVector, vectorPoints } from '../../../src/promptengine/gestures/geometry.ts';
import { ruleCandidates } from '../../../src/promptengine/gestures/rules.ts';
import { BONES, BUILTIN_POSES, fitPose, gesturePose, gesturesFor, templatePose } from '../../../src/promptengine/gestures/picture.ts';
import { makeHand, observe, POSES, OWNER } from './synth.ts';

const asLandmarks = (v: number[]) => vectorPoints(v).map(([x, y]) => ({ x, y }));
const taught = (id: `gesture:${string}`, vectors: number[][]): GestureTemplate => ({ id, label: 'Boogie', vectors });
const sample = (curl: number, roll = 0) => toVector(makeHand({ ...POSES.callMe, curls: [1, 1, curl, 0] }, { ...OWNER, roll }), 4 / 3);

describe('built-in gesture pictures', () => {
  it('every built-in pose is recognised as exactly its own sign', () => {
    for (const [id, lm] of Object.entries(BUILTIN_POSES)) {
      const got = ruleCandidates(observe(asLandmarks(lm)), 0, GESTURE_DEFAULTS).map((c) => c.id);
      assert.deepEqual(got, [id], id);
    }
  });

  it('every gesture in the default map has a picture', () => {
    for (const id of Object.keys(DEFAULT_GESTURE_MAP)) assert.ok(gesturePose(id, []), id);
  });

  it('an id with no built-in pose and no saved samples has no picture (nothing is invented)', () => {
    assert.equal(gesturePose('gesture:boogie', []), null);
    assert.equal(gesturePose('Closed_Fist', []), null);
  });
});

describe('taught gesture pictures', () => {
  it('draws one of the saved samples: the one closest to the rest, not an outlier or an average', () => {
    const vs = [sample(1), sample(0.95), sample(0.9), sample(0)];
    const pose = templatePose(taught('gesture:boogie', vs));
    assert.deepEqual(pose, vectorPoints(vs[1]));
  });

  it('a taught template replaces the built-in picture of the same id', () => {
    const own = [sample(1)];
    assert.deepEqual(gesturePose('gesture:l', [taught('gesture:l', own)]), vectorPoints(own[0]));
  });

  it('skips malformed samples; none left means no picture', () => {
    const good = sample(1);
    assert.deepEqual(templatePose({ vectors: [[1, 2], good, [...good.slice(1), NaN]] }), vectorPoints(good));
    assert.equal(templatePose({ vectors: [] }), null);
    assert.equal(templatePose({ vectors: [[0, 0]] }), null);
  });
});

describe('fitPose', () => {
  it('fits inside the box with padding, keeps the aspect and mirrors like the preview', () => {
    const pose = gesturePose('Open_Palm', [])!;
    const p = fitPose(pose, 24, 2);
    for (const [x, y] of p) assert.ok(x >= 2 - 1e-9 && x <= 22 + 1e-9 && y >= 2 - 1e-9 && y <= 22 + 1e-9);
    // right palm, thumb on the image's right in the un-mirrored frame (MediaPipe #6376) -> left in the mirrored picture
    assert.ok(pose[4][0] > pose[20][0]);
    assert.ok(p[4][0] < p[20][0]);
    const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert.ok(Math.abs(d(p[0], p[9]) / d(p[0], p[5]) - d(pose[0], pose[9]) / d(pose[0], pose[5])) < 1e-9);
  });

  it('a degenerate pose does not produce NaN', () => {
    const p = fitPose(Array.from({ length: 21 }, () => [0.5, 0.5]));
    assert.ok(p.flat().every(Number.isFinite));
    assert.equal(BONES.length, 21);
  });
});

describe('gesturesFor', () => {
  it('follows the current map: defaults, remaps, taught gestures and user targets', () => {
    assert.deepEqual(gesturesFor('keep_going', { ...DEFAULT_GESTURE_MAP }, []), ['gesture:ok', 'Thumb_Up']);
    assert.deepEqual(gesturesFor('swarm', { ...DEFAULT_GESTURE_MAP, Victory: 'plan_first' }, []), []);
    const lib = [taught('gesture:boogie', [sample(1)]), taught('gesture:_none', [sample(1)])];
    const map = { 'gesture:boogie': 'mode:deploy', 'gesture:_none': 'mode:deploy', 'gesture:gone': 'mode:deploy' };
    assert.deepEqual(gesturesFor('mode:deploy', map, lib), ['gesture:boogie']);
  });
});
