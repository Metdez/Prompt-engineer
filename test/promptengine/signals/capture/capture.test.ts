import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCapture } from '../../../../src/promptengine/signals/capture/capture.ts';
import { fakeWorld } from '../helpers/fakeMedia.ts';
import { subscribePreview, subscribePreviewHand } from '../../../../src/promptengine/signals/capture/camera.ts';

const flush = () => new Promise((r) => setImmediate(r));
const ON = { cameraEnabled: true, cameraDeviceId: null, micDeviceId: null };
const OFF = { ...ON, cameraEnabled: false };

describe('PRIV-01: camera only while recording', () => {
  it('begin opens one video and one mic stream; end stops every track before returning', async () => {
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    assert.deepEqual(w.calls, [{ video: false, audio: true }, { video: true, audio: false }]);
    w.tick(10);
    const tl = cap.end();
    assert.equal(w.tracks.length, 2);
    assert.ok(w.tracks.every((t) => t.stopped));
    assert.ok(w.tracks.every((t) => t.enabledWrites === 0));
    assert.equal(w.meterStopped, 1);
    assert.equal(w.loopRunning, false);
    assert.equal(tl.camera, 'live');
    assert.equal(tl.frames.length, 10);
    assert.deepEqual(w.states, ['off', 'live', 'off']);
  });

  it('nothing is opened between recordings, and warm() never opens a device', async () => {
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.warm();
    assert.equal(w.calls.length, 0);
    await cap.begin(ON);
    cap.end();
    w.tick(5);
    assert.equal(w.calls.length, 2);
    assert.equal(w.frames.length, 0);
  });

  it('end() during a slow camera open still stops the stream when it arrives', async () => {
    const w = fakeWorld();
    w.world.holdVideo = true;
    const cap = createCapture(w.deps);
    const begun = cap.begin(ON);
    await flush();
    cap.end();
    w.releaseVideo();
    await begun;
    const video = w.tracks.find((t) => t.kind === 'video')!;
    assert.equal(video.stopped, true);
  });
});

describe('the on-screen preview shows the recording\'s own stream, only while it records', () => {
  it('gets the camera stream at begin and null at end; a camera-off recording never gets one', async () => {
    const seen: (MediaStream | null)[] = [];
    const off = subscribePreview((s) => seen.push(s));
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    assert.equal(seen.length, 2);
    assert.equal(seen[0], null);
    const video = w.tracks.find((t) => t.kind === 'video')!;
    assert.deepEqual(seen[1]!.getTracks(), [video], 'the same tracks, not a copy');
    cap.end();
    assert.equal(seen[2], null);
    assert.equal(video.stopped, true);

    await cap.begin(OFF);
    cap.end();
    assert.equal(seen.length, 3, 'camera off: nothing to preview');
    off();
  });
});

describe('PRIV-03: one switch turns the camera off', () => {
  it('cameraEnabled false never asks for video, and voice numbers still flow', async () => {
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.begin(OFF);
    w.rms(0.05);
    w.tick(3);
    const tl = cap.end();
    assert.ok(w.calls.every((c) => !c.video));
    assert.equal(tl.camera, 'off');
    assert.equal(w.world.faceCalls + w.world.handCalls, 0);
    assert.equal(tl.frames.length, 3);
    const { loudnessZ, ...rest } = tl.frames[0];
    assert.deepEqual(rest, { t: 40, face: null, gesture: null, handVel: null, motion: 0, speaking: false });
    assert.equal(loudnessZ.toFixed(4), '0.3338'); // -26.02 dBFS against the -28 / 4 default baseline
  });
});

describe('SIG-05: no camera, denied or busy falls back to voice, told once', () => {
  for (const name of ['NotFoundError', 'OverconstrainedError', 'NotAllowedError', 'NotReadableError', 'AbortError', 'SecurityError']) {
    it(`${name} -> unavailable, voice frames still emitted`, async () => {
      const w = fakeWorld({ videoError: name });
      const cap = createCapture(w.deps);
      await cap.begin(ON);
      w.tick(2);
      const tl = cap.end();
      assert.equal(tl.camera, 'unavailable');
      assert.equal(tl.frames.length, 2);
      assert.equal(tl.frames[1].face, null);
      assert.equal(w.notices, 1);
    });
  }

  it('no videoinput device -> unavailable without calling getUserMedia for video', async () => {
    const w = fakeWorld({ videoinput: false });
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    assert.ok(w.calls.every((c) => !c.video));
    assert.equal(cap.end().camera, 'unavailable');
  });

  it('no first frame within 3 s -> camera stopped, unavailable', async () => {
    const w = fakeWorld({ frameReady: false });
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    w.tick(2);
    assert.equal(w.frames[1].warmup, true);
    w.fireTimeouts();
    assert.equal(w.tracks.find((t) => t.kind === 'video')!.stopped, true);
    w.tick(1);
    assert.equal(w.frames[2].warmup, undefined);
    assert.equal(cap.end().camera, 'unavailable');
  });

  it('the notice is given once per app session, not once per recording', async () => {
    const w = fakeWorld({ videoError: 'NotReadableError' });
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    cap.end();
    await cap.begin(ON);
    cap.end();
    assert.equal(w.notices, 1);
  });
});

describe('the loop', () => {
  it('interleaves face and hand and emits K1 numbers', async () => {
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    w.tick(25);
    const tl = cap.end();
    assert.equal(w.world.handCalls, 15);
    assert.equal(w.world.faceCalls, 10);
    const last = tl.frames.at(-1)!;
    assert.equal(last.face?.blendshapes.browInnerUp, 0.6);
    assert.deepEqual(last.gesture, { id: 'Thumb_Up', score: 0.9 });
    assert.equal(last.handVel, 0);
    assert.ok(tl.frames.every((f, i) => i === 0 || f.t > tl.frames[i - 1].t));
  });

  it('a confirmGesture seam decides which gesture counts', async () => {
    const w = fakeWorld();
    const cap = createCapture({ ...w.deps, confirmGesture: () => null });
    await cap.begin(ON);
    w.tick(5);
    assert.ok(cap.end().frames.every((f) => f.gesture === null));
  });

  it('each hand tick publishes the tracked hand to the preview; end clears it', async () => {
    const w = fakeWorld();
    const seen: (number[] | null)[] = [];
    const off = subscribePreviewHand((h) => seen.push(h));
    const cap = createCapture(w.deps);
    await cap.begin(ON);
    w.tick(6);
    assert.ok(seen.some((h) => Array.isArray(h) && h.length === 42), 'hand landmarks reached the preview');
    cap.end();
    assert.equal(seen.at(-1), null);
    off();
  });

  it('the hand task and the gesture check get the same frame copy, and its shape sets the aspect', async () => {
    const w = fakeWorld();
    const frame = { width: 320, height: 180 };
    const seen: unknown[] = [];
    const aspects: number[] = [];
    const cap = createCapture({
      ...w.deps,
      frames: (s) => ({ ...w.deps.frames!(s), frame: frame as unknown as TexImageSource }),
      loadVision: async () => {
        const v = await w.deps.loadVision();
        return { ...v, hand: (f) => (seen.push(f), v.hand(f)) };
      },
      confirmGesture: (raw, _t, _r, aspect) => (aspects.push(aspect), raw),
    });
    await cap.begin(ON);
    w.tick(6);
    cap.end();
    assert.ok(seen.length > 0 && seen.every((f) => f === frame));
    assert.ok(aspects.length > 0 && aspects.every((a) => Math.abs(a - 16 / 9) < 1e-9));
  });

  it('meters the selected mic, and the default mic when that device is gone', async () => {
    const w = fakeWorld();
    const asked: unknown[] = [];
    const media = {
      ...w.deps.media,
      getUserMedia: async (c?: MediaStreamConstraints) => {
        const id = ((c?.audio || {}) as { deviceId?: { exact: string } }).deviceId?.exact ?? null;
        asked.push(id);
        if (id === 'unplugged') throw Object.assign(new Error('gone'), { name: 'OverconstrainedError' });
        return w.deps.media.getUserMedia(c);
      },
    };
    const cap = createCapture({ ...w.deps, media });
    await cap.begin({ ...OFF, micDeviceId: 'usb-mic-7' });
    cap.end();
    await cap.begin({ ...OFF, micDeviceId: 'unplugged' });
    w.rms(0.05);
    w.tick(1);
    cap.end();
    assert.deepEqual(asked, ['usb-mic-7', 'unplugged', null]);
    assert.equal(w.tracks.filter((t) => t.kind === 'audio').length, 2, 'the fallback stream was opened and stopped');
    assert.ok(w.tracks.every((t) => t.stopped));
  });

  it('updates the per-device loudness baseline only from speaking ticks', async () => {
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.begin({ ...OFF, micDeviceId: 'mic-1' });
    w.rms(0.0001); // room noise at t=0
    for (let i = 0; i < 10; i++) {
      w.tick(1);
      w.rms(0.05); // speech from t=40; speaking is confirmed 150 ms later, at t=200
    }
    cap.end();
    assert.equal(w.saved['mic-1'].samples.length, 6);
    assert.equal(w.saved['mic-1'].samples[0].toFixed(2), '-26.02');
  });
});
