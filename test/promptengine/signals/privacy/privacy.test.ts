import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as capturePublic from '../../../../src/promptengine/signals/capture/index.ts';
import { createCapture } from '../../../../src/promptengine/signals/capture/capture.ts';
import { fakeWorld } from '../helpers/fakeMedia.ts';

const ROOT = new URL('../../../../', import.meta.url).pathname;

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const p = join(dir, name);
    return statSync(join(ROOT, p)).isDirectory() ? files(p, ext) : ext.test(p) ? [p] : [];
  });
}

/** True when the value is made only of numbers, strings, booleans, null, plain objects and arrays. */
function plainNumbers(v: unknown): boolean {
  if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) return true;
  if (Array.isArray(v)) return v.every(plainNumbers);
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.values(v as object).every(plainNumbers);
  return false;
}

describe('PRIV-02: only numbers leave capture', () => {
  it('the public capture module exports only createCapture and loadVision', () => {
    assert.deepEqual(Object.keys(capturePublic).sort(), ['createCapture', 'loadVision']);
  });

  it('a capture exposes only warm/begin/end/dispose', () => {
    assert.deepEqual(Object.keys(createCapture(fakeWorld().deps)).sort(), ['begin', 'dispose', 'end', 'warm']);
  });

  it('every emitted frame and the timeline are plain numbers: no frame, ImageData, canvas, blob or data URL', async () => {
    const w = fakeWorld();
    const cap = createCapture(w.deps);
    await cap.begin({ cameraEnabled: true, cameraDeviceId: null, micDeviceId: null });
    w.rms(0.05);
    w.tick(30);
    const tl = cap.end();
    assert.ok(w.frames.length > 0);
    assert.ok(plainNumbers(tl));
    assert.ok(w.frames.every(plainNumbers));
    assert.equal(JSON.stringify(JSON.parse(JSON.stringify(tl))), JSON.stringify(tl));
    assert.ok(!JSON.stringify(tl).includes('data:'));
    assert.ok(w.states.every((s) => typeof s === 'string'));
  });

  it('camera, canvas and recording APIs appear only inside signals/capture', () => {
    const forbidden = /\b(getUserMedia|drawImage|getImageData|toBlob|toDataURL|MediaRecorder|captureStream|createImageBitmap|ImageCapture|srcObject)\b/;
    const offenders = files('src/promptengine', /\.(ts|js)$/)
      .filter((p) => !p.startsWith('src/promptengine/signals/capture/'))
      .filter((p) => forbidden.test(readFileSync(join(ROOT, p), 'utf8')));
    assert.deepEqual(offenders, []);
  });

  it('fixtures hold numbers and short labels only', () => {
    for (const p of files('test/promptengine/signals/fixtures', /\.json$/)) {
      const strings: string[] = [];
      JSON.parse(readFileSync(join(ROOT, p), 'utf8'), (_k, v) => (typeof v === 'string' && strings.push(v), v));
      assert.ok(strings.every((s) => s.length <= 64 && !s.startsWith('data:')), relative(ROOT, p));
    }
  });
});

describe('neutral names only', () => {
  it('no word naming a person\'s inner state in signals, main helpers or their tests', () => {
    // Stored reversed so this file does not contain the words it looks for.
    const words = ['yrgna', 'regna', 'tartsurf', 'sufnoc', 'yppah', 'das', 'tespu', 'yonna', 'doom', 'noitome'].map((w) => [...w].reverse().join(''));
    const re = new RegExp(`\\b(${words.join('|')})`, 'i');
    const hits = [
      ...files('src/promptengine/signals', /\.(ts|js)$/),
      ...files('src/promptengine/main', /\.(ts|js)$/),
      ...files('test/promptengine/signals', /\.(ts|json)$/),
    ].filter((p) => re.test(readFileSync(join(ROOT, p), 'utf8')));
    assert.deepEqual(hits, []);
  });
});
