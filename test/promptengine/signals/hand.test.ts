import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handFeatures, handSpeed } from '../../../src/promptengine/signals/hand.ts';

const hand = (x: number, y: number) => Array.from({ length: 21 }, (_, i) => ({ x: x + i * 0.01, y }));

describe('handFeatures', () => {
  it('picks the hand with the highest gesture score and flattens x,y', () => {
    const h = handFeatures({
      landmarks: [hand(0.1, 0.2), hand(0.5, 0.6)],
      gestures: [[{ categoryName: 'Victory', score: 0.6 }], [{ categoryName: 'Thumb_Up', score: 0.8 }]],
    })!;
    assert.deepEqual(h.gesture, { id: 'Thumb_Up', score: 0.8 });
    assert.equal(h.landmarks.length, 42);
    assert.deepEqual(h.landmarks.slice(0, 4), [0.5, 0.6, 0.51, 0.6]);
    assert.deepEqual(h.wrist, { x: 0.5, y: 0.6 });
  });
  it('"None" is a hand with no gesture', () => {
    const h = handFeatures({ landmarks: [hand(0.1, 0.2)], gestures: [[{ categoryName: 'None', score: 0.9 }]] })!;
    assert.equal(h.gesture, null);
  });
  it('carries the chosen hand\'s handedness; absent when MediaPipe gave none', () => {
    const r = {
      landmarks: [hand(0.1, 0.2), hand(0.5, 0.6)],
      gestures: [[{ categoryName: 'Victory', score: 0.6 }], [{ categoryName: 'Thumb_Up', score: 0.8 }]],
    };
    assert.equal(handFeatures({ ...r, handedness: [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]] })!.handedness, 'Right');
    assert.equal('handedness' in handFeatures(r)!, false);
  });
  it('no hand is null', () => {
    assert.equal(handFeatures({ landmarks: [], gestures: [] }), null);
  });
});

describe('handSpeed (face-widths per second)', () => {
  it('0.1 image units in 100 ms with a 0.2-wide face is 5 face-widths/s', () => {
    assert.equal(handSpeed({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.6 }, 100, 0.2)?.toFixed(6), '5.000000');
  });
  it('is scale-invariant: the same motion on a face twice as large gives the same speed', () => {
    const near = handSpeed({ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, 100, 0.4);
    const far = handSpeed({ x: 0.45, y: 0.4 }, { x: 0.55, y: 0.4 }, 100, 0.2);
    assert.equal(near?.toFixed(6), '5.000000');
    assert.equal(far?.toFixed(6), '5.000000');
  });
  it('is null without a face width or a positive dt', () => {
    assert.equal(handSpeed({ x: 0, y: 0 }, { x: 1, y: 0 }, 100, 0), null);
    assert.equal(handSpeed({ x: 0, y: 0 }, { x: 1, y: 0 }, 0, 0.2), null);
  });
});
