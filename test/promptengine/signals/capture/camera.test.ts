import { test } from 'node:test';
import assert from 'node:assert/strict';
import { videoFrames } from '../../../../src/promptengine/signals/capture/camera.ts';

// MediaPipe 1.5 (CPU) in Electron 43 finds nothing in a <video> element; it must get a canvas copy of the frame.
test('the frame handed to MediaPipe is a fresh canvas copy of the video, at the video size', (t) => {
  const draws: { target: unknown; src: unknown }[] = [];
  class FakeCanvas {
    constructor(public width: number, public height: number) {}
    getContext() {
      return {
        drawImage: (src: unknown) => draws.push({ target: this, src }),
        getImageData: () => ({ data: new Uint8ClampedArray(this.width * this.height * 4) }),
      };
    }
  }
  const video = { muted: false, playsInline: false, srcObject: null as unknown, videoWidth: 320, videoHeight: 180, readyState: 4, play: async () => {}, pause() {} };
  const g = globalThis as Record<string, unknown>;
  const saved = { document: g.document, OffscreenCanvas: g.OffscreenCanvas };
  g.document = { createElement: () => video };
  g.OffscreenCanvas = FakeCanvas;
  t.after(() => Object.assign(g, saved));

  const src = videoFrames({} as MediaStream);
  const a = src.frame as unknown as FakeCanvas;
  assert.notEqual(a, video);
  assert.deepEqual([a.width, a.height], [320, 180]);
  assert.equal(draws.at(-1)!.src, video);
  assert.equal(draws.at(-1)!.target, a);
  const n = draws.length;
  void src.frame;
  assert.equal(draws.length, n + 1, 'each read copies the current frame again');
  video.videoWidth = 640;
  video.videoHeight = 480;
  const b = src.frame as unknown as FakeCanvas;
  assert.deepEqual([b.width, b.height], [640, 480], 'follows a size change');
});
