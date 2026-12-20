import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { frameDiff, createMotionMeter, MOTION_W, MOTION_H } from '../../../src/promptengine/signals/motion.ts';

const N = MOTION_W * MOTION_H;
const flat = (v: number) => new Uint8Array(N).fill(v);

describe('frameDiff (64x48 grey)', () => {
  it('identical frames are 0', () => {
    assert.equal(frameDiff(flat(80), flat(80)), 0);
  });
  it('a global brightness shift is 0', () => {
    assert.equal(frameDiff(flat(80), flat(110)), 0);
  });
  it('a quarter of the frame going black to white is 0.25', () => {
    const next = flat(0);
    next.fill(255, 0, N / 4);
    assert.equal(frameDiff(flat(0), next), 0.25);
  });
  it('empty input is 0', () => {
    assert.equal(frameDiff(new Uint8Array(0), new Uint8Array(0)), 0);
  });
});

describe('motion over the session noise floor', () => {
  it('reads about 1 when still and scales with movement', () => {
    const m = createMotionMeter();
    assert.equal(m.push(0.01), 1);
    assert.equal(m.push(0.01), 1);
    assert.equal(m.push(0.05).toFixed(3), '4.950');
  });
  it('never divides by a floor under 0.002', () => {
    const m = createMotionMeter();
    assert.equal(m.push(0), 0);
    assert.equal(m.push(0.01), 5);
  });
});
