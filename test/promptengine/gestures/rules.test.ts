import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GESTURE_DEFAULTS } from '../../../src/promptengine/gestures/index.ts';
import { ruleCandidates } from '../../../src/promptengine/gestures/rules.ts';
import { makeHand, observe, POSES, OWNER, type Pose, type Place } from './synth.ts';

const ids = (pose: Pose, place: Place, label: string | null = null, speed = 0) =>
  ruleCandidates(observe(makeHand(pose, place), { left: place.left, label, aspect: place.aspect }), speed, GESTURE_DEFAULTS).map((c) => c.id);

describe('built-in rules, one frame', () => {
  it('GEST-01: Victory, L and OK from geometry alone (no canned label)', () => {
    assert.deepEqual(ids(POSES.victory, OWNER), ['Victory']);
    assert.deepEqual(ids(POSES.l, OWNER), ['gesture:l']);
    assert.deepEqual(ids(POSES.ok, OWNER), ['gesture:ok']);
  });

  it('a narrower L, like the owner\'s (thumb about 48° from the index), still counts; a thumb beside the index does not', () => {
    assert.deepEqual(ids({ ...POSES.l, thumb: { angle: 50, curl: 0 } }, OWNER), ['gesture:l']);
    assert.deepEqual(ids({ ...POSES.l, thumb: { angle: 45, curl: 0 } }, { ...OWNER, roll: 22 }), ['gesture:l']);
    assert.deepEqual(ids(POSES.pointingThumbBeside, OWNER), []);
  });

  it('narrow V counts as Victory even when MediaPipe labels it Pointing_Up', () => {
    assert.deepEqual(ids(POSES.victoryNarrow, OWNER, 'Pointing_Up'), ['Victory']);
  });

  it('canned label adds its score; a contradicting canned label blocks a canned-backed id', () => {
    const c = ruleCandidates(observe(makeHand(POSES.victory, OWNER), { label: 'Victory', score: 0.93 }), 0, GESTURE_DEFAULTS);
    assert.deepEqual(c, [{ id: 'Victory', score: 0.93 }]);
    assert.deepEqual(ids(POSES.victory, OWNER, 'Closed_Fist'), []);
  });

  it('a canned label without matching geometry fires nothing', () => {
    assert.deepEqual(ids(POSES.fist, OWNER, 'Victory'), []);
    assert.deepEqual(ids(POSES.pointingUp, OWNER, 'Thumb_Up'), []);
  });

  it('L needs the thumb out sideways: thumb beside the index is not L', () => {
    assert.deepEqual(ids(POSES.pointingThumbBeside, OWNER), []);
    assert.deepEqual(ids(POSES.pointingUp, OWNER), []);
  });

  it('GEST-06: thumbs up and down are told apart by orientation, not label', () => {
    const up = { wrist: [0.5, 0.7] as [number, number], scale: 0.22, roll: 90 };
    const down = { ...up, wrist: [0.5, 0.35] as [number, number], roll: -90 };
    assert.deepEqual(ids(POSES.thumb, up), ['Thumb_Up']);
    assert.deepEqual(ids(POSES.thumb, down), ['Thumb_Down']);
    assert.deepEqual(ids(POSES.thumb, down, 'Thumb_Up'), []);
    assert.deepEqual(ids(POSES.thumb, { ...up, roll: 0 }), []); // thumb sideways
  });

  it('GEST-06: call me is thumb + pinky; ILoveYou and a half-curled pinky are not', () => {
    assert.deepEqual(ids(POSES.callMe, { ...OWNER, wrist: [0.55, 0.95] }), ['gesture:call_me']);
    assert.deepEqual(ids(POSES.iLoveYou, OWNER), []);
    const halfPinky: Pose = { ...POSES.thumb, curls: [1, 1, 1, 0.25] };
    assert.deepEqual(ids(halfPinky, { wrist: [0.5, 0.7], scale: 0.22, roll: 90 }), []);
  });

  it('GEST-06: open palm needs palm toward the camera, upright, steady and high', () => {
    const place: Place = { wrist: [0.5, 0.95], scale: 0.25 };
    assert.deepEqual(ids(POSES.palm, place), ['Open_Palm']);
    assert.deepEqual(ids(POSES.palm, { ...place, left: true }), ['Open_Palm']);
    assert.deepEqual(ids(POSES.palm, { ...place, yaw: 180 }), []);
    assert.deepEqual(ids(POSES.palm, { ...place, roll: 45 }), []);
    assert.deepEqual(ids(POSES.palm, place, null, 0.8), []);
    assert.deepEqual(ids(POSES.palm, { ...place, wrist: [0.5, 1.1] }), []);
  });
});
