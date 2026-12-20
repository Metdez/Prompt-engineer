import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../../../src/promptengine/engine/index.ts';
import { buildTimeline, defaultConfig } from './helpers/timeline.ts';

describe('MODE-01: Swarm fires on loud voice, motion, frown, or Victory gesture', () => {
  it('loud voice fires swarm', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, loudnessRelative: 3.5 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'swarm');
  });

  it('high hand motion fires swarm', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, handMotion: 2.5, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'swarm');
  });

  it('brow-down fires swarm', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, browDownLeft: 0.6, browDownRight: 0.6 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'swarm');
  });

  it('Victory gesture fires swarm', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'Victory', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'swarm');
    assert.equal(result.firedFromGesture, true);
  });
});

describe('MODE-02: Research first fires on brow inner-up, head tilt, pauses, or ILoveYou gesture', () => {
  it('brow inner-up fires research_first', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, browInnerUp: 0.6 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'research_first');
  });

  it('head tilt fires research_first', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, headRoll: 22 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'research_first');
  });

  it('long pause fires research_first', () => {
    const tl = buildTimeline({
      durationMs: 5000,
      segments: [
        { from: 0, to: 1000, loudnessRelative: 2.0, pauseMs: 0 },
        { from: 1000, to: 4000, pauseMs: 100 },
        { from: 4000, to: 5000, loudnessRelative: 2.0, pauseMs: 0 },
      ],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'research_first');
  });

  it('ILoveYou gesture fires research_first', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'ILoveYou', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'research_first');
    assert.equal(result.firedFromGesture, true);
  });
});

describe('MODE-03: Keep going fires on smile, nod, thumbs-up, or OK gesture', () => {
  it('smile while not speaking fires keep_going', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, mouthSmileLeft: 0.6, mouthSmileRight: 0.6, pauseMs: 100 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'keep_going');
  });

  it('Thumb_Up gesture fires keep_going', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'Thumb_Up', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'keep_going');
    assert.equal(result.firedFromGesture, true);
  });

  it('OK gesture fires keep_going', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'OK', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'keep_going');
    assert.equal(result.firedFromGesture, true);
  });
});

describe('MODE-04: At most one mode; gesture always wins; near-tie gives research', () => {
  it('gesture beats stronger face/voice evidence', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [
        { from: 0, to: 3000, loudnessRelative: 4.0, browDownLeft: 0.7, browDownRight: 0.7 },
        { from: 500, to: 2500, gesture: 'Thumb_Up', gestureScore: 0.9, handDetected: true },
      ],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'keep_going');
    assert.equal(result.firedFromGesture, true);
  });

  it('near-tie between swarm and research gives research', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [
        { from: 0, to: 3000, loudnessRelative: 2.5, browDownLeft: 0.45, browDownRight: 0.45, browInnerUp: 0.45, headRoll: 15 },
      ],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'research_first');
  });

  it('clear swarm evidence wins over weak research', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [
        { from: 0, to: 3000, loudnessRelative: 4.0, handMotion: 2.5, handDetected: true, browDownLeft: 0.6, browDownRight: 0.6 },
      ],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'swarm');
  });
});

describe('MODE-06: Modes do not fire at random', () => {
  it('one-frame spike does not fire', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 1500, to: 1600, loudnessRelative: 5.0 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, null);
  });

  it('short gesture (150ms) does not fire', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 1000, to: 1150, gesture: 'Victory', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, null);
  });

  it('talking-only neutral signals yield no mode', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, loudnessRelative: 1.0, pauseMs: 0 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, null);
  });
});

describe('MODE-07: Swarm and Research fire from voice alone with camera off', () => {
  it('loud voice with camera off fires swarm', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      cameraOff: true,
      segments: [{ from: 0, to: 3000, loudnessRelative: 3.5 }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'swarm');
  });

  it('long pause with camera off fires research_first', () => {
    const tl = buildTimeline({
      durationMs: 5000,
      cameraOff: true,
      segments: [
        { from: 0, to: 1000, loudnessRelative: 2.0, pauseMs: 0 },
        { from: 1000, to: 4000, pauseMs: 100 },
        { from: 4000, to: 5000, loudnessRelative: 2.0, pauseMs: 0 },
      ],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'research_first');
  });
});

describe('MODE-09/10/11: Gesture-only modes fire only on gesture', () => {
  it('Open_Palm fires plan_first', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'Open_Palm', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'plan_first');
  });

  it('Call_Me fires grill_me', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'Call_Me', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'grill_me');
  });

  it('Thumb_Down fires review_it', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 500, to: 2500, gesture: 'Thumb_Down', gestureScore: 0.9, handDetected: true }],
    });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, 'review_it');
  });

  it('strong face/voice never yields gesture-only modes', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [
        { from: 0, to: 3000, loudnessRelative: 4.0, browDownLeft: 0.7, browDownRight: 0.7, browInnerUp: 0.7, headRoll: 25, handMotion: 3.0, handDetected: true },
      ],
    });
    const result = decide(tl, defaultConfig());
    assert.ok(result.mode !== 'plan_first');
    assert.ok(result.mode !== 'grill_me');
    assert.ok(result.mode !== 'review_it');
  });
});

describe('MODE-08: Disabled modes never fire', () => {
  it('disabled swarm does not fire on loud voice', () => {
    const tl = buildTimeline({
      durationMs: 3000,
      segments: [{ from: 0, to: 3000, loudnessRelative: 4.0 }],
    });
    const result = decide(tl, defaultConfig({ enabledModes: ['research_first', 'keep_going'] }));
    assert.ok(result.mode !== 'swarm');
  });
});

describe('Edge cases', () => {
  it('empty timeline returns none', () => {
    const result = decide({ frames: [], durationMs: 0 }, defaultConfig());
    assert.equal(result.mode, null);
  });

  it('single-frame timeline returns none', () => {
    const tl = buildTimeline({ durationMs: 100 });
    const result = decide(tl, defaultConfig());
    assert.equal(result.mode, null);
  });
});
