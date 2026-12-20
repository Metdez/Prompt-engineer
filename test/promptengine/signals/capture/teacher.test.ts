import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTeacher } from '../../../../src/promptengine/signals/capture/teacher.ts';
import { createCapture } from '../../../../src/promptengine/signals/capture/capture.ts';
import type { TeacherFrame } from '../../../../src/promptengine/contracts.ts';
import { fakeWorld } from '../helpers/fakeMedia.ts';

const flush = () => new Promise((r) => setImmediate(r));
const delivered = () => new Promise((r) => setTimeout(r, 20)); // BroadcastChannel delivers on a later turn

function teach(opts: Parameters<typeof fakeWorld>[0] = {}) {
  const w = fakeWorld(opts);
  return { w, teacher: createTeacher(w.deps) };
}

describe('GEST-04 teacher: camera only from start, every exit stops every track', () => {
  it('start opens one video stream and no mic; stop ends every track, the loop and the preview', async () => {
    const { w, teacher } = teach();
    assert.equal(w.calls.length, 0, 'nothing opens before start');
    const video = { srcObject: null as unknown };
    teacher.attachPreview(video as HTMLVideoElement);
    assert.deepEqual(await teacher.start(), { camera: 'live' });
    assert.deepEqual(w.calls, [{ video: true, audio: false }]);
    assert.ok(video.srcObject, 'the preview shows the stream');
    teacher.stop();
    assert.equal(w.tracks.length, 1);
    assert.ok(w.tracks.every((t) => t.stopped && t.enabledWrites === 0));
    assert.equal(w.loopRunning, false);
    assert.equal(w.framesClosed, 1);
    assert.equal(video.srcObject, null);
  });

  it('frames carry the 42 landmark numbers and the reported handedness', async () => {
    const { w, teacher } = teach();
    const seen: TeacherFrame[] = [];
    teacher.onFrame((f) => seen.push(f));
    await teacher.start();
    w.tick();
    assert.equal(seen.length, 1);
    assert.equal(seen[0].landmarks?.length, 42);
    assert.deepEqual(seen[0].landmarks?.slice(0, 2), [0.4, 0.6]);
    assert.equal(seen[0].handedness, 'Left');
    assert.equal(seen[0].recognized, 'Thumb_Up');
    assert.equal(seen[0].face, null);
    teacher.stop();
  });

  it('captureSamples resolves with the next n frames that show a hand, reporting progress', async () => {
    const { w, teacher } = teach();
    await teacher.start();
    const progress: number[] = [];
    const got = teacher.captureSamples(3, (n, total) => progress.push(n * 10 + total));
    w.world.handInView = false;
    w.tick(2);
    w.world.handInView = true;
    w.tick(4);
    const frames = await got;
    assert.equal(frames.length, 3);
    assert.ok(frames.every((f) => f.landmarks?.length === 42 && f.handedness === 'Left'));
    assert.deepEqual(progress, [13, 23, 33]);
    teacher.stop();
  });

  it('stop during a capture rejects it and stops the track', async () => {
    const { w, teacher } = teach();
    await teacher.start();
    const got = teacher.captureSamples(24);
    w.tick(2);
    teacher.stop();
    await assert.rejects(got, /stopped/);
    assert.ok(w.tracks.every((t) => t.stopped));
  });

  it('captureSamples before start rejects and opens nothing', async () => {
    const { w, teacher } = teach();
    await assert.rejects(teacher.captureSamples(3), /camera off/);
    assert.equal(w.calls.length, 0);
  });

  it('stop during a slow camera open still stops the stream when it arrives', async () => {
    const { w, teacher } = teach();
    w.world.holdVideo = true;
    const started = teacher.start();
    await flush();
    teacher.stop();
    w.releaseVideo();
    assert.deepEqual(await started, { camera: 'off' });
    assert.ok(w.tracks.length === 1 && w.tracks[0].stopped);
    assert.equal(w.loopRunning, false);
  });

  it('a denied or missing camera answers unavailable and leaves nothing open', async () => {
    for (const opts of [{ videoError: 'NotAllowedError' }, { videoinput: false }]) {
      const { w, teacher } = teach(opts);
      assert.deepEqual(await teacher.start(), { camera: 'unavailable' });
      assert.ok(w.tracks.every((t) => t.stopped));
      assert.equal(w.loopRunning, false);
    }
  });

  it('a model that fails to load answers unavailable and stops the track', async () => {
    const { w } = teach();
    const teacher = createTeacher({ ...w.deps, loadVision: () => Promise.reject(new Error('no wasm')) });
    assert.deepEqual(await teacher.start(), { camera: 'unavailable' });
    assert.ok(w.tracks.length === 1 && w.tracks[0].stopped);
  });

  it('start again releases the previous stream first', async () => {
    const { w, teacher } = teach();
    await teacher.start();
    await teacher.start();
    assert.deepEqual(w.tracks.map((t) => t.stopped), [true, false]);
    teacher.stop();
  });
});

describe('teacher and a recording never hold the camera together', () => {
  it('a recording that uses the camera stops the teacher', async () => {
    const { w, teacher } = teach();
    await teacher.start();
    const rejected = assert.rejects(teacher.captureSamples(24), /stopped/);
    const rec = fakeWorld();
    const cap = createCapture(rec.deps);
    await cap.begin({ cameraEnabled: true, cameraDeviceId: null, micDeviceId: null });
    await delivered();
    assert.ok(w.tracks.every((t) => t.stopped), 'teacher track stopped');
    assert.equal(w.loopRunning, false);
    await rejected;
    cap.end();
  });

  it('starting the teacher while any recording is in progress answers off and opens nothing', async () => {
    const rec = fakeWorld();
    const cap = createCapture(rec.deps);
    await cap.begin({ cameraEnabled: false, cameraDeviceId: null, micDeviceId: null });
    const { w, teacher } = teach();
    w.world.holdVideo = true; // a real camera takes far longer to open than a channel round trip
    const started = teacher.start();
    await delivered();
    w.releaseVideo();
    assert.deepEqual(await started, { camera: 'off' });
    assert.ok(w.tracks.every((t) => t.stopped));
    assert.equal(w.loopRunning, false);
    cap.end();
    w.world.holdVideo = false;
    assert.deepEqual(await teacher.start(), { camera: 'live' }, 'after the recording ends the teacher starts');
    await delivered();
    assert.equal(w.loopRunning, true, 'and stays on');
    teacher.stop();
  });

  it('a voice-only recording leaves the teacher alone', async () => {
    const { w, teacher } = teach();
    await teacher.start();
    const rec = fakeWorld();
    const cap = createCapture(rec.deps);
    await cap.begin({ cameraEnabled: false, cameraDeviceId: null, micDeviceId: null });
    await delivered();
    assert.equal(w.tracks[0].stopped, false);
    cap.end();
    teacher.stop();
  });
});

describe('fromImage: one still picture to one vector, picture dropped', () => {
  it('returns 42 normalised numbers and closes the bitmap; no hand gives null', async (t) => {
    let closed = 0;
    const g = globalThis as { createImageBitmap?: unknown };
    const before = g.createImageBitmap;
    g.createImageBitmap = async () => ({ width: 400, height: 300, close: () => closed++ });
    t.after(() => { g.createImageBitmap = before; });
    const { w, teacher } = teach();
    const v = await teacher.fromImage(new Blob([]));
    assert.equal(v?.length, 42);
    assert.deepEqual(v?.slice(0, 2), [0, 0], 'wrist at the origin');
    assert.ok(v!.every((x) => x >= -1 && x <= 1));
    assert.equal(closed, 1);
    assert.equal(w.calls.length, 0, 'a picture never opens the camera');
    w.world.handInView = false;
    assert.equal(await teacher.fromImage(new Blob([])), null);
    assert.equal(closed, 2);
  });
});
