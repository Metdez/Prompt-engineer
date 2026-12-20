// Every gesture threshold in one place, so tuning on real recordings needs no code edit.
// All values are starting points from a synthetic hand model (04-RESEARCH.md A1-A4); none are measured on a camera.
export const GESTURE_DEFAULTS = {
  // finger ratio |tip - wrist| / |mcp - wrist|: above extendedMin = extended, below curledMax = curled, between = unknown
  curl: { extendedMin: 1.6, curledMax: 1.2 },
  // thumb ratio |thumb tip - pinky mcp| / |thumb mcp - pinky mcp|
  thumb: { extendedMin: 1.25, curledMax: 1.0 },
  lAngleDeg: { min: 35, max: 125 }, // thumb direction vs index direction; the owner's L photo measures 48°
  okTipGapMax: 0.3, // |thumb tip - index tip| / hand scale
  callMePinkyMargin: 0.05, // pinky ratio must clear curl.extendedMin by this much
  thumbDirMaxDeg: 40, // thumbs up/down: thumb within this angle of vertical
  victoryRollMaxDeg: 50,
  palmRollMaxDeg: 30,
  guards: {
    minHandScale: 0.08, // wrist to middle knuckle, in frame heights
    handTopMaxY: 0.6, // highest landmark must be above this (0 = top of frame); the wrist may be off-frame
    palmTopMaxY: 0.5,
    maxSpeed: 1.0, // hand lengths per second
    palmMaxSpeed: 0.5,
    speedWindowMs: 250, // speed is measured over at least this span, so tracking jitter on a small hand is not movement
  },
  // canned MediaPipe labels each built-in accepts; null (no label) is always accepted. Victory takes Pointing_Up for the narrow V.
  labels: {
    Victory: ['Victory', 'None', 'Pointing_Up'],
    Thumb_Up: ['Thumb_Up', 'None'],
    Thumb_Down: ['Thumb_Down', 'None'],
    Open_Palm: ['Open_Palm', 'None'],
  } as Record<string, string[]>,
  geometryScore: 0.7, // score when geometry alone decides
  holdMs: {
    Victory: 400,
    'gesture:l': 500,
    'gesture:ok': 450,
    Thumb_Up: 400,
    Open_Palm: 800,
    'gesture:call_me': 700,
    Thumb_Down: 600,
    taught: 500,
  } as Record<string, number>,
  // Under CPU load the scheduler checks hands only every ~250 ms (measured 235-282 ms), so both must span one slow gap.
  graceMs: 320, // a gap shorter than this does not reset a hold
  exitMs: 350, // a confirmed gesture is released after this long without it
  knn: { tau: 0.45, ratio: 0.8, fewSamples: 10, fewTauScale: 1.25 },
  teach: {
    minFrames: 20,
    maxFrames: 30,
    inFrameMin: -0.05,
    inFrameMax: 1.05,
    minSpread: 0.002,
    maxSpread: 0.6,
    confusionMargin: 1.3, // new samples must sit further than tau * margin from other gestures
    confusionShare: 0.95,
  },
  library: { maxBytes: 1_000_000, maxTemplates: 50, maxVectors: 200, maxTotalVectors: 2000, maxLabel: 40, maxTarget: 64 },
};

export type GestureConfig = typeof GESTURE_DEFAULTS;
