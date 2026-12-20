import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METER_WORKLET_SOURCE } from '../../../../src/promptengine/signals/capture/meter.ts';

// Runs the worklet source against a stand-in AudioWorkletGlobalScope.
function loadProcessor(sampleRate: number) {
  const posted: number[] = [];
  let Proc: new () => { process(inputs: Float32Array[][]): boolean } = null as never;
  class AudioWorkletProcessor {
    port = { postMessage: (m: number) => posted.push(m) };
  }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', METER_WORKLET_SOURCE)(
    AudioWorkletProcessor,
    (_name: string, c: typeof Proc) => { Proc = c; },
    sampleRate,
  );
  return { proc: new Proc(), posted };
}

describe('AudioWorklet RMS meter', () => {
  it('posts one RMS per 1/20 s block (20 Hz)', () => {
    const { proc, posted } = loadProcessor(48000); // 2400-sample blocks
    const half = new Float32Array(128).fill(0.5);
    for (let i = 0; i < 38; i++) proc.process([[half]]); // 4864 samples
    assert.deepEqual(posted, [0.5, 0.5]);
  });
  it('a square wave of +/-0.1 has RMS 0.1; silence 0', () => {
    const { proc, posted } = loadProcessor(2560); // 128-sample blocks
    proc.process([[Float32Array.from({ length: 128 }, (_, i) => (i % 2 ? 0.1 : -0.1))]]);
    proc.process([[new Float32Array(128)]]);
    assert.equal(posted[0].toFixed(6), '0.100000');
    assert.equal(posted[1], 0);
  });
  it('keeps running with no input', () => {
    const { proc } = loadProcessor(48000);
    assert.equal(proc.process([[]]), true);
  });
});
