import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mirrorVector, toVector } from '../../../src/promptengine/gestures/geometry.ts';
import { mirrorDistance } from '../../../src/promptengine/gestures/knn.ts';
import { makeHand, POSES, OWNER } from './synth.ts';

describe('toVector', () => {
  const v = toVector(makeHand(POSES.l, OWNER), 4 / 3);

  it('is 42 numbers, wrist at 0,0, max abs 1', () => {
    assert.equal(v.length, 42);
    assert.deepEqual(v.slice(0, 2), [0, 0]);
    assert.equal(Math.max(...v.map(Math.abs)), 1);
  });

  it('points wrist -> middle knuckle straight up', () => {
    assert.ok(Math.abs(v[18]) < 1e-9);
    assert.ok(v[19] < 0);
  });

  it('ignores frame aspect ratio, roll and position', () => {
    const other = toVector(makeHand(POSES.l, { wrist: [0.3, 0.8], scale: 0.18, roll: 35, aspect: 16 / 10 }), 16 / 10);
    assert.ok(mirrorDistance(v, other) < 1e-6);
  });

  it('a left hand matches the right hand through the mirror', () => {
    const left = toVector(makeHand(POSES.l, { ...OWNER, left: true }), 4 / 3);
    assert.ok(mirrorDistance(left, v) < 1e-6);
    assert.ok(Math.hypot(...left.map((x, i) => x - v[i])) > 1);
    assert.deepEqual(mirrorVector(mirrorVector(v)), v);
  });
});
