import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rmsToDb, addSample, baselineStats, zScore, createVad, type LoudnessBaseline } from '../../../src/promptengine/signals/loudness.ts';

describe('rmsToDb', () => {
  it('full scale is 0 dBFS, 0.1 is -20, silence floors at -180', () => {
    assert.equal(rmsToDb(1), 0);
    assert.equal(rmsToDb(0.1), -20);
    assert.equal(rmsToDb(0), -180);
  });
});

describe('per-device baseline (median/MAD)', () => {
  it('uses the -28 / 4 defaults until there is enough speech', () => {
    let b: LoudnessBaseline = { samples: [] };
    for (let i = 0; i < 39; i++) b = addSample(b, -10);
    assert.deepEqual(baselineStats(b), { median: -28, mad: 4 });
  });
  it('switches to the robust median and MAD of its own samples', () => {
    let b: LoudnessBaseline = { samples: [] };
    for (let i = 0; i < 20; i++) b = addSample(b, -30);
    for (let i = 0; i < 20; i++) b = addSample(b, -20);
    assert.deepEqual(baselineStats(b), { median: -25, mad: 5 });
  });
  it('keeps the last 1200 samples so it adapts slowly', () => {
    let b: LoudnessBaseline = { samples: [] };
    for (let i = 0; i < 1300; i++) b = addSample(b, i);
    assert.equal(b.samples.length, 1200);
    assert.equal(b.samples[0], 100);
  });
  it('is plain JSON so it can be stored per deviceId', () => {
    const b = addSample({ samples: [] }, -31);
    assert.deepEqual(JSON.parse(JSON.stringify(b)), { samples: [-31] });
  });
});

describe('zScore', () => {
  it('is 0 at the median', () => {
    assert.equal(zScore(-28, { median: -28, mad: 4 }), 0);
  });
  it('8 dB over a -28/4 baseline is about 1.349', () => {
    assert.equal(zScore(-20, { median: -28, mad: 4 }).toFixed(4), '1.3490');
  });
  it('never divides by a MAD below 1 dB', () => {
    assert.equal(zScore(-27, { median: -28, mad: 0 }).toFixed(4), '0.6745');
  });
});

describe('voice activity', () => {
  // 50 ms ticks: silence, speech, silence, a one-tick click, silence, a one-tick dip inside speech.
  const series: [number, number][] = [];
  for (let t = 0; t <= 5000; t += 50) {
    const speech = (t >= 500 && t < 2000) || t === 3500 || (t >= 4000 && t !== 4500);
    series.push([t, speech ? -25 : -60]);
  }
  const vad = createVad();
  const out = new Map(series.map(([t, db]) => [t, vad.push(t, db)]));

  it('is off during leading silence', () => {
    assert.equal(out.get(400), false);
  });
  it('turns on after 150 ms of speech', () => {
    assert.equal(out.get(600), false);
    assert.equal(out.get(650), true);
    assert.equal(out.get(1950), true);
  });
  it('turns off after 150 ms of silence', () => {
    assert.equal(out.get(2100), true);
    assert.equal(out.get(2150), false);
  });
  it('bridges a short click inside a pause', () => {
    assert.equal(out.get(3500), false);
    assert.equal(out.get(3550), false);
  });
  it('bridges a short dip inside speech', () => {
    assert.equal(out.get(4450), true);
    assert.equal(out.get(4500), true);
    assert.equal(out.get(4550), true);
  });
});
