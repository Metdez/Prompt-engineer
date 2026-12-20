import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTimeline, type TickInput } from '../../../src/promptengine/signals/timeline.ts';
import type { FaceFeatures } from '../../../src/promptengine/signals/face.ts';
import type { HandFeatures } from '../../../src/promptengine/signals/hand.ts';

const face = (pitch: number, faceWidth = 0.2): FaceFeatures => ({
  blendshapes: { browDownLeft: 0.3 },
  headPose: { yaw: 0, pitch, roll: 0 },
  faceWidth,
});
const hand = (x: number): HandFeatures => ({
  landmarks: new Array(42).fill(0.5), gesture: { id: 'Victory', score: 0.9 }, wrist: { x, y: 0.5 },
});
const tick = (t: number, over: Partial<TickInput> = {}): TickInput => ({
  t, loudnessZ: 0.5, speaking: true, motion: 1.2, ...over,
});

describe('timeline builder', () => {
  it('missing face and hand are null, never an error', () => {
    const f = createTimeline().add(tick(0, { face: null, hand: null, gesture: null }))!;
    assert.deepEqual(f, { t: 0, face: null, gesture: null, handVel: null, motion: 1.2, loudnessZ: 0.5, speaking: true });
  });

  it('copies face, gesture and audio numbers into a K1 frame (face width stays internal)', () => {
    const f = createTimeline().add(tick(10, { face: face(5), hand: hand(0.5), gesture: { id: 'Victory', score: 0.9 } }))!;
    assert.deepEqual(f, {
      t: 10,
      face: { blendshapes: { browDownLeft: 0.3 }, headPose: { yaw: 0, pitch: 5, roll: 0 } },
      gesture: { id: 'Victory', score: 0.9 },
      handVel: 0,
      motion: 1.2,
      loudnessZ: 0.5,
      speaking: true,
    });
  });

  it('an unmeasured tick carries the last face, hand and gesture', () => {
    const tl = createTimeline();
    tl.add(tick(0, { face: face(5), hand: hand(0.5), gesture: { id: 'Victory', score: 0.9 } }));
    const f = tl.add(tick(40))!;
    assert.equal(f.face?.headPose.pitch, 5);
    assert.deepEqual(f.gesture, { id: 'Victory', score: 0.9 });
    assert.equal(f.handVel, 0);
  });

  it('warmup frames have no face, gesture or hand and motion 0', () => {
    const tl = createTimeline();
    tl.add(tick(0, { face: face(5), hand: hand(0.5), gesture: { id: 'Victory', score: 0.9 } }));
    assert.deepEqual(tl.add(tick(40, { warmup: true })), {
      t: 40, warmup: true, face: null, gesture: null, handVel: null, motion: 0, loudnessZ: 0.5, speaking: true,
    });
  });

  it('drops a tick whose time did not increase', () => {
    const tl = createTimeline();
    tl.add(tick(100));
    assert.equal(tl.add(tick(100)), null);
    assert.equal(tl.add(tick(90)), null);
    assert.deepEqual(tl.finish('off', 100).frames.map((f) => f.t), [100]);
  });

  it('handVel is the peak wrist speed over the last 300 ms, in face-widths per second', () => {
    const tl = createTimeline();
    tl.add(tick(0, { face: face(0, 0.2), hand: hand(0.5) }));
    assert.equal(tl.add(tick(100, { hand: hand(0.6) }))!.handVel?.toFixed(6), '5.000000');
    assert.equal(tl.add(tick(200, { hand: hand(0.61) }))!.handVel?.toFixed(6), '5.000000');
    assert.equal(tl.add(tick(450, { hand: hand(0.62) }))!.handVel?.toFixed(6), '0.500000');
  });

  it('handVel is null once the hand is lost, and restarts at 0', () => {
    const tl = createTimeline();
    tl.add(tick(0, { face: face(0), hand: hand(0.1) }));
    assert.equal(tl.add(tick(40, { hand: null }))!.handVel, null);
    assert.equal(tl.add(tick(80, { hand: hand(0.9) }))!.handVel, 0);
  });

  it('keeps only the last 120 s', () => {
    const tl = createTimeline(1000);
    for (let t = 0; t <= 2500; t += 500) tl.add(tick(t));
    assert.deepEqual(tl.finish('live', 2600).frames.map((f) => f.t), [2000, 2500]);
  });

  it('finish carries the camera state and duration', () => {
    assert.deepEqual(createTimeline().finish('unavailable', 0), { camera: 'unavailable', durationMs: 0, frames: [] });
  });
});
