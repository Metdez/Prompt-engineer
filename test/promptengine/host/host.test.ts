import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHost, type HostParts } from '../../../src/promptengine/host.ts';
import type { FrameFeatures } from '../../../src/promptengine/contracts.ts';

// Upstream text that must reach paste unchanged when Prompt Engine is off or broken.
const TRANSCRIPTS = [
  '',
  ' ',
  '   leading and trailing   ',
  'fix the login bug',
  'line one\nline two\n',
  '\n\n',
  'tabs\tand\r\nCRLF',
  'unicode: naïve café 日本語 🚀',
  'numbers 3.14 and paths /usr/local/bin and https://example.com?a=1&b=2',
  '<transcript>echo</transcript>',
  'x'.repeat(20000),
];

const boom = () => {
  throw new Error('part failed');
};

const throwingParts: HostParts = {
  isEnabled: () => true,
  capture: { start: boom, stop: boom },
  decide: boom,
  modeBlock: boom,
  finalize: async () => boom(),
};

const frame = { t: 0, rms: 0.2, handMotion: 0.1 } as unknown as FrameFeatures;

function exerciseAll(host: ReturnType<typeof createHost>) {
  host.beginSession({ sessionId: 's1', language: 'en' });
  host.setCameraState('running');
  host.onFrame(frame);
  host.endSession();
  host.cancelSession();
  host.endSession();
}

describe('host: pass-through when disabled', () => {
  it('finalize returns the exact transcript for every case', async () => {
    const host = createHost({ isEnabled: () => false });
    for (const transcript of TRANSCRIPTS) {
      const out = await host.finalize({ transcript, cleanupEnabled: true });
      assert.equal(out.text, transcript);
      assert.equal(out.kind, 'raw-transcript');
    }
  });

  it('modeBlock is empty and the mode is null', () => {
    const host = createHost({ isEnabled: () => false, decide: () => ({ mode: 'swarm', evidence: [], firedFromGesture: true }) });
    exerciseAll(host);
    assert.equal(host.currentMode(), null);
    assert.equal(host.modeBlock('swarm'), '');
  });

  it('defaults to disabled with no parts given', async () => {
    const host = createHost();
    exerciseAll(host);
    assert.equal(host.currentMode(), null);
    assert.equal(host.modeBlock(host.currentMode()), '');
    assert.equal((await host.finalize({ transcript: 'hello there', cleanupEnabled: false })).text, 'hello there');
  });

  it('a throwing isEnabled counts as disabled', async () => {
    const host = createHost({ isEnabled: boom });
    assert.equal((await host.finalize({ transcript: 'abc', cleanupEnabled: true })).text, 'abc');
  });
});

describe('host: never throws when every part throws', () => {
  it('session methods do not throw', () => {
    const host = createHost(throwingParts);
    assert.doesNotThrow(() => exerciseAll(host));
    assert.equal(host.currentMode(), null);
  });

  it('finalize returns the exact transcript for every case', async () => {
    const host = createHost({ ...throwingParts, decide: () => ({ mode: 'swarm', evidence: [], firedFromGesture: true }) });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.endSession();
    assert.equal(host.currentMode(), 'swarm');
    assert.equal(host.modeBlock('swarm'), '');
    for (const transcript of TRANSCRIPTS) {
      const out = await host.finalize({ transcript, cleanupEnabled: true });
      assert.equal(out.text, transcript);
    }
  });

  it('a finalize part that returns junk falls back to the transcript', async () => {
    const host = createHost({
      isEnabled: () => true,
      decide: () => ({ mode: 'swarm', evidence: [], firedFromGesture: false }),
      finalize: async () => ({ kind: 'rewritten', text: undefined }) as never,
    });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.endSession();
    assert.equal((await host.finalize({ transcript: 'keep me', cleanupEnabled: true })).text, 'keep me');
  });
});

describe('host: enabled wiring', () => {
  it('opens capture on begin, closes it on end, decides on the collected frames', () => {
    const calls: string[] = [];
    let seen = -1;
    const host = createHost({
      isEnabled: () => true,
      capture: { start: () => calls.push('start'), stop: () => calls.push('stop') },
      decide: (timeline) => {
        seen = timeline.frames.length;
        return { mode: 'plan_first', evidence: [], firedFromGesture: true };
      },
    });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.onFrame(frame);
    host.onFrame(frame);
    host.endSession();
    host.endSession();
    assert.deepEqual(calls, ['start', 'stop']);
    assert.equal(seen, 2);
    assert.equal(host.currentMode(), 'plan_first');
  });

  it('cancel closes capture and clears the mode', () => {
    const calls: string[] = [];
    const host = createHost({
      isEnabled: () => true,
      capture: { start: () => calls.push('start'), stop: () => calls.push('stop') },
      decide: () => ({ mode: 'swarm', evidence: [], firedFromGesture: false }),
    });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.cancelSession();
    host.endSession();
    assert.deepEqual(calls, ['start', 'stop']);
    assert.equal(host.currentMode(), null);
  });

  it('a new session clears the previous mode', () => {
    let mode: string | null = 'swarm';
    const host = createHost({ isEnabled: () => true, decide: () => ({ mode, evidence: [], firedFromGesture: false }) });
    host.beginSession({ sessionId: 'a', language: 'en' });
    host.endSession();
    assert.equal(host.currentMode(), 'swarm');
    mode = null;
    host.beginSession({ sessionId: 'b', language: 'en' });
    assert.equal(host.currentMode(), null);
  });

  it('modeBlock and finalize go through the prompt parts', async () => {
    const host = createHost({
      isEnabled: () => true,
      decide: () => ({ mode: 'review_it', evidence: [], firedFromGesture: true }),
      modeBlock: (mode) => `INSTRUCTION ${mode}`,
      finalize: async ({ transcript, mode, cleanupEnabled }) => ({
        kind: 'snippet-appended',
        text: `${transcript} + ${mode} + ${cleanupEnabled}`,
        snippet: 'S',
      }),
    });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.endSession();
    assert.equal(host.modeBlock(host.currentMode()), 'INSTRUCTION review_it');
    assert.equal(host.modeBlock(null), '');
    const out = await host.finalize({ transcript: 'go', cleanupEnabled: false });
    assert.equal(out.text, 'go + review_it + false');
  });

  it('with no mode decided, finalize passes the transcript through', async () => {
    const host = createHost({
      isEnabled: () => true,
      finalize: async () => ({ kind: 'rewritten', text: 'changed' }),
    });
    host.beginSession({ sessionId: 's', language: 'en' });
    host.endSession();
    assert.equal((await host.finalize({ transcript: 'same', cleanupEnabled: true })).text, 'same');
  });

  it('live updates reach subscribers until they unsubscribe; a throwing subscriber is contained', () => {
    const host = createHost({ isEnabled: () => true });
    const seen: boolean[] = [];
    host.onLiveUpdate(boom);
    const off = host.onLiveUpdate((s) => seen.push(s.recording));
    host.beginSession({ sessionId: 's', language: 'en' });
    host.endSession();
    off();
    host.beginSession({ sessionId: 's', language: 'en' });
    assert.deepEqual(seen, [true, false]);
  });
});
