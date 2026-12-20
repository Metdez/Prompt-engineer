import { test } from "node:test";
import assert from "node:assert/strict";
import { heldSpan, longestPause, nodAmplitude, sustainedPeak } from "../../../src/promptengine/engine/aggregate.ts";

const range = (ms: number, hz = 10) => Array.from({ length: Math.ceil((ms * hz) / 1000) }, (_, i) => Math.round((i * 1000) / hz));
const NOD = { gate: 3, minMs: 150, maxMs: 600, spanMs: 1500, detrendMs: 1100 };

test("sustainedPeak ignores a one-frame spike and reports a held plateau with its window", () => {
  const ts = range(2000);
  assert.equal(sustainedPeak(ts, ts.map((t) => (t === 1000 ? 0.9 : 0.1)), 400, 0.25)!.raw, 0.1);
  const p = sustainedPeak(ts, ts.map((t) => (t >= 800 && t < 1400 ? 0.6 : 0.1)), 400, 0.25)!;
  assert.equal(p.raw, 0.6);
  assert.deepEqual([p.tStart, p.tEnd], [700, 1100]); // q = 0.25 lets one low frame into the window
});

test("sustainedPeak is the same at 10 Hz and 15 Hz, and null when the data never spans the hold", () => {
  const f = (t: number) => (t >= 800 && t < 1400 ? 0.6 : 0.1);
  for (const hz of [10, 15]) assert.equal(sustainedPeak(range(2000, hz), range(2000, hz).map(f), 400, 0.25)!.raw, 0.6);
  assert.equal(sustainedPeak([0, 100], [1, 1], 400, 0), null);
});

test("nodAmplitude finds a +/-6 degree nod and ignores a +/-1.5 degree talking bob and stillness", () => {
  const ts = range(3000);
  const nod = nodAmplitude(ts, ts.map((t) => 6 * Math.sin((2 * Math.PI * t) / 600)), NOD)!;
  assert.ok(nod.raw > 10 && nod.raw < 12.5, String(nod.raw));
  assert.equal(nodAmplitude(ts, ts.map((t) => 1.5 * Math.sin((2 * Math.PI * t) / 600)), NOD), null);
  assert.equal(nodAmplitude(ts, ts.map(() => 0), NOD), null);
});

test("nodAmplitude needs three half-swings: a single dip is not a nod", () => {
  const ts = range(3000);
  assert.equal(nodAmplitude(ts, ts.map((t) => (t >= 1000 && t < 1300 ? -8 : 0)), NOD), null);
});

test("longestPause bridges a one-frame blip and ignores leading and trailing silence", () => {
  const ts = range(5000);
  // speech to 900, silence, one blip at 2300, silence, speech from 3000
  const xs = ts.map((t) => (t < 1000 || t === 2300 || t >= 3000 ? 1 : 0));
  const p = longestPause(ts, xs, 150)!;
  assert.equal(p.raw, 2.1);
  assert.deepEqual([p.tStart, p.tEnd], [900, 3000]);
  assert.equal(longestPause(ts, ts.map(() => 0), 150), null);
  assert.equal(longestPause(ts, ts.map((t) => (t >= 1000 && t < 4000 ? 1 : 0)), 150), null);
});

test("heldSpan bridges one missed frame at 10 Hz but not a 300 ms gap", () => {
  const ts = range(2000);
  assert.equal(heldSpan(ts, ts.map((t) => t >= 500 && t <= 1000 && t !== 700), 250)!.raw, 500);
  assert.equal(heldSpan(ts, ts.map((t) => t >= 500 && t <= 1000 && t !== 700 && t !== 800), 250)!.raw, 100);
  assert.equal(heldSpan(ts, ts.map(() => false), 250), null);
});
