import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { guardTask, assertLocalBase, loadVision } from '../../../../src/promptengine/signals/capture/mediapipe.ts';

const frame = {} as TexImageSource;

describe('MediaPipe call guard', () => {
  it('timestamps strictly increase even when the clock repeats or goes back', () => {
    const seen: number[] = [];
    const clock = [100, 100, 90, 250];
    const g = guardTask((_f, ts) => seen.push(ts), () => {}, () => clock.shift()!);
    for (let i = 0; i < 4; i++) g.run(frame);
    assert.deepEqual(seen, [100, 101, 102, 250]);
  });

  it('after one throw the task is never called again', () => {
    let calls = 0;
    const g = guardTask(() => { calls++; throw new Error('Packet timestamp mismatch'); }, () => {}, () => 1);
    assert.equal(g.run(frame), null);
    assert.equal(g.run(frame), null);
    assert.equal(calls, 1);
  });

  it('nothing runs after close, close runs once and its throw is swallowed', () => {
    let calls = 0;
    let closes = 0;
    const g = guardTask(() => { calls++; return 1; }, () => { closes++; throw new Error('Aborted()'); }, () => 1);
    assert.equal(g.run(frame), 1);
    g.close();
    g.close();
    assert.equal(g.run(frame), null);
    assert.equal(calls, 1);
    assert.equal(closes, 1);
  });
});

describe('SIG-06: the wasm base is always app-local', () => {
  it('rejects http(s) and protocol-relative bases', () => {
    for (const b of ['https://www.gstatic.com/mediapipe/tasks-vision/1.5.0/wasm', 'http://localhost/x', '//cdn.example/x']) {
      assert.throws(() => assertLocalBase(b));
    }
  });
  it('accepts the app scheme and file paths', () => {
    assertLocalBase('peasset://mp/wasm');
    assertLocalBase('file:///Applications/Prompt Engine.app/Contents/Resources/mediapipe/wasm');
    assertLocalBase('/mp/wasm');
  });
  it('loadVision refuses a CDN base before loading anything', async () => {
    const empty = new Uint8Array(0);
    await assert.rejects(loadVision({ wasmBase: 'https://www.gstatic.com/x', faceModel: empty, handModel: empty }), /app-local/);
  });
});
